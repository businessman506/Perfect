/**
 * Domain types for server-zone data (privacy classes 1 and 2). Nothing here may carry cycle or
 * other health data; cycle data lives only in the on-device cycle vault.
 */
import type { LocalDay } from '@/lib/dates';
import type { CoachRequest, CoachResponse } from '../../supabase/functions/_shared/coach/contract';

export interface Session {
  userId: string;
  email: string;
  emailConfirmed: boolean;
}

export type OnboardingState = 'new' | 'profile_done' | 'complete';

export interface Profile {
  userId: string;
  displayName: string;
  pronouns?: string;
  birthday?: LocalDay;
  locale: string;
  timeZone: string;
  onboardingState: OnboardingState;
  deletedAt?: string;
}

export const RELATIONSHIP_STAGES = ['dating', 'committed', 'engaged', 'married', 'long_distance', 'other'] as const;
export type RelationshipStage = (typeof RELATIONSHIP_STAGES)[number];
export const LOVE_LANGUAGES = ['words', 'quality_time', 'acts_of_service', 'gifts', 'touch'] as const;
export type LoveLanguage = (typeof LOVE_LANGUAGES)[number];
export const COMMUNICATION_STYLES = ['direct', 'gentle', 'playful', 'reflective'] as const;
export type CommunicationStyle = (typeof COMMUNICATION_STYLES)[number];
export const CONFLICT_STYLES = ['talk_now', 'time_to_think', 'write_it_down', 'with_humour'] as const;
export type ConflictStyle = (typeof CONFLICT_STYLES)[number];
export const CHECK_IN_PREFERENCES = ['morning', 'evening', 'weekly', 'as_needed'] as const;
export type CheckInPreference = (typeof CHECK_IN_PREFERENCES)[number];
export const FOCUS_AREAS = ['communication', 'quality_time', 'conflict', 'intimacy', 'trust', 'fun', 'growth', 'planning'] as const;
export type FocusArea = (typeof FOCUS_AREAS)[number];

export interface RelationshipProfile {
  userId: string;
  stage?: RelationshipStage;
  focusAreas: FocusArea[];
  loveLanguages: LoveLanguage[];
  communicationStyle?: CommunicationStyle;
  conflictStyle?: ConflictStyle;
  checkInPreference?: CheckInPreference;
  shareWithPartner: boolean;
}

export type CoupleStatus = 'pending_partner' | 'active' | 'ended';

export interface Couple {
  id: string;
  status: CoupleStatus;
  relationshipName?: string;
  anniversaryDate?: LocalDay;
  togetherSince?: LocalDay;
  startedAt?: string;
}

export interface Partner {
  userId: string;
  displayName: string;
  joinedAt: string;
}

export interface CreatedInvitation {
  invitationId: string;
  token: string;
  link: string;
  expiresAt: string;
}

export interface PendingInvitation {
  id: string;
  expiresAt: string;
  createdAt: string;
}

export interface SharedGoal {
  id: string;
  coupleId: string;
  title: string;
  description?: string;
  status: 'active' | 'done';
  dueDate?: LocalDay;
  createdBy?: string;
}

export interface SharedActivity {
  id: string;
  coupleId: string;
  title: string;
  templateId?: string;
  status: 'planned' | 'done';
  plannedFor?: LocalDay;
}

export const EVENT_KINDS = ['event', 'anniversary', 'birthday', 'milestone', 'date_night'] as const;
export type EventKind = (typeof EVENT_KINDS)[number];
export const RECURRENCES = ['none', 'daily', 'weekly', 'monthly', 'yearly'] as const;
export type Recurrence = (typeof RECURRENCES)[number];
export type Visibility = 'private' | 'shared';

export interface CalendarEvent {
  id: string;
  ownerId: string;
  coupleId?: string;
  title: string;
  notes?: string;
  kind: EventKind;
  allDay: boolean;
  /** For all-day events. */
  localDate?: LocalDay;
  /** For timed events, ISO instants. */
  startsAt?: string;
  endsAt?: string;
  timeZone: string;
  visibility: Visibility;
  recurrence: Recurrence;
  recurrenceUntil?: LocalDay;
  /** Reminder offsets in minutes before the occurrence, for the current user. */
  reminders: number[];
  version: number;
}

export type EventInput = Omit<CalendarEvent, 'id' | 'ownerId' | 'version' | 'coupleId'>;

export type Frequency = 'daily' | 'weekdays' | 'three_per_week' | 'weekly';

export interface NotificationPrefs {
  morningEnabled: boolean;
  morningTime: string; // HH:MM
  eveningEnabled: boolean;
  eveningTime: string;
  frequency: Frequency;
  quietStart?: string;
  quietEnd?: string;
  calendarReminders: boolean;
  anniversaryReminders: boolean;
  showPreviews: boolean;
}

export const DEFAULT_NOTIFICATION_PREFS: NotificationPrefs = {
  morningEnabled: false,
  morningTime: '08:30',
  eveningEnabled: false,
  eveningTime: '20:30',
  frequency: 'daily',
  quietStart: '22:00',
  quietEnd: '07:30',
  calendarReminders: true,
  anniversaryReminders: true,
  showPreviews: false,
};

export interface ExerciseProgress {
  contentId: string;
  state: 'started' | 'completed';
  completedAt?: string;
}

export type { CoachRequest, CoachResponse };

export interface SignUpInput {
  email: string;
  password: string;
  displayName: string;
  ageConfirmed: boolean;
  termsAccepted: boolean;
}

/**
 * Everything the app asks of the server. Two implementations: Supabase (real) and local preview
 * (single device, clearly labelled, used when no Supabase project is configured).
 */
export interface Backend {
  readonly kind: 'supabase' | 'preview';
  // Auth
  getSession(): Promise<Session | null>;
  onSessionChange(cb: (s: Session | null) => void): () => void;
  signUp(input: SignUpInput): Promise<{ needsEmailConfirmation: boolean }>;
  signIn(email: string, password: string): Promise<void>;
  signOut(): Promise<void>;
  requestPasswordReset(email: string): Promise<void>;
  signOutEverywhere(): Promise<void>;
  // Profile
  getProfile(): Promise<Profile | null>;
  saveProfile(patch: Partial<Omit<Profile, 'userId'>>): Promise<Profile>;
  getRelationshipProfile(): Promise<RelationshipProfile | null>;
  saveRelationshipProfile(p: Omit<RelationshipProfile, 'userId'>): Promise<RelationshipProfile>;
  getPartnerPreferences(): Promise<RelationshipProfile | null>;
  // Couple
  getCouple(): Promise<Couple | null>;
  createCouple(): Promise<Couple>;
  updateCouple(patch: Pick<Couple, 'relationshipName' | 'anniversaryDate' | 'togetherSince'>): Promise<Couple>;
  getPartner(): Promise<Partner | null>;
  createInvitation(): Promise<CreatedInvitation>;
  listPendingInvitations(): Promise<PendingInvitation[]>;
  revokeInvitation(id: string): Promise<void>;
  previewInvitation(token: string): Promise<{ inviterName: string; expiresAt: string }>;
  acceptInvitation(token: string): Promise<void>;
  declineInvitation(token: string): Promise<void>;
  unlinkCouple(): Promise<void>;
  // Shared goals and activities
  listGoals(): Promise<SharedGoal[]>;
  saveGoal(goal: Partial<SharedGoal> & { title: string }): Promise<SharedGoal>;
  deleteGoal(id: string): Promise<void>;
  listActivities(): Promise<SharedActivity[]>;
  saveActivity(a: Partial<SharedActivity> & { title: string }): Promise<SharedActivity>;
  deleteActivity(id: string): Promise<void>;
  // Calendar
  listEvents(): Promise<CalendarEvent[]>;
  saveEvent(input: EventInput, id?: string, expectedVersion?: number): Promise<CalendarEvent>;
  deleteEvent(id: string): Promise<void>;
  // Notifications
  getNotificationPrefs(): Promise<NotificationPrefs>;
  saveNotificationPrefs(p: NotificationPrefs): Promise<void>;
  // Growth
  listProgress(): Promise<ExerciseProgress[]>;
  saveProgress(p: ExerciseProgress): Promise<void>;
  // Coach
  askCoach(req: CoachRequest): Promise<CoachResponse>;
  // Account
  requestAccountDeletion(): Promise<{ purgeAfter: string }>;
}
