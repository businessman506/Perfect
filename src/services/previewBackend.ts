/**
 * Local preview backend. Used only when no Supabase project is configured (config.isPreviewMode),
 * and refused in production builds. Data stays in this device's app storage, nothing syncs, and
 * the interface labels every server-dependent feature as unavailable instead of faking it:
 * partner invitations cannot be delivered or accepted and Conversation Coach cannot run.
 */
import * as Crypto from 'expo-crypto';
import { AppError } from '@/lib/errors';
import { deviceTimeZone } from '@/lib/dates';
import { newId } from '@/lib/id';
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
  type SignUpInput,
} from './types';

interface Account {
  userId: string;
  email: string;
  passwordHash: string;
  salt: string;
}

interface Db {
  accounts: Account[];
  sessionUserId?: string;
  profiles: Record<string, Profile>;
  relationship: Record<string, RelationshipProfile>;
  couples: Record<string, Couple & { ownerId: string }>;
  goals: (SharedGoal & { ownerId: string })[];
  activities: (SharedActivity & { ownerId: string })[];
  events: CalendarEvent[];
  notif: Record<string, NotificationPrefs>;
  progress: Record<string, ExerciseProgress[]>;
}

const KEY = 'perfect.preview.db.v1';
const empty = (): Db => ({ accounts: [], profiles: {}, relationship: {}, couples: {}, goals: [], activities: [], events: [], notif: {}, progress: {} });

const NEEDS_SERVER = 'This needs the PERFECT server. Preview mode keeps everything on this device.';

async function hash(password: string, salt: string) {
  return Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, `${salt}:${password}`);
}

export class PreviewBackend implements Backend {
  readonly kind = 'preview' as const;
  private cache?: Db;
  private listeners = new Set<(s: Session | null) => void>();

  private async db(): Promise<Db> {
    if (!this.cache) {
      const raw = await AsyncStorage.getItem(KEY);
      this.cache = raw ? { ...empty(), ...(JSON.parse(raw) as Db) } : empty();
    }
    return this.cache;
  }
  private async save() {
    if (this.cache) await AsyncStorage.setItem(KEY, JSON.stringify(this.cache));
  }
  private async uid() {
    const db = await this.db();
    if (!db.sessionUserId) throw new AppError('unauthenticated', 'Sign in first.');
    return db.sessionUserId;
  }
  private async session(): Promise<Session | null> {
    const db = await this.db();
    const acc = db.accounts.find((a) => a.userId === db.sessionUserId);
    return acc ? { userId: acc.userId, email: acc.email, emailConfirmed: true } : null;
  }
  private async emit() {
    const s = await this.session();
    this.listeners.forEach((l) => l(s));
  }

  getSession() {
    return this.session();
  }
  onSessionChange(cb: (s: Session | null) => void) {
    this.listeners.add(cb);
    return () => {
      this.listeners.delete(cb);
    };
  }

  async signUp(input: SignUpInput) {
    if (!input.ageConfirmed) throw new AppError('invalid', 'PERFECT is for adults aged 18 and over.');
    if (!input.termsAccepted) throw new AppError('invalid', 'Accept the terms and privacy notice to continue.');
    const db = await this.db();
    const email = input.email.trim().toLowerCase();
    if (db.accounts.some((a) => a.email === email)) throw new AppError('conflict', 'An account with this email already exists on this device.');
    const salt = newId();
    const userId = newId();
    db.accounts.push({ userId, email, salt, passwordHash: await hash(input.password, salt) });
    db.profiles[userId] = { userId, displayName: input.displayName.trim().slice(0, 40), locale: 'en', timeZone: deviceTimeZone(), onboardingState: 'new' };
    db.sessionUserId = userId;
    await this.save();
    await this.emit();
    return { needsEmailConfirmation: false };
  }

  async signIn(email: string, password: string) {
    const db = await this.db();
    const acc = db.accounts.find((a) => a.email === email.trim().toLowerCase());
    if (!acc || (await hash(password, acc.salt)) !== acc.passwordHash) throw new AppError('unauthenticated', "That email and password don't match.");
    db.sessionUserId = acc.userId;
    await this.save();
    await this.emit();
  }

  async signOut() {
    const db = await this.db();
    db.sessionUserId = undefined;
    await this.save();
    await this.emit();
  }
  signOutEverywhere() {
    return this.signOut();
  }
  async requestPasswordReset() {
    throw new AppError('not_configured', 'Password reset emails need the PERFECT server.');
  }

  async getProfile() {
    const db = await this.db();
    return db.profiles[await this.uid()] ?? null;
  }
  async saveProfile(patch: Partial<Omit<Profile, 'userId'>>) {
    const db = await this.db();
    const uid = await this.uid();
    const next = { ...db.profiles[uid]!, ...patch };
    db.profiles[uid] = next;
    await this.save();
    return next;
  }
  async getRelationshipProfile() {
    const db = await this.db();
    return db.relationship[await this.uid()] ?? null;
  }
  async saveRelationshipProfile(p: Omit<RelationshipProfile, 'userId'>) {
    const db = await this.db();
    const uid = await this.uid();
    db.relationship[uid] = { ...p, userId: uid };
    await this.save();
    return db.relationship[uid]!;
  }
  async getPartnerPreferences() {
    return null;
  }

  async getCouple() {
    const db = await this.db();
    const uid = await this.uid();
    const c = Object.values(db.couples).find((x) => x.ownerId === uid && x.status !== 'ended');
    if (!c) return null;
    const { ownerId: _owner, ...couple } = c;
    return couple;
  }
  async createCouple() {
    const existing = await this.getCouple();
    if (existing) return existing;
    const db = await this.db();
    const c = { id: newId(), status: 'pending_partner' as const, ownerId: await this.uid() };
    db.couples[c.id] = c;
    await this.save();
    return { id: c.id, status: c.status };
  }
  async updateCouple(patch: Pick<Couple, 'relationshipName' | 'anniversaryDate' | 'togetherSince'>) {
    const c = await this.createCouple();
    const db = await this.db();
    db.couples[c.id] = { ...db.couples[c.id]!, ...patch };
    await this.save();
    return (await this.getCouple())!;
  }
  async getPartner() {
    return null;
  }
  async createInvitation(): Promise<never> {
    throw new AppError('not_configured', `Partner invitations can't be delivered in preview mode. ${NEEDS_SERVER}`);
  }
  async listPendingInvitations() {
    return [];
  }
  async revokeInvitation() {
    throw new AppError('not_configured', NEEDS_SERVER);
  }
  async previewInvitation(): Promise<never> {
    throw new AppError('not_configured', `Invitations can't be accepted in preview mode. ${NEEDS_SERVER}`);
  }
  async acceptInvitation() {
    throw new AppError('not_configured', NEEDS_SERVER);
  }
  async declineInvitation() {
    throw new AppError('not_configured', NEEDS_SERVER);
  }
  async unlinkCouple() {
    const db = await this.db();
    const c = await this.getCouple();
    if (c) db.couples[c.id] = { ...db.couples[c.id]!, status: 'ended' };
    await this.save();
  }

  async listGoals() {
    const db = await this.db();
    const c = await this.getCouple();
    return c ? db.goals.filter((g) => g.coupleId === c.id) : [];
  }
  async saveGoal(goal: Partial<SharedGoal> & { title: string }) {
    const db = await this.db();
    const c = await this.createCouple();
    const uid = await this.uid();
    const prev = goal.id ? db.goals.find((g) => g.id === goal.id) : undefined;
    const next = { ...prev, ...goal, id: prev?.id ?? newId(), coupleId: c.id, status: goal.status ?? prev?.status ?? 'active', ownerId: uid, createdBy: uid };
    db.goals = [next, ...db.goals.filter((g) => g.id !== next.id)];
    await this.save();
    return next;
  }
  async deleteGoal(id: string) {
    const db = await this.db();
    db.goals = db.goals.filter((g) => g.id !== id);
    await this.save();
  }
  async listActivities() {
    const db = await this.db();
    const c = await this.getCouple();
    return c ? db.activities.filter((a) => a.coupleId === c.id) : [];
  }
  async saveActivity(a: Partial<SharedActivity> & { title: string }) {
    const db = await this.db();
    const c = await this.createCouple();
    const prev = a.id ? db.activities.find((x) => x.id === a.id) : undefined;
    const next = { ...prev, ...a, id: prev?.id ?? newId(), coupleId: c.id, status: a.status ?? prev?.status ?? 'planned', ownerId: await this.uid() };
    db.activities = [next, ...db.activities.filter((x) => x.id !== next.id)];
    await this.save();
    return next;
  }
  async deleteActivity(id: string) {
    const db = await this.db();
    db.activities = db.activities.filter((x) => x.id !== id);
    await this.save();
  }

  async listEvents() {
    const db = await this.db();
    const uid = await this.uid();
    return db.events.filter((e) => e.ownerId === uid);
  }
  async saveEvent(input: EventInput, id?: string, expectedVersion?: number) {
    const db = await this.db();
    const uid = await this.uid();
    const prev = id ? db.events.find((e) => e.id === id && e.ownerId === uid) : undefined;
    if (id && !prev) throw new AppError('not_found', 'Event not found.');
    if (prev && expectedVersion !== undefined && prev.version !== expectedVersion) {
      throw new AppError('conflict', 'This event changed since you opened it. Close it and try again.');
    }
    const couple = input.visibility === 'shared' ? await this.createCouple() : undefined;
    const next: CalendarEvent = { ...input, id: prev?.id ?? newId(), ownerId: uid, coupleId: couple?.id, version: (prev?.version ?? 0) + 1 };
    db.events = [...db.events.filter((e) => e.id !== next.id), next];
    await this.save();
    return next;
  }
  async deleteEvent(id: string) {
    const db = await this.db();
    db.events = db.events.filter((e) => e.id !== id);
    await this.save();
  }

  async getNotificationPrefs() {
    const db = await this.db();
    return db.notif[await this.uid()] ?? DEFAULT_NOTIFICATION_PREFS;
  }
  async saveNotificationPrefs(p: NotificationPrefs) {
    const db = await this.db();
    db.notif[await this.uid()] = p;
    await this.save();
  }
  async listProgress() {
    const db = await this.db();
    return db.progress[await this.uid()] ?? [];
  }
  async saveProgress(p: ExerciseProgress) {
    const db = await this.db();
    const uid = await this.uid();
    db.progress[uid] = [...(db.progress[uid] ?? []).filter((x) => x.contentId !== p.contentId), p];
    await this.save();
  }

  async askCoach(): Promise<never> {
    throw new AppError('not_configured', 'Conversation Coach runs on the PERFECT server, which is not set up in this preview build. Nothing you typed was sent anywhere.');
  }

  async requestAccountDeletion() {
    const db = await this.db();
    const uid = await this.uid();
    delete db.profiles[uid];
    delete db.relationship[uid];
    delete db.notif[uid];
    delete db.progress[uid];
    db.events = db.events.filter((e) => e.ownerId !== uid);
    db.goals = db.goals.filter((g) => g.ownerId !== uid);
    db.activities = db.activities.filter((a) => a.ownerId !== uid);
    for (const [id, c] of Object.entries(db.couples)) if (c.ownerId === uid) delete db.couples[id];
    db.accounts = db.accounts.filter((a) => a.userId !== uid);
    db.sessionUserId = undefined;
    await this.save();
    await this.emit();
    return { purgeAfter: new Date().toISOString() };
  }

  /** Test helper. */
  async resetForTests() {
    this.cache = empty();
    await AsyncStorage.removeItem(KEY);
  }
}
