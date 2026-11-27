/**
 * Recurrence expansion and time-zone handling for calendar events (FR-029 to FR-035).
 *
 * - All-day events repeat on local calendar days and never move when the person travels.
 * - Timed events keep their wall-clock time in the zone they were created in, so a 19:00 dinner
 *   stays at 19:00 across daylight-saving changes.
 * - Monthly repeats on a day a month lacks (31st) skip that month; yearly repeats on 29 February
 *   fall on 28 February in other years [A].
 */
import { addDays, compareDays, daysInMonth, diffDays, formatYmd, parseDay, toLocalDay, zonedParts, zonedTimeToUtc, type LocalDay } from '@/lib/dates';
import type { CalendarEvent } from '@/services/types';

export interface Occurrence {
  event: CalendarEvent;
  /** Local day of the occurrence (in the event's zone for timed events). */
  day: LocalDay;
  startsAt?: Date;
  endsAt?: Date;
}

function baseDay(e: CalendarEvent): { day: LocalDay; hour: number; minute: number } | null {
  if (e.allDay) return e.localDate ? { day: e.localDate, hour: 0, minute: 0 } : null;
  if (!e.startsAt) return null;
  const p = zonedParts(new Date(e.startsAt), e.timeZone);
  return { day: formatYmd(p.year, p.month, p.day), hour: p.hour, minute: p.minute };
}

/** Does the event repeat onto `day`? */
export function occursOn(e: CalendarEvent, start: LocalDay, day: LocalDay): boolean {
  if (compareDays(day, start) < 0) return false;
  if (e.recurrenceUntil && compareDays(day, e.recurrenceUntil) > 0) return false;
  const a = parseDay(start);
  const b = parseDay(day);
  switch (e.recurrence) {
    case 'none':
      return day === start;
    case 'daily':
      return true;
    case 'weekly':
      return diffDays(start, day) % 7 === 0;
    case 'monthly':
      return a.d === b.d;
    case 'yearly': {
      if (a.m !== b.m) return false;
      if (a.m === 2 && a.d === 29 && daysInMonth(b.y, 2) === 28) return b.d === 28;
      return a.d === b.d;
    }
  }
}

/** All occurrences of the events between two local days, inclusive, sorted by time. */
export function expandOccurrences(events: CalendarEvent[], from: LocalDay, to: LocalDay): Occurrence[] {
  const out: Occurrence[] = [];
  const span = diffDays(from, to);
  for (const e of events) {
    const base = baseDay(e);
    if (!base) continue;
    const durationMs = !e.allDay && e.startsAt && e.endsAt ? new Date(e.endsAt).getTime() - new Date(e.startsAt).getTime() : 0;
    for (let i = 0; i <= span; i++) {
      const day = addDays(from, i);
      if (!occursOn(e, base.day, day)) continue;
      if (e.allDay) {
        out.push({ event: e, day });
      } else {
        const startsAt = zonedTimeToUtc(day, base.hour, base.minute, e.timeZone);
        out.push({ event: e, day, startsAt, endsAt: durationMs ? new Date(startsAt.getTime() + durationMs) : undefined });
      }
    }
  }
  return out.sort((x, y) => {
    const dx = compareDays(x.day, y.day);
    if (dx !== 0) return dx;
    return (x.startsAt?.getTime() ?? 0) - (y.startsAt?.getTime() ?? 0);
  });
}

/** Local day of an occurrence as seen from the viewer's zone (for agenda grouping). */
export function viewerDay(o: Occurrence, viewerZone?: string): LocalDay {
  return o.startsAt ? toLocalDay(o.startsAt, viewerZone) : o.day;
}

/** Upcoming important dates for Home: anniversaries, birthdays and milestones first. */
export function importantUpcoming(events: CalendarEvent[], today: LocalDay, days = 30, limit = 3): Occurrence[] {
  return expandOccurrences(events, today, addDays(today, days))
    .filter((o) => o.event.kind !== 'event' || o.event.visibility === 'shared')
    .slice(0, limit);
}

export const KIND_LABELS: Record<CalendarEvent['kind'], string> = {
  event: 'Event',
  anniversary: 'Anniversary',
  birthday: 'Birthday',
  milestone: 'Milestone',
  date_night: 'Date night',
};

export const RECURRENCE_LABELS: Record<CalendarEvent['recurrence'], string> = {
  none: 'Does not repeat',
  daily: 'Every day',
  weekly: 'Every week',
  monthly: 'Every month',
  yearly: 'Every year',
};

export const REMINDER_OPTIONS: { minutes: number; label: string }[] = [
  { minutes: 0, label: 'At the time' },
  { minutes: 30, label: '30 minutes before' },
  { minutes: 120, label: '2 hours before' },
  { minutes: 1440, label: '1 day before' },
  { minutes: 10080, label: '1 week before' },
];

export interface EventDraft {
  title: string;
  allDay: boolean;
  localDate?: LocalDay;
  startTime?: string;
  endTime?: string;
}

export function validateEventDraft(d: EventDraft): string | null {
  if (!d.title.trim()) return 'Give the event a name.';
  if (d.title.trim().length > 120) return 'Keep the name under 120 characters.';
  if (!d.localDate) return 'Choose a date.';
  if (!d.allDay) {
    if (!d.startTime) return 'Choose a start time.';
    if (d.endTime && d.endTime < d.startTime) return "The end time can't be before the start time.";
  }
  return null;
}
