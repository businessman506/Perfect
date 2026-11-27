-- Couple lifecycle functions: create, invite, preview, accept, decline, revoke, unlink.
-- All run as security definer with an empty search_path and check auth.uid() themselves.
-- Errors are raised with a "code: detail" message that the app maps to problem codes (tech spec 3.4).

-- Creates a couple with the caller as its only member, so the relationship works before a partner joins.
create or replace function public.create_couple()
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  existing uuid;
  new_id uuid;
begin
  if uid is null then raise exception 'unauthenticated: sign in first'; end if;
  existing := app.current_couple_id();
  if existing is not null then return existing; end if;
  insert into core.couples (status, created_by) values ('pending_partner', uid) returning id into new_id;
  insert into core.couple_members (couple_id, user_id, role) values (new_id, uid, 'inviter');
  perform app.audit('couple.create', 'couple', new_id);
  return new_id;
end;
$$;

-- Returns the raw token once. Only its hash is stored. Seven-day expiry, five per day [T].
create or replace function public.create_invitation()
returns table (invitation_id uuid, token text, expires_at timestamptz)
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  cid uuid;
  cstatus text;
  raw text;
  inv uuid;
  exp timestamptz := now() + interval '7 days';
begin
  if uid is null then raise exception 'unauthenticated: sign in first'; end if;
  if (select count(*) from core.invitations i where i.inviter_id = uid and i.created_at > now() - interval '1 day') >= 5 then
    raise exception 'rate_limited: invitation limit reached';
  end if;
  cid := public.create_couple();
  select c.status into cstatus from core.couples c where c.id = cid;
  if cstatus = 'active' then raise exception 'conflict: you are already connected with a partner'; end if;
  update core.invitations i set status = 'revoked', responded_at = now()
    where i.inviter_id = uid and i.status = 'pending';
  raw := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  insert into core.invitations (couple_id, inviter_id, token_hash, expires_at)
    values (cid, uid, encode(sha256(convert_to(raw, 'UTF8')), 'hex'), exp)
    returning id into inv;
  perform app.audit('invitation.create', 'invitation', inv);
  return query select inv, raw, exp;
end;
$$;

-- Internal: finds a usable invitation by token. Invalid, expired and used tokens look the same.
create or replace function app.find_invitation(raw text)
returns core.invitations language plpgsql stable security definer set search_path = '' as $$
declare
  rec core.invitations;
begin
  select * into rec from core.invitations i
    where i.token_hash = encode(sha256(convert_to(coalesce(raw, ''), 'UTF8')), 'hex')
      and i.status = 'pending' and i.expires_at > now();
  if not found then raise exception 'not_found: this invitation is not available'; end if;
  return rec;
end;
$$;

create or replace function public.preview_invitation(invite_token text)
returns table (inviter_name text, expires_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
declare
  rec core.invitations;
begin
  if auth.uid() is null then raise exception 'unauthenticated: sign in first'; end if;
  rec := app.find_invitation(invite_token);
  return query select p.display_name, rec.expires_at from core.profiles p where p.user_id = rec.inviter_id;
end;
$$;

-- Accepting links the two accounts and shares nothing else (spec OR-2).
create or replace function public.accept_invitation(invite_token text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  rec core.invitations;
  own_couple uuid;
begin
  if uid is null then raise exception 'unauthenticated: sign in first'; end if;
  rec := app.find_invitation(invite_token);
  if rec.inviter_id = uid then raise exception 'conflict: you cannot accept your own invitation'; end if;
  if not exists (select 1 from core.couple_members m where m.couple_id = rec.couple_id and m.user_id = rec.inviter_id and m.left_at is null) then
    raise exception 'not_found: this invitation is not available';
  end if;
  own_couple := app.current_couple_id();
  if own_couple is not null then
    if exists (select 1 from core.couples c where c.id = own_couple and c.status = 'active') then
      raise exception 'conflict: you are already connected with a partner';
    end if;
    -- A solo couple the invitee created while alone is closed; its own private rows are untouched.
    update core.couple_members m set left_at = now() where m.couple_id = own_couple and m.user_id = uid;
    update core.couples c set status = 'ended', ended_at = now() where c.id = own_couple;
    update core.invitations i set status = 'revoked', responded_at = now() where i.inviter_id = uid and i.status = 'pending';
  end if;
  insert into core.couple_members (couple_id, user_id, role) values (rec.couple_id, uid, 'invitee');
  update core.couples c set status = 'active', started_at = now() where c.id = rec.couple_id;
  update core.invitations i set status = 'accepted', accepted_by = uid, responded_at = now() where i.id = rec.id;
  perform app.audit('invitation.accept', 'invitation', rec.id);
  return rec.couple_id;
end;
$$;

-- Declining sends no reason to the inviter (FR-078).
create or replace function public.decline_invitation(invite_token text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  rec core.invitations;
begin
  if auth.uid() is null then raise exception 'unauthenticated: sign in first'; end if;
  rec := app.find_invitation(invite_token);
  if rec.inviter_id = auth.uid() then raise exception 'conflict: use cancel for your own invitation'; end if;
  update core.invitations i set status = 'declined', responded_at = now() where i.id = rec.id;
  perform app.audit('invitation.decline', 'invitation', rec.id);
end;
$$;

create or replace function public.revoke_invitation(target uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'unauthenticated: sign in first'; end if;
  update core.invitations i set status = 'revoked', responded_at = now()
    where i.id = target and i.inviter_id = auth.uid() and i.status = 'pending';
  if not found then raise exception 'not_found: invitation not found'; end if;
  perform app.audit('invitation.revoke', 'invitation', target);
end;
$$;

-- Ends the link at once for both people (FR-011). Shared goals, activities and shared events stay
-- attached to the ended couple, so neither person can read them any more; private data is untouched.
create or replace function public.unlink_couple()
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  cid uuid;
begin
  if uid is null then raise exception 'unauthenticated: sign in first'; end if;
  cid := app.current_couple_id();
  if cid is null then raise exception 'not_found: you are not in a couple'; end if;
  update core.couple_members m set left_at = now() where m.couple_id = cid and m.left_at is null;
  update core.couples c set status = 'ended', ended_at = now() where c.id = cid;
  update core.invitations i set status = 'revoked', responded_at = now() where i.couple_id = cid and i.status = 'pending';
  perform app.audit('couple.unlink', 'couple', cid);
end;
$$;

-- The partner's display name only (spec 2.5: "Partner sees: display name only").
create or replace function public.get_partner()
returns table (user_id uuid, display_name text, joined_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select p.user_id, p.display_name, b.joined_at
  from core.couple_members a
  join core.couple_members b on b.couple_id = a.couple_id and b.user_id <> a.user_id and b.left_at is null
  join core.couples c on c.id = a.couple_id and c.status = 'active'
  join core.profiles p on p.user_id = b.user_id and p.deleted_at is null
  where a.user_id = auth.uid() and a.left_at is null;
$$;

-- Scheduled job: expire invitations past their expiry (tech spec 2.6 item 1).
create or replace function app.expire_invitations()
returns integer language sql security definer set search_path = '' as $$
  with done as (
    update core.invitations set status = 'expired' where status = 'pending' and expires_at <= now() returning 1
  ) select count(*)::integer from done;
$$;

revoke all on function public.create_couple(), public.create_invitation(), public.preview_invitation(text),
  public.accept_invitation(text), public.decline_invitation(text), public.revoke_invitation(uuid),
  public.unlink_couple(), public.get_partner() from public, anon;
grant execute on function public.create_couple(), public.create_invitation(), public.preview_invitation(text),
  public.accept_invitation(text), public.decline_invitation(text), public.revoke_invitation(uuid),
  public.unlink_couple(), public.get_partner() to authenticated;
revoke all on function app.expire_invitations() from public, anon, authenticated;
grant execute on function app.is_active_member(uuid), app.current_couple_id(), app.is_partner(uuid) to authenticated;
revoke all on function app.audit(text, text, uuid), app.find_invitation(text) from public, anon, authenticated;
