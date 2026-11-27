/**
 * Notification planner (FR-039, FR-040; spec 9.3). Pure: decides which local notifications to
 * schedule. The service applies the plan with expo-notifications.
 *
 * Rules:
 * - Lock-screen text is generic. It never names a person, health topic, cycle phase or sharing
 *   category (P8). A shared event title appears only when the person turned previews on.
 * - Connection prompts (morning, evening) follow the chosen frequency and are skipped inside
 *   quiet hours. Event and anniversary reminders inside quiet hours move to the end of quiet hours
 *   when that is still before the event, otherwise they keep their time.
 * - At most one morning and one evening prompt per day; the plan is capped at 60 items because
 *   iOS keeps only 64 pending local notifications.
 * - Cycle reminders are never planned here: they are local to the cycle vault and use the fixed
 *   text "A private PERFECT reminder is ready." (tech spec 3.6).
 */
import { addDays, weekdayOf, zonedTimeToUtc, type LocalDay } from '@/lib/dates';
import { expandOccurrences } from '@/features/calendar/recurrence';
import type { CalendarEvent, Frequency, NotificationPrefs } from '@/services/types';

export type PlannedKind = 'morning' | 'evening' | 'event' | 'anniversary';

export interface PlannedNotification {
  id: string;
  kind: PlannedKind;
  title: string;
  body: string;
  at: Date;
  /** Opaque route opened after unlock; never contains content. */
  route: string;
}

export const MAX_PLANNED = 60;
export const COPY = {
  title: 'PERFECT',
  morning: 'Your moment for today is ready.',
  evening: 'A small moment to connect is waiting.',
  eventGeneric: 'You have an event soon.',
  anniversary: 'A special date is coming up.',
} as const;

export function frequencyAllows(freq: Frequency, day: LocalDay): boolean {
  const wd = weekdayOf(day);
  switch (freq) {
    case 'daily':
      return true;
    case 'weekdays':
      return wd >= 1 && wd <= 5;
    case 'three_per_week':
      return wd === 1 || wd === 3 || wd === 5;
    case 'weekly':
      return wd === 1;
  }
}

const toMinutes = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
};

/** True when a wall-clock minute-of-day falls inside quiet hours (which may cross midnight). */
export function inQuietHours(minuteOfDay: number, quietStart?: string, quietEnd?: string): boolean {
  if (!quietStart || !quietEnd) return false;
  const s = toMinutes(quietStart);
  const e = toMinutes(quietEnd);
  if (s === e) return false;
  return s < e ? minuteOfDay >= s && minuteOfDay < e : minuteOfDay >= s || minuteOfDay < e;
}

function minuteOfDayIn(at: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone, hourCycle: 'h23', hour: '2-digit', minute: '2-digit' }).formatToParts(at);
  const h = Number(parts.find((p) => p.type === 'hour')?.value ?? 0) % 24;
  const m = Number(parts.find((p) => p.type === 'minute')?.value ?? 0);
  return h * 60 + m;
}

export interface PlanInput {
  prefs: NotificationPrefs;
  events: CalendarEvent[];
  anniversary?: LocalDay;
  today: LocalDay;
  now: Date;
  timeZone: string;
  days?: number;
}

export function planNotifications(input: PlanInput): PlannedNotification[] {
  const { prefs, events, today, now, timeZone } = input;
  const days = input.days ?? 14;
  const plan: PlannedNotification[] = [];
  const at = (day: LocalDay, hhmm: string) => {
    const [h, m] = hhmm.split(':').map(Number);
    return zonedTimeToUtc(day, h ?? 0, m ?? 0, timeZone);
  };
  const quiet = (d: Date) => inQuietHours(minuteOfDayIn(d, timeZone), prefs.quietStart, prefs.quietEnd);

  for (let i = 0; i < days; i++) {
    const day = addDays(today, i);
    if (!frequencyAllows(prefs.frequency, day)) continue;
    if (prefs.morningEnabled) {
      const when = at(day, prefs.morningTime);
      if (when > now && !quiet(when)) plan.push({ id: `morning:${day}`, kind: 'morning', title: COPY.title, body: COPY.morning, at: when, route: '/home' });
    }
    if (prefs.eveningEnabled) {
      const when = at(day, prefs.eveningTime);
      if (when > now && !quiet(when)) plan.push({ id: `evening:${day}`, kind: 'evening', title: COPY.title, body: COPY.evening, at: when, route: '/growth' });
    }
  }

  const shiftOutOfQuiet = (when: Date, deadline?: Date): Date => {
    if (!quiet(when) || !prefs.quietEnd) return when;
    for (let i = 0; i <= 1; i++) {
      const candidateDay = addDays(toDay(when, timeZone), i);
      const end = at(candidateDay, prefs.quietEnd);
      if (end > when) return !deadline || end < deadline ? end : when;
    }
    return when;
  };

  if (prefs.calendarReminders || prefs.anniversaryReminders) {
    for (const occ of expandOccurrences(events, today, addDays(today, days))) {
      const e = occ.event;
      const isAnniversary = e.kind === 'anniversary' || e.kind === 'birthday';
      if (isAnniversary ? !prefs.anniversaryReminders : !prefs.calendarReminders) continue;
      const start = occ.startsAt ?? at(occ.day, '09:00');
      const offsets = e.reminders.length ? e.reminders : isAnniversary ? [1440] : [];
      for (const off of offsets) {
        let when = new Date(start.getTime() - off * 60_000);
        when = shiftOutOfQuiet(when, occ.startsAt);
        if (when <= now) continue;
        const body = isAnniversary ? COPY.anniversary : prefs.showPreviews && e.visibility === 'shared' ? e.title.slice(0, 60) : COPY.eventGeneric;
        plan.push({ id: `event:${e.id}:${occ.day}:${off}`, kind: isAnniversary ? 'anniversary' : 'event', title: COPY.title, body, at: when, route: '/calendar' });
      }
    }
  }

  if (prefs.anniversaryReminders && input.anniversary) {
    const a = input.anniversary;
    for (let i = 0; i <= days; i++) {
      const day = addDays(today, i);
      if (day.slice(5) === a.slice(5) && day !== a) {
        const when = at(addDays(day, -1), '10:00');
        if (when > now && !quiet(when)) plan.push({ id: `couple-anniversary:${day}`, kind: 'anniversary', title: COPY.title, body: COPY.anniversary, at: when, route: '/couple' });
      }
    }
  }

  const unique = new Map(plan.map((p) => [p.id, p]));
  return [...unique.values()].sort((x, y) => x.at.getTime() - y.at.getTime()).slice(0, MAX_PLANNED);
}

function toDay(d: Date, timeZone: string): LocalDay {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
  return parts as LocalDay;
}
