import 'react-native-url-polyfill/auto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { config } from '@/lib/config';
import { AppError, type ProblemCode } from '@/lib/errors';
import { deviceTimeZone } from '@/lib/dates';
import { AsyncStorage } from '@/lib/storage';
import {
  DEFAULT_NOTIFICATION_PREFS,
  type Backend,
  type CalendarEvent,
  type Couple,
  type EventInput,
  type ExerciseProgress,
  type NotificationPrefs,
  type Profile,
  type RelationshipProfile,
  type Session,
  type SharedActivity,
  type SharedGoal,
} from './types';
import type { CoachRequest, CoachResponse } from '../../supabase/functions/_shared/coach/contract';

/**
 * Session tokens are stored in the Keychain/Keystore on device. SecureStore has a ~2 KB value
 * limit on some platforms, so long values are split into chunks.
 */
const CHUNK = 1800;
const secureAuthStorage = {
  async getItem(key: string) {
    const count = await SecureStore.getItemAsync(`${key}.n`);
    if (!count) return null;
    let out = '';
    for (let i = 0; i < Number(count); i++) out += (await SecureStore.getItemAsync(`${key}.${i}`)) ?? '';
    return out;
  },
  async setItem(key: string, value: string) {
    const parts = Math.ceil(value.length / CHUNK);
    for (let i = 0; i < parts; i++) await SecureStore.setItemAsync(`${key}.${i}`, value.slice(i * CHUNK, (i + 1) * CHUNK));
    await SecureStore.setItemAsync(`${key}.n`, String(parts));
  },
  async removeItem(key: string) {
    const count = Number((await SecureStore.getItemAsync(`${key}.n`)) ?? 0);
    for (let i = 0; i < count; i++) await SecureStore.deleteItemAsync(`${key}.${i}`);
    await SecureStore.deleteItemAsync(`${key}.n`);
  },
};

const CODES: ProblemCode[] = ['unauthenticated', 'forbidden', 'not_found', 'conflict', 'rate_limited', 'invalid'];

/** Maps Postgres and PostgREST errors to app problem codes. RPCs raise "code: detail". */
function mapError(err: { message?: string; code?: string } | null): AppError {
  const message = err?.message ?? 'Unknown error';
  const prefix = message.split(':')[0]?.trim() as ProblemCode;
  if (CODES.includes(prefix)) return new AppError(prefix, message.slice(prefix.length + 1).trim() || message);
  if (err?.code === '42501') return new AppError('forbidden', message);
  if (err?.code === 'PGRST116') return new AppError('not_found', message);
  if (err?.code === '23505') return new AppError('conflict', 'That already exists.');
  if (err?.code === '23514') return new AppError('invalid', 'Some details are not valid.');
  if (/fetch|network/i.test(message)) return new AppError('network', message);
  return new AppError('unknown', message);
}

function check<T>(res: { data: T; error: { message?: string; code?: string } | null }): T {
  if (res.error) throw mapError(res.error);
  return res.data;
}

interface ProfileRow {
  user_id: string;
  display_name: string;
  pronouns: string | null;
  birthday: string | null;
  locale: string;
  time_zone: string;
  onboarding_state: Profile['onboardingState'];
  deleted_at: string | null;
}
const toProfile = (r: ProfileRow): Profile => ({
  userId: r.user_id,
  displayName: r.display_name,
  pronouns: r.pronouns ?? undefined,
  birthday: r.birthday ?? undefined,
  locale: r.locale,
  timeZone: r.time_zone,
  onboardingState: r.onboarding_state,
  deletedAt: r.deleted_at ?? undefined,
});

interface RelRow {
  user_id: string;
  stage: RelationshipProfile['stage'] | null;
  focus_areas: RelationshipProfile['focusAreas'];
  love_languages: RelationshipProfile['loveLanguages'];
  communication_style: RelationshipProfile['communicationStyle'] | null;
  conflict_style: RelationshipProfile['conflictStyle'] | null;
  check_in_preference: RelationshipProfile['checkInPreference'] | null;
  share_with_partner: boolean;
}
const toRel = (r: RelRow): RelationshipProfile => ({
  userId: r.user_id,
  stage: r.stage ?? undefined,
  focusAreas: r.focus_areas ?? [],
  loveLanguages: r.love_languages ?? [],
  communicationStyle: r.communication_style ?? undefined,
  conflictStyle: r.conflict_style ?? undefined,
  checkInPreference: r.check_in_preference ?? undefined,
  shareWithPartner: r.share_with_partner,
});

interface CoupleRow {
  id: string;
  status: Couple['status'];
  relationship_name: string | null;
  anniversary_date: string | null;
  together_since: string | null;
  started_at: string | null;
}
const toCouple = (r: CoupleRow): Couple => ({
  id: r.id,
  status: r.status,
  relationshipName: r.relationship_name ?? undefined,
  anniversaryDate: r.anniversary_date ?? undefined,
  togetherSince: r.together_since ?? undefined,
  startedAt: r.started_at ?? undefined,
});

interface EventRow {
  id: string;
  owner_id: string;
  couple_id: string | null;
  title: string;
  notes: string | null;
  kind: CalendarEvent['kind'];
  all_day: boolean;
  local_date: string | null;
  starts_at: string | null;
  ends_at: string | null;
  time_zone: string;
  visibility: CalendarEvent['visibility'];
  recurrence: CalendarEvent['recurrence'];
  recurrence_until: string | null;
  version: number;
  event_reminders?: { offset_minutes: number; user_id: string }[];
}

export class SupabaseBackend implements Backend {
  readonly kind = 'supabase' as const;
  readonly client: SupabaseClient;
  private uid?: string;

  constructor() {
    this.client = createClient(config.supabaseUrl, config.supabaseAnonKey, {
      auth: {
        storage: Platform.OS === 'web' ? AsyncStorage : secureAuthStorage,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
      },
    });
  }

  private core() {
    return this.client.schema('core');
  }

  private async userId(): Promise<string> {
    if (this.uid) return this.uid;
    const { data } = await this.client.auth.getSession();
    const id = data.session?.user.id;
    if (!id) throw new AppError('unauthenticated', 'Sign in first.');
    this.uid = id;
    return id;
  }

  async getSession(): Promise<Session | null> {
    const { data } = await this.client.auth.getSession();
    const u = data.session?.user;
    this.uid = u?.id;
    return u ? { userId: u.id, email: u.email ?? '', emailConfirmed: !!u.email_confirmed_at } : null;
  }

  onSessionChange(cb: (s: Session | null) => void) {
    const { data } = this.client.auth.onAuthStateChange((_e, session) => {
      const u = session?.user;
      this.uid = u?.id;
      cb(u ? { userId: u.id, email: u.email ?? '', emailConfirmed: !!u.email_confirmed_at } : null);
    });
    return () => data.subscription.unsubscribe();
  }

  async signUp(input: Parameters<Backend['signUp']>[0]) {
    if (!input.ageConfirmed) throw new AppError('invalid', 'PERFECT is for adults aged 18 and over.');
    if (!input.termsAccepted) throw new AppError('invalid', 'Accept the terms and privacy notice to continue.');
    const res = await this.client.auth.signUp({ email: input.email, password: input.password, options: { data: { display_name: input.displayName } } });
    if (res.error) throw new AppError(/already/i.test(res.error.message) ? 'conflict' : 'invalid', res.error.message);
    const user = res.data.user;
    if (res.data.session && user) {
      this.uid = user.id;
      await this.ensureProfile(input.displayName, true);
    }
    return { needsEmailConfirmation: !res.data.session };
  }

  /** Creates the profile row and the terms consent record after the first authenticated session. */
  private async ensureProfile(displayName: string, recordConsent: boolean) {
    const uid = await this.userId();
    const existing = check(await this.core().from('profiles').select('user_id').eq('user_id', uid).maybeSingle());
    if (!existing) {
      check(
        await this.core().from('profiles').insert({
          user_id: uid,
          display_name: displayName.slice(0, 40) || 'You',
          time_zone: deviceTimeZone(),
          age_confirmed_at: new Date().toISOString(),
        }),
      );
    }
    if (recordConsent) check(await this.core().from('consents').insert({ user_id: uid, scope: 'terms_privacy', version: '2026-11' }));
  }

  async signIn(email: string, password: string) {
    const res = await this.client.auth.signInWithPassword({ email, password });
    if (res.error) throw new AppError('unauthenticated', "That email and password don't match.");
    this.uid = res.data.user.id;
    const meta = res.data.user.user_metadata as { display_name?: string } | undefined;
    const existing = check(await this.core().from('profiles').select('user_id').eq('user_id', this.uid).maybeSingle());
    if (!existing) await this.ensureProfile(meta?.display_name ?? 'You', true);
  }

  async signOut() {
    await this.client.auth.signOut({ scope: 'local' });
    this.uid = undefined;
  }

  async signOutEverywhere() {
    await this.client.auth.signOut({ scope: 'global' });
    this.uid = undefined;
  }

  async requestPasswordReset(email: string) {
    const res = await this.client.auth.resetPasswordForEmail(email);
    if (res.error) throw mapError(res.error);
  }

  async getProfile() {
    const uid = await this.userId();
    const row = check(await this.core().from('profiles').select('*').eq('user_id', uid).maybeSingle()) as ProfileRow | null;
    return row ? toProfile(row) : null;
  }

  async saveProfile(patch: Partial<Omit<Profile, 'userId'>>) {
    const uid = await this.userId();
    const row: Record<string, unknown> = {};
    if (patch.displayName !== undefined) row.display_name = patch.displayName;
    if (patch.pronouns !== undefined) row.pronouns = patch.pronouns || null;
    if (patch.birthday !== undefined) row.birthday = patch.birthday || null;
    if (patch.locale !== undefined) row.locale = patch.locale;
    if (patch.timeZone !== undefined) row.time_zone = patch.timeZone;
    if (patch.onboardingState !== undefined) row.onboarding_state = patch.onboardingState;
    const updated = check(await this.core().from('profiles').update(row).eq('user_id', uid).select('*').single()) as ProfileRow;
    return toProfile(updated);
  }

  async getRelationshipProfile() {
    const uid = await this.userId();
    const row = check(await this.core().from('relationship_profiles').select('*').eq('user_id', uid).maybeSingle()) as RelRow | null;
    return row ? toRel(row) : null;
  }

  async saveRelationshipProfile(p: Omit<RelationshipProfile, 'userId'>) {
    const uid = await this.userId();
    const row = check(
      await this.core()
        .from('relationship_profiles')
        .upsert({
          user_id: uid,
          stage: p.stage ?? null,
          focus_areas: p.focusAreas,
          love_languages: p.loveLanguages,
          communication_style: p.communicationStyle ?? null,
          conflict_style: p.conflictStyle ?? null,
          check_in_preference: p.checkInPreference ?? null,
          share_with_partner: p.shareWithPartner,
        })
        .select('*')
        .single(),
    ) as RelRow;
    return toRel(row);
  }

  async getPartnerPreferences() {
    const partner = await this.getPartner();
    if (!partner) return null;
    const row = check(await this.core().from('relationship_profiles').select('*').eq('user_id', partner.userId).maybeSingle()) as RelRow | null;
    return row ? toRel(row) : null;
  }

  async getCouple() {
    const rows = check(await this.core().from('couples').select('*').neq('status', 'ended').limit(1)) as CoupleRow[];
    return rows[0] ? toCouple(rows[0]) : null;
  }

  async createCouple() {
    check(await this.client.rpc('create_couple'));
    const c = await this.getCouple();
    if (!c) throw new AppError('unknown', 'Could not create the couple.');
    return c;
  }

  async updateCouple(patch: Pick<Couple, 'relationshipName' | 'anniversaryDate' | 'togetherSince'>) {
    const couple = (await this.getCouple()) ?? (await this.createCouple());
    const row = check(
      await this.core()
        .from('couples')
        .update({
          relationship_name: patch.relationshipName || null,
          anniversary_date: patch.anniversaryDate || null,
          together_since: patch.togetherSince || null,
        })
        .eq('id', couple.id)
        .select('*')
        .single(),
    ) as CoupleRow;
    return toCouple(row);
  }

  async getPartner() {
    const rows = check(await this.client.rpc('get_partner')) as { user_id: string; display_name: string; joined_at: string }[] | null;
    const r = rows?.[0];
    return r ? { userId: r.user_id, displayName: r.display_name, joinedAt: r.joined_at } : null;
  }

  async createInvitation() {
    const rows = check(await this.client.rpc('create_invitation')) as { invitation_id: string; token: string; expires_at: string }[];
    const r = rows[0];
    if (!r) throw new AppError('unknown', 'Could not create the invitation.');
    return { invitationId: r.invitation_id, token: r.token, expiresAt: r.expires_at, link: `${config.inviteBaseUrl}/${r.token}` };
  }

  async listPendingInvitations() {
    const uid = await this.userId();
    const rows = check(
      await this.core().from('invitations').select('id, expires_at, created_at').eq('inviter_id', uid).eq('status', 'pending').gt('expires_at', new Date().toISOString()),
    ) as { id: string; expires_at: string; created_at: string }[];
    return rows.map((r) => ({ id: r.id, expiresAt: r.expires_at, createdAt: r.created_at }));
  }

  async revokeInvitation(id: string) {
    check(await this.client.rpc('revoke_invitation', { target: id }));
  }

  async previewInvitation(token: string) {
    const rows = check(await this.client.rpc('preview_invitation', { invite_token: token })) as { inviter_name: string; expires_at: string }[];
    const r = rows[0];
    if (!r) throw new AppError('not_found', 'This invitation is not available.');
    return { inviterName: r.inviter_name, expiresAt: r.expires_at };
  }

  async acceptInvitation(token: string) {
    check(await this.client.rpc('accept_invitation', { invite_token: token }));
  }

  async declineInvitation(token: string) {
    check(await this.client.rpc('decline_invitation', { invite_token: token }));
  }

  async unlinkCouple() {
    check(await this.client.rpc('unlink_couple'));
  }

  async listGoals() {
    const rows = check(await this.core().from('shared_goals').select('*').order('created_at', { ascending: false })) as {
      id: string; couple_id: string; title: string; description: string | null; status: SharedGoal['status']; due_date: string | null; created_by: string | null;
    }[];
    return rows.map((r) => ({ id: r.id, coupleId: r.couple_id, title: r.title, description: r.description ?? undefined, status: r.status, dueDate: r.due_date ?? undefined, createdBy: r.created_by ?? undefined }));
  }

  async saveGoal(goal: Partial<SharedGoal> & { title: string }) {
    const couple = (await this.getCouple()) ?? (await this.createCouple());
    const uid = await this.userId();
    const row = { title: goal.title, description: goal.description ?? null, status: goal.status ?? 'active', due_date: goal.dueDate ?? null };
    const res = goal.id
      ? await this.core().from('shared_goals').update(row).eq('id', goal.id).select('*').single()
      : await this.core().from('shared_goals').insert({ ...row, couple_id: couple.id, created_by: uid }).select('*').single();
    const r = check(res) as { id: string; couple_id: string; title: string; description: string | null; status: SharedGoal['status']; due_date: string | null };
    return { id: r.id, coupleId: r.couple_id, title: r.title, description: r.description ?? undefined, status: r.status, dueDate: r.due_date ?? undefined };
  }

  async deleteGoal(id: string) {
    check(await this.core().from('shared_goals').delete().eq('id', id));
  }

  async listActivities() {
    const rows = check(await this.core().from('shared_activities').select('*').order('created_at', { ascending: false })) as {
      id: string; couple_id: string; title: string; template_id: string | null; status: SharedActivity['status']; planned_for: string | null;
    }[];
    return rows.map((r) => ({ id: r.id, coupleId: r.couple_id, title: r.title, templateId: r.template_id ?? undefined, status: r.status, plannedFor: r.planned_for ?? undefined }));
  }

  async saveActivity(a: Partial<SharedActivity> & { title: string }) {
    const couple = (await this.getCouple()) ?? (await this.createCouple());
    const uid = await this.userId();
    const row = { title: a.title, template_id: a.templateId ?? null, status: a.status ?? 'planned', planned_for: a.plannedFor ?? null };
    const res = a.id
      ? await this.core().from('shared_activities').update(row).eq('id', a.id).select('*').single()
      : await this.core().from('shared_activities').insert({ ...row, couple_id: couple.id, created_by: uid }).select('*').single();
    const r = check(res) as { id: string; couple_id: string; title: string; template_id: string | null; status: SharedActivity['status']; planned_for: string | null };
    return { id: r.id, coupleId: r.couple_id, title: r.title, templateId: r.template_id ?? undefined, status: r.status, plannedFor: r.planned_for ?? undefined };
  }

  async deleteActivity(id: string) {
    check(await this.core().from('shared_activities').delete().eq('id', id));
  }

  async listEvents() {
    const uid = await this.userId();
    const rows = check(await this.client.schema('calendar').from('events').select('*, event_reminders(offset_minutes, user_id)')) as EventRow[];
    return rows.map((r) => this.toEvent(r, uid));
  }

  private toEvent(r: EventRow, uid: string): CalendarEvent {
    return {
      id: r.id,
      ownerId: r.owner_id,
      coupleId: r.couple_id ?? undefined,
      title: r.title,
      notes: r.notes ?? undefined,
      kind: r.kind,
      allDay: r.all_day,
      localDate: r.local_date ?? undefined,
      startsAt: r.starts_at ?? undefined,
      endsAt: r.ends_at ?? undefined,
      timeZone: r.time_zone,
      visibility: r.visibility,
      recurrence: r.recurrence,
      recurrenceUntil: r.recurrence_until ?? undefined,
      version: r.version,
      reminders: (r.event_reminders ?? []).filter((x) => x.user_id === uid).map((x) => x.offset_minutes),
    };
  }

  async saveEvent(input: EventInput, id?: string, expectedVersion?: number) {
    const uid = await this.userId();
    let coupleId: string | null = null;
    if (input.visibility === 'shared') {
      const couple = await this.getCouple();
      if (!couple) throw new AppError('invalid', 'Create your couple first to share events.');
      coupleId = couple.id;
    }
    const row = {
      title: input.title,
      notes: input.notes ?? null,
      kind: input.kind,
      all_day: input.allDay,
      local_date: input.allDay ? input.localDate ?? null : null,
      starts_at: input.allDay ? null : input.startsAt ?? null,
      ends_at: input.allDay ? null : input.endsAt ?? null,
      time_zone: input.timeZone,
      visibility: input.visibility,
      couple_id: coupleId,
      recurrence: input.recurrence,
      recurrence_until: input.recurrenceUntil ?? null,
    };
    const events = this.client.schema('calendar').from('events');
    let saved: EventRow;
    if (id) {
      // Optimistic concurrency: a stale version updates nothing and is reported as a conflict (412).
      let q = events.update(row).eq('id', id);
      if (expectedVersion !== undefined) q = q.eq('version', expectedVersion);
      const rows = check(await q.select('*')) as EventRow[];
      if (!rows[0]) throw new AppError('conflict', 'This event changed since you opened it. Close it and try again.');
      saved = rows[0];
    } else {
      saved = check(await events.insert({ ...row, owner_id: uid }).select('*').single()) as EventRow;
    }
    const reminders = this.client.schema('calendar').from('event_reminders');
    check(await reminders.delete().eq('event_id', saved.id).eq('user_id', uid));
    if (input.reminders.length) {
      check(await reminders.insert([...new Set(input.reminders)].map((m) => ({ event_id: saved.id, user_id: uid, offset_minutes: m }))));
    }
    return this.toEvent({ ...saved, event_reminders: input.reminders.map((m) => ({ offset_minutes: m, user_id: uid })) }, uid);
  }

  async deleteEvent(id: string) {
    check(await this.client.schema('calendar').from('events').delete().eq('id', id));
  }

  async getNotificationPrefs(): Promise<NotificationPrefs> {
    const uid = await this.userId();
    const r = check(await this.core().from('notification_prefs').select('*').eq('user_id', uid).maybeSingle()) as Record<string, unknown> | null;
    if (!r) return DEFAULT_NOTIFICATION_PREFS;
    const t = (v: unknown) => (typeof v === 'string' ? v.slice(0, 5) : undefined);
    return {
      morningEnabled: !!r.morning_enabled,
      morningTime: t(r.morning_time) ?? DEFAULT_NOTIFICATION_PREFS.morningTime,
      eveningEnabled: !!r.evening_enabled,
      eveningTime: t(r.evening_time) ?? DEFAULT_NOTIFICATION_PREFS.eveningTime,
      frequency: r.frequency as NotificationPrefs['frequency'],
      quietStart: t(r.quiet_start),
      quietEnd: t(r.quiet_end),
      calendarReminders: !!r.calendar_reminders,
      anniversaryReminders: !!r.anniversary_reminders,
      showPreviews: !!r.show_previews,
    };
  }

  async saveNotificationPrefs(p: NotificationPrefs) {
    const uid = await this.userId();
    check(
      await this.core().from('notification_prefs').upsert({
        user_id: uid,
        morning_enabled: p.morningEnabled,
        morning_time: p.morningTime,
        evening_enabled: p.eveningEnabled,
        evening_time: p.eveningTime,
        frequency: p.frequency,
        quiet_start: p.quietStart ?? null,
        quiet_end: p.quietEnd ?? null,
        calendar_reminders: p.calendarReminders,
        anniversary_reminders: p.anniversaryReminders,
        show_previews: p.showPreviews,
      }),
    );
  }

  async listProgress(): Promise<ExerciseProgress[]> {
    const rows = check(await this.client.schema('growth').from('exercise_progress').select('*')) as { content_id: string; state: ExerciseProgress['state']; completed_at: string | null }[];
    return rows.map((r) => ({ contentId: r.content_id, state: r.state, completedAt: r.completed_at ?? undefined }));
  }

  async saveProgress(p: ExerciseProgress) {
    const uid = await this.userId();
    check(await this.client.schema('growth').from('exercise_progress').upsert({ user_id: uid, content_id: p.contentId, state: p.state, completed_at: p.completedAt ?? null }));
  }

  async askCoach(req: CoachRequest): Promise<CoachResponse> {
    const { data, error } = await this.client.functions.invoke<CoachResponse>('ai-gateway', { body: req });
    if (error) {
      const ctx = (error as { context?: Response }).context;
      const status = ctx?.status ?? 0;
      let retryAfter: number | undefined;
      try {
        const body = (await ctx?.json()) as { retry_after?: number } | undefined;
        retryAfter = body?.retry_after;
      } catch {
        // Body was not JSON.
      }
      if (status === 401) throw new AppError('unauthenticated', 'Sign in again.');
      if (status === 422) throw new AppError('invalid', 'Check your message and try again.');
      if (status === 429) throw new AppError('rate_limited', 'Limit reached.', retryAfter);
      if (status === 503) throw new AppError('maintenance', 'Coach is switched off right now.');
      if (status === 0) throw new AppError('network', error.message);
      throw new AppError('ai_unavailable', error.message);
    }
    if (!data) throw new AppError('ai_unavailable', 'Empty response.');
    return data;
  }

  async requestAccountDeletion() {
    const purge = check(await this.client.rpc('request_account_deletion')) as string;
    await this.signOutEverywhere();
    return { purgeAfter: purge };
  }
}
