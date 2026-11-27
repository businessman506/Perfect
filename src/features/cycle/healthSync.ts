import { addDays, compareDays, diffDays, toLocalDay, type LocalDay } from '@/lib/dates';
import type { Period } from './engine';
import type { HealthSample } from './types';

/** A day is a bleeding day when its flow sample says anything other than "none". */
function sampleDay(s: HealthSample, fallbackZone?: string): LocalDay {
  // Cycle days use the local calendar date where the sample was recorded (cycle brief).
  return toLocalDay(new Date(s.startAt), s.timeZone ?? fallbackZone);
}

/**
 * Re-derives periods from imported samples on every sync (tech spec 2.4). Consecutive bleeding
 * days, allowing one missing day, form one period; a sample flagged as a cycle start always opens
 * a new period.
 */
export function derivePeriodsFromSamples(samples: HealthSample[], fallbackZone?: string): Period[] {
  const days = new Map<LocalDay, { cycleStart: boolean; uuid: string }>();
  for (const s of samples) {
    if (s.flow === 'none') continue;
    const day = sampleDay(s, fallbackZone);
    const prev = days.get(day);
    days.set(day, { cycleStart: (prev?.cycleStart ?? false) || s.cycleStart, uuid: prev?.uuid ?? s.uuid });
  }
  const ordered = [...days.entries()].sort((a, b) => compareDays(a[0], b[0]));
  const periods: Period[] = [];
  let current: { start: LocalDay; end: LocalDay; uuid: string } | null = null;
  for (const [day, info] of ordered) {
    if (current && !info.cycleStart && diffDays(current.end, day) <= 2) {
      current.end = day;
      continue;
    }
    if (current) periods.push({ id: `hk:${current.uuid}`, startDate: current.start, endDate: current.end, source: 'apple_health' });
    current = { start: day, end: day, uuid: info.uuid };
  }
  if (current) periods.push({ id: `hk:${current.uuid}`, startDate: current.start, endDate: current.end, source: 'apple_health' });
  return periods;
}

/** Whole months of history covered by the samples, for the "Limited history" state (CY-07). */
export function historyMonths(periods: Period[], todayDay: LocalDay): number {
  if (periods.length === 0) return 0;
  const first = periods.reduce((min, p) => (compareDays(p.startDate, min) < 0 ? p.startDate : min), periods[0]!.startDate);
  return Math.floor(diffDays(first, todayDay) / 30.4);
}

export const LIMITED_HISTORY_MONTHS = 3;

export function expectedEnd(p: Period, defaultLength: number): LocalDay {
  return p.endDate ?? addDays(p.startDate, defaultLength - 1);
}
