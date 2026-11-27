-- PERFECT core schema: accounts, couples, invitations, shared items, consents, notification
-- preferences, deletion requests and audit (tech spec Part 2).
--
-- Rules carried from the spec:
--   * Every table enables row-level security in the same migration (2.7).
--   * No table or column may hold menstrual-cycle data; a test enforces this (PV-01).
--   * Timestamps are timestamptz in UTC; a local day is a date plus the user's time zone.
--   * Audit rows never hold message text, health values or cycle data.
-- Forward-only. Not yet applied to any hosted Supabase project.

create schema if not exists app;
create schema if not exists core;

grant usage on schema core to authenticated, service_role;
grant usage on schema app to authenticated, service_role;

-- ---------------------------------------------------------------------------------------------
-- Profiles
-- ---------------------------------------------------------------------------------------------
create table core.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 40),
  pronouns text check (pronouns is null or char_length(pronouns) <= 30),
  birthday date,
  locale text not null default 'en' check (char_length(locale) between 2 and 12),
  time_zone text not null default 'UTC' check (char_length(time_zone) between 1 and 64),
  onboarding_state text not null default 'new' check (onboarding_state in ('new', 'profile_done', 'complete')),
  age_confirmed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table core.relationship_profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  stage text check (stage in ('dating', 'committed', 'engaged', 'married', 'long_distance', 'other')),
  focus_areas text[] not null default '{}' check (cardinality(focus_areas) <= 10),
  love_languages text[] not null default '{}' check (cardinality(love_languages) <= 5),
  communication_style text check (communication_style in ('direct', 'gentle', 'playful', 'reflective')),
  conflict_style text check (conflict_style in ('talk_now', 'time_to_think', 'write_it_down', 'with_humour')),
  check_in_preference text check (check_in_preference in ('morning', 'evening', 'weekly', 'as_needed')),
  -- Off by default: connecting accounts never shares preferences on its own (FR-079 principle).
  share_with_partner boolean not null default false,
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------------------------
-- Couples. One active link per user (assumption G-08). Past links kept as history.
-- ---------------------------------------------------------------------------------------------
create table core.couples (
  id uuid primary key default gen_random_uuid(),
  status text not null default 'pending_partner' check (status in ('pending_partner', 'active', 'ended')),
  relationship_name text check (relationship_name is null or char_length(relationship_name) <= 60),
  anniversary_date date,
  together_since date,
  started_at timestamptz,
  ended_at timestamptz,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table core.couple_members (
  couple_id uuid not null references core.couples (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null check (role in ('inviter', 'invitee')),
  joined_at timestamptz not null default now(),
  left_at timestamptz,
  primary key (couple_id, user_id)
);
create unique index couple_members_one_active on core.couple_members (user_id) where left_at is null;
create index couple_members_couple on core.couple_members (couple_id) where left_at is null;

create table core.invitations (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references core.couples (id) on delete cascade,
  inviter_id uuid not null references auth.users (id) on delete cascade,
  -- Only a SHA-256 hash of the token is stored; the token is shown once to the inviter (FR-006).
  token_hash text not null unique check (char_length(token_hash) = 64),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'revoked', 'expired')),
  expires_at timestamptz not null,
  accepted_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  responded_at timestamptz
);
create index invitations_inviter on core.invitations (inviter_id, created_at desc);
create index invitations_pending_expiry on core.invitations (expires_at) where status = 'pending';

-- Shared, co-owned items (FR-009, FR-010).
create table core.shared_goals (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references core.couples (id) on delete cascade,
  created_by uuid references auth.users (id) on delete set null,
  title text not null check (char_length(title) between 1 and 120),
  description text check (description is null or char_length(description) <= 500),
  status text not null default 'active' check (status in ('active', 'done')),
  due_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index shared_goals_couple on core.shared_goals (couple_id, created_at desc);

create table core.shared_activities (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references core.couples (id) on delete cascade,
  created_by uuid references auth.users (id) on delete set null,
  template_id text check (template_id is null or char_length(template_id) <= 60),
  title text not null check (char_length(title) between 1 and 120),
  status text not null default 'planned' check (status in ('planned', 'done')),
  planned_for date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index shared_activities_couple on core.shared_activities (couple_id, created_at desc);

-- ---------------------------------------------------------------------------------------------
-- Consents (versioned records, tech spec 4.3), notifications, devices, deletion, audit.
-- ---------------------------------------------------------------------------------------------
create table core.consents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  scope text not null check (scope in ('terms_privacy', 'analytics', 'coach_retention', 'share_preferences')),
  version text not null check (char_length(version) between 1 and 20),
  granted_at timestamptz not null default now(),
  revoked_at timestamptz
);
create index consents_user_scope on core.consents (user_id, scope, granted_at desc);

create table core.notification_prefs (
  user_id uuid primary key references auth.users (id) on delete cascade,
  morning_enabled boolean not null default false,
  morning_time time not null default '08:30',
  evening_enabled boolean not null default false,
  evening_time time not null default '20:30',
  frequency text not null default 'daily' check (frequency in ('daily', 'weekdays', 'three_per_week', 'weekly')),
  quiet_start time default '22:00',
  quiet_end time default '07:30',
  calendar_reminders boolean not null default true,
  anniversary_reminders boolean not null default true,
  -- Lock-screen previews stay generic unless the person opts in (spec 9.3).
  show_previews boolean not null default false,
  updated_at timestamptz not null default now()
);

create table core.devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  platform text not null check (platform in ('ios', 'android', 'web')),
  push_token text check (push_token is null or char_length(push_token) <= 512),
  app_version text,
  last_seen_at timestamptz not null default now()
);
create index devices_user on core.devices (user_id);

create table core.deletion_requests (
  user_id uuid primary key references auth.users (id) on delete cascade,
  requested_at timestamptz not null default now(),
  -- 14-day recovery window [T] (PRD, tech spec 2.5).
  purge_after timestamptz not null,
  status text not null default 'pending' check (status in ('pending', 'cancelled'))
);

create table core.audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid,
  action text not null,
  subject_type text not null,
  subject_id uuid,
  at timestamptz not null default now()
);
create index audit_log_actor on core.audit_log (actor_id, at desc);

-- AI usage log (tech spec 8.7, H-04). Never holds message text.
create table core.ai_usage_events (
  id bigint generated always as identity primary key,
  user_id uuid references auth.users (id) on delete cascade,
  intent text not null,
  provider text not null,
  model text not null,
  prompt_version text not null,
  status text not null,
  input_tokens integer,
  output_tokens integer,
  latency_ms integer,
  provider_request_id text,
  created_at timestamptz not null default now()
);
create index ai_usage_user_time on core.ai_usage_events (user_id, created_at desc);

-- ---------------------------------------------------------------------------------------------
-- Shared authorisation helpers. Every membership rule goes through these so they cannot drift (1.5).
-- ---------------------------------------------------------------------------------------------
create or replace function app.is_active_member(target_couple uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from core.couple_members m
    join core.couples c on c.id = m.couple_id
    where m.couple_id = target_couple and m.user_id = auth.uid() and m.left_at is null and c.status <> 'ended'
  );
$$;

create or replace function app.current_couple_id()
returns uuid language sql stable security definer set search_path = '' as $$
  select m.couple_id from core.couple_members m
  join core.couples c on c.id = m.couple_id
  where m.user_id = auth.uid() and m.left_at is null and c.status <> 'ended'
  limit 1;
$$;

-- True when other_user is the caller's current, active partner.
create or replace function app.is_partner(other_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from core.couple_members a
    join core.couple_members b on b.couple_id = a.couple_id
    join core.couples c on c.id = a.couple_id
    where a.user_id = auth.uid() and b.user_id = other_user and a.user_id <> b.user_id
      and a.left_at is null and b.left_at is null and c.status = 'active'
  );
$$;

create or replace function app.audit(action text, subject_type text, subject_id uuid)
returns void language sql security definer set search_path = '' as $$
  insert into core.audit_log (actor_id, action, subject_type, subject_id) values (auth.uid(), action, subject_type, subject_id);
$$;

create or replace function app.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_touch before update on core.profiles for each row execute function app.touch_updated_at();
create trigger relationship_profiles_touch before update on core.relationship_profiles for each row execute function app.touch_updated_at();
create trigger couples_touch before update on core.couples for each row execute function app.touch_updated_at();
create trigger shared_goals_touch before update on core.shared_goals for each row execute function app.touch_updated_at();
create trigger shared_activities_touch before update on core.shared_activities for each row execute function app.touch_updated_at();
create trigger notification_prefs_touch before update on core.notification_prefs for each row execute function app.touch_updated_at();

-- ---------------------------------------------------------------------------------------------
-- Row-level security. Deny by default; only the policies below grant access.
-- ---------------------------------------------------------------------------------------------
alter table core.profiles enable row level security;
alter table core.relationship_profiles enable row level security;
alter table core.couples enable row level security;
alter table core.couple_members enable row level security;
alter table core.invitations enable row level security;
alter table core.shared_goals enable row level security;
alter table core.shared_activities enable row level security;
alter table core.consents enable row level security;
alter table core.notification_prefs enable row level security;
alter table core.devices enable row level security;
alter table core.deletion_requests enable row level security;
alter table core.audit_log enable row level security;
alter table core.ai_usage_events enable row level security;

-- Private rows: owner only (rule 2.3.1).
create policy profiles_owner_select on core.profiles for select to authenticated using (user_id = auth.uid());
create policy profiles_owner_insert on core.profiles for insert to authenticated with check (user_id = auth.uid());
create policy profiles_owner_update on core.profiles for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy rel_profiles_owner_all on core.relationship_profiles for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
-- The partner reads communication preferences only when the owner turned sharing on.
create policy rel_profiles_partner_select on core.relationship_profiles for select to authenticated
  using (share_with_partner and app.is_partner(user_id));

-- Couples and members: read by current members; written only through the functions below.
create policy couples_member_select on core.couples for select to authenticated using (app.is_active_member(id));
create policy couples_member_update on core.couples for update to authenticated
  using (app.is_active_member(id)) with check (app.is_active_member(id));
create policy members_member_select on core.couple_members for select to authenticated using (app.is_active_member(couple_id));

-- Invitations: the inviter sees their own; invitees act through accept/decline by token only.
create policy invitations_inviter_select on core.invitations for select to authenticated using (inviter_id = auth.uid());

-- Couple rows (rule 2.3.2). Shared goals and activities are co-owned (spec 2.5), so any active
-- member may edit them.
create policy goals_member_select on core.shared_goals for select to authenticated using (app.is_active_member(couple_id));
create policy goals_member_insert on core.shared_goals for insert to authenticated
  with check (app.is_active_member(couple_id) and created_by = auth.uid());
create policy goals_member_update on core.shared_goals for update to authenticated
  using (app.is_active_member(couple_id)) with check (app.is_active_member(couple_id));
create policy goals_member_delete on core.shared_goals for delete to authenticated using (app.is_active_member(couple_id));

create policy activities_member_select on core.shared_activities for select to authenticated using (app.is_active_member(couple_id));
create policy activities_member_insert on core.shared_activities for insert to authenticated
  with check (app.is_active_member(couple_id) and created_by = auth.uid());
create policy activities_member_update on core.shared_activities for update to authenticated
  using (app.is_active_member(couple_id)) with check (app.is_active_member(couple_id));
create policy activities_member_delete on core.shared_activities for delete to authenticated using (app.is_active_member(couple_id));

create policy consents_owner_select on core.consents for select to authenticated using (user_id = auth.uid());
create policy consents_owner_insert on core.consents for insert to authenticated with check (user_id = auth.uid());
create policy consents_owner_update on core.consents for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy notif_owner_all on core.notification_prefs for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy devices_owner_all on core.devices for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy deletion_owner_select on core.deletion_requests for select to authenticated using (user_id = auth.uid());
-- audit_log and ai_usage_events have no client policies: service role only.

grant select, insert, update on core.profiles to authenticated;
grant select, insert, update, delete on core.relationship_profiles to authenticated;
grant select, update (relationship_name, anniversary_date, together_since) on core.couples to authenticated;
grant select on core.couple_members to authenticated;
grant select on core.invitations to authenticated;
grant select, insert, update, delete on core.shared_goals, core.shared_activities to authenticated;
grant select, insert, update on core.consents to authenticated;
grant select, insert, update, delete on core.notification_prefs, core.devices to authenticated;
grant select on core.deletion_requests to authenticated;
grant all on all tables in schema core to service_role;
