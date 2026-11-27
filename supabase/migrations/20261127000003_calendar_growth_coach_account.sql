-- Calendar, growth progress, Coach preferences, account deletion and retention jobs.

create schema if not exists calendar;
create schema if not exists growth;
create schema if not exists coach;
grant usage on schema calendar, growth, coach to authenticated, service_role;

-- ---------------------------------------------------------------------------------------------
-- Calendar (FR-029 to FR-035). Private events belong to their creator; shared events belong to
-- the couple and are co-owned. Timed events store a UTC instant plus the zone they were created
-- in; all-day events store a local date so a time-zone change never moves them.
-- ---------------------------------------------------------------------------------------------
create table calendar.events (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  couple_id uuid references core.couples (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  notes text check (notes is null or char_length(notes) <= 1000),
  kind text not null default 'event' check (kind in ('event', 'anniversary', 'birthday', 'milestone', 'date_night')),
  all_day boolean not null default false,
  local_date date,
  starts_at timestamptz,
  ends_at timestamptz,
  time_zone text not null check (char_length(time_zone) between 1 and 64),
  visibility text not null default 'private' check (visibility in ('private', 'shared')),
  recurrence text not null default 'none' check (recurrence in ('none', 'daily', 'weekly', 'monthly', 'yearly')),
  recurrence_until date,
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint events_time_shape check (
    (all_day and local_date is not null) or (not all_day and starts_at is not null)
  ),
  constraint events_end_after_start check (ends_at is null or starts_at is null or ends_at >= starts_at),
  constraint events_shared_needs_couple check (visibility = 'private' or couple_id is not null)
);
create index events_owner_starts on calendar.events (owner_id, starts_at);
create index events_owner_day on calendar.events (owner_id, local_date);
create index events_couple_starts on calendar.events (couple_id, starts_at) where visibility = 'shared';
create index events_couple_day on calendar.events (couple_id, local_date) where visibility = 'shared';

create table calendar.event_reminders (
  event_id uuid not null references calendar.events (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  offset_minutes integer not null check (offset_minutes between 0 and 43200),
  primary key (event_id, user_id, offset_minutes)
);

-- Optimistic concurrency for shared edits (tech spec 3.1, ETag/If-Match): bump version on update.
create or replace function calendar.bump_version()
returns trigger language plpgsql as $$
begin
  new.version = old.version + 1;
  new.updated_at = now();
  return new;
end;
$$;
create trigger events_version before update on calendar.events for each row execute function calendar.bump_version();

alter table calendar.events enable row level security;
alter table calendar.event_reminders enable row level security;

create policy events_owner_all on calendar.events for all to authenticated
  using (owner_id = auth.uid() and (visibility = 'private' or app.is_active_member(couple_id)))
  with check (owner_id = auth.uid() and (visibility = 'private' or app.is_active_member(couple_id)));
create policy events_shared_select on calendar.events for select to authenticated
  using (visibility = 'shared' and app.is_active_member(couple_id));
create policy events_shared_update on calendar.events for update to authenticated
  using (visibility = 'shared' and app.is_active_member(couple_id))
  with check (visibility = 'shared' and app.is_active_member(couple_id));
create policy events_shared_delete on calendar.events for delete to authenticated
  using (visibility = 'shared' and app.is_active_member(couple_id));

create policy reminders_owner_all on calendar.event_reminders for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

grant select, insert, update, delete on calendar.events, calendar.event_reminders to authenticated;
grant all on all tables in schema calendar to service_role;

-- ---------------------------------------------------------------------------------------------
-- Growth progress (FR-043). Lesson content ships in the app bundle in v1; only progress is stored.
-- Reflection answers stay on the device in v1 (see TECHNICAL_DECISIONS.md, TD-09).
-- ---------------------------------------------------------------------------------------------
create table growth.exercise_progress (
  user_id uuid not null references auth.users (id) on delete cascade,
  content_id text not null check (char_length(content_id) between 1 and 80),
  state text not null check (state in ('started', 'completed')),
  completed_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (user_id, content_id)
);
alter table growth.exercise_progress enable row level security;
create policy progress_owner_all on growth.exercise_progress for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update, delete on growth.exercise_progress to authenticated;
grant all on all tables in schema growth to service_role;

-- ---------------------------------------------------------------------------------------------
-- Coach preferences (FR-026). Conversation retention is OFF and no conversation table exists in
-- this release, so nothing a person types is stored (PV-14).
-- ---------------------------------------------------------------------------------------------
create table coach.coach_prefs (
  user_id uuid primary key references auth.users (id) on delete cascade,
  default_context text not null default 'everyday',
  default_language text not null default 'en',
  avoid_words text[] not null default '{}' check (cardinality(avoid_words) <= 20),
  updated_at timestamptz not null default now()
);
alter table coach.coach_prefs enable row level security;
create policy coach_prefs_owner_all on coach.coach_prefs for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update, delete on coach.coach_prefs to authenticated;
grant all on all tables in schema coach to service_role;

-- ---------------------------------------------------------------------------------------------
-- Account deletion with a 14-day recovery window [T] (FR-012, tech spec 1.4).
-- ---------------------------------------------------------------------------------------------
create or replace function public.request_account_deletion()
returns timestamptz language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  purge timestamptz := now() + interval '14 days';
begin
  if uid is null then raise exception 'unauthenticated: sign in first'; end if;
  insert into core.deletion_requests (user_id, purge_after, status) values (uid, purge, 'pending')
    on conflict (user_id) do update set requested_at = now(), purge_after = excluded.purge_after, status = 'pending';
  update core.profiles set deleted_at = now() where user_id = uid;
  -- Leaving the couple takes effect at once, so the partner stops seeing shared items now.
  if app.current_couple_id() is not null then perform public.unlink_couple(); end if;
  perform app.audit('account.delete_requested', 'user', uid);
  return purge;
end;
$$;

create or replace function public.restore_account()
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then raise exception 'unauthenticated: sign in first'; end if;
  update core.deletion_requests set status = 'cancelled' where user_id = uid and status = 'pending' and purge_after > now();
  if not found then raise exception 'not_found: no deletion to cancel'; end if;
  update core.profiles set deleted_at = null where user_id = uid;
  perform app.audit('account.restored', 'user', uid);
end;
$$;

-- Scheduled job (service role): hard-delete accounts past the recovery window. Deleting the
-- auth user cascades through every schema. Storage objects and sub-processor deletions are added
-- when those exist (tech spec 2.6 item 3).
create or replace function app.purge_due_accounts()
returns integer language plpgsql security definer set search_path = '' as $$
declare
  n integer := 0;
  r record;
begin
  for r in select user_id from core.deletion_requests where status = 'pending' and purge_after <= now() loop
    insert into core.audit_log (actor_id, action, subject_type, subject_id) values (null, 'account.purged', 'user', r.user_id);
    delete from auth.users where id = r.user_id;
    n := n + 1;
  end loop;
  return n;
end;
$$;

-- Scheduled job (service role): remove AI usage rows older than 400 days [T], prune audit later (G-15).
create or replace function app.prune_usage_events()
returns integer language sql security definer set search_path = '' as $$
  with done as (delete from core.ai_usage_events where created_at < now() - interval '400 days' returning 1)
  select count(*)::integer from done;
$$;

revoke all on function public.request_account_deletion(), public.restore_account() from public, anon;
grant execute on function public.request_account_deletion(), public.restore_account() to authenticated;
revoke all on function app.purge_due_accounts(), app.prune_usage_events() from public, anon, authenticated;

-- Schedules (run once per project after pg_cron is enabled; kept as comments so local tests do not
-- depend on the extension):
--   select cron.schedule('expire-invitations', '*/15 * * * *', 'select app.expire_invitations()');
--   select cron.schedule('purge-accounts', '17 3 * * *', 'select app.purge_due_accounts()');
--   select cron.schedule('prune-ai-usage', '41 3 * * 0', 'select app.prune_usage_events()');
