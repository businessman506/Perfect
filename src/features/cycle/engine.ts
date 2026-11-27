/**
 * Cycle engine. Pure functions only: no storage, no network, no logging (privacy rule PV-02).
 *
 * Method (UI/UX spec 8.3 and 15.2, tech spec 6.3 item 3):
 * - Cycle length is the MEDIAN of the latest 3 to 6 complete intervals between period starts.
 * - With fewer than 3 usable intervals the forecast is hidden; nothing is invented.
 * - Phase labels: Menstrual (early follicular), Follicular, Estimated ovulatory period, Luteal.
 * - Estimates are ranges. Ovulation is placed about 14 days before the next estimated start [A];
 *   it is labelled as an estimate and never as "fertile today".
 * - After 1.5 x the median cycle without a new record the estimate is reported as stale.
 */
import { addDays, compareDays, diffDays, type LocalDay } from '@/lib/dates';

export const MIN_INTERVALS = 3;
export const MAX_INTERVALS = 6;
/** Intervals outside this window are treated as a missed or duplicate log, not as a cycle [A]. */
export const PLAUSIBLE_INTERVAL = { min: 15, max: 60 } as const;
export const DEFAULT_PERIOD_LENGTH = 5;
export const LUTEAL_DAYS = 14;

export type PeriodSource = 'manual' | 'apple_health';

export interface Period {
  id: string;
  startDate: LocalDay;
  /** Inclusive. Missing when the person has not recorded an end. */
  endDate?: LocalDay;
  source: PeriodSource;
}

export type PhaseKey = 'menstrual' | 'follicular' | 'ovulatory' | 'luteal';

export const PHASE_LABELS: Record<PhaseKey, string> = {
  menstrual: 'Menstrual (early follicular)',
  follicular: 'Follicular',
  ovulatory: 'Estimated ovulatory period',
  luteal: 'Luteal',
};

export interface PhaseSpan {
  key: PhaseKey;
  /** 1-based cycle days, inclusive. */
  startDay: number;
  endDay: number;
}

export type Confidence = 'lower' | 'higher';

export type CycleEstimate =
  | { status: 'empty' }
  | { status: 'insufficient'; periodsRecorded: number; periodsNeeded: number; lastPeriodStart: LocalDay }
  | { status: 'stale'; lastPeriodStart: LocalDay; daysSinceLastStart: number; medianCycleLength: number }
  | {
      status: 'ok';
      lastPeriodStart: LocalDay;
      cycleDay: number;
      phase: PhaseKey;
      phases: PhaseSpan[];
      medianCycleLength: number;
      /** max - min of the intervals used. */
      variation: number;
      medianPeriodLength: number;
      intervalsUsed: number;
      confidence: Confidence;
      nextPeriod: { earliest: LocalDay; latest: LocalDay; likely: LocalDay; inDaysMin: number; inDaysMax: number };
      ovulatoryWindow: { start: LocalDay; end: LocalDay };
      averagePeriodLength: number;
    };

export function median(values: number[]): number {
  if (values.length === 0) throw new Error('median of empty list');
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid]! : Math.round((s[mid - 1]! + s[mid]!) / 2);
}

export function sortPeriods(periods: Period[]): Period[] {
  return [...periods].sort((a, b) => compareDays(a.startDate, b.startDate));
}

/** Length in days of a recorded period (inclusive), or undefined if no end was recorded. */
export function periodLength(p: Period): number | undefined {
  return p.endDate ? diffDays(p.startDate, p.endDate) + 1 : undefined;
}

/** Complete intervals between consecutive starts, newest last, filtered for plausibility. */
export function cycleIntervals(periods: Period[]): number[] {
  const sorted = sortPeriods(periods);
  const out: number[] = [];
  for (let i = 1; i < sorted.length; i++) {
    const len = diffDays(sorted[i - 1]!.startDate, sorted[i]!.startDate);
    if (len >= PLAUSIBLE_INTERVAL.min && len <= PLAUSIBLE_INTERVAL.max) out.push(len);
  }
  return out;
}

/**
 * Confidence tiers (design decision DD-08, thresholds proposed here [R]):
 * higher = at least 4 intervals used and they vary by 4 days or less; otherwise lower.
 */
export function confidenceFor(intervals: number[]): Confidence {
  const variation = Math.max(...intervals) - Math.min(...intervals);
  return intervals.length >= 4 && variation <= 4 ? 'higher' : 'lower';
}

export function buildPhases(cycleLength: number, periodLen: number): PhaseSpan[] {
  const menstrualEnd = Math.min(periodLen, cycleLength - 1);
  const ovulationDay = Math.max(menstrualEnd + 2, cycleLength - LUTEAL_DAYS);
  const ovStart = Math.max(menstrualEnd + 1, ovulationDay - 2);
  const ovEnd = Math.min(cycleLength - 1, ovulationDay + 2);
  const phases: PhaseSpan[] = [{ key: 'menstrual', startDay: 1, endDay: menstrualEnd }];
  if (ovStart > menstrualEnd + 1) phases.push({ key: 'follicular', startDay: menstrualEnd + 1, endDay: ovStart - 1 });
  phases.push({ key: 'ovulatory', startDay: ovStart, endDay: ovEnd });
  if (ovEnd < cycleLength) phases.push({ key: 'luteal', startDay: ovEnd + 1, endDay: cycleLength });
  return phases;
}

export function phaseOnDay(phases: PhaseSpan[], cycleDay: number): PhaseKey {
  const found = phases.find((p) => cycleDay >= p.startDay && cycleDay <= p.endDay);
  return found ? found.key : 'luteal';
}

export function estimateCycle(periods: Period[], todayDay: LocalDay): CycleEstimate {
  const past = sortPeriods(periods).filter((p) => compareDays(p.startDate, todayDay) <= 0);
  if (past.length === 0) return { status: 'empty' };
  const last = past[past.length - 1]!;
  const intervals = cycleIntervals(past).slice(-MAX_INTERVALS);
  if (intervals.length < MIN_INTERVALS) {
    return {
      status: 'insufficient',
      periodsRecorded: past.length,
      periodsNeeded: MIN_INTERVALS - intervals.length,
      lastPeriodStart: last.startDate,
    };
  }
  const cycleLen = median(intervals);
  const sinceStart = diffDays(last.startDate, todayDay);
  if (sinceStart > Math.floor(cycleLen * 1.5)) {
    return { status: 'stale', lastPeriodStart: last.startDate, daysSinceLastStart: sinceStart, medianCycleLength: cycleLen };
  }
  const lengths = past.slice(-MAX_INTERVALS).map(periodLength).filter((n): n is number => n !== undefined && n > 0 && n <= 14);
  const periodLen = lengths.length ? median(lengths) : DEFAULT_PERIOD_LENGTH;
  const avgPeriod = lengths.length ? Math.round(lengths.reduce((a, b) => a + b, 0) / lengths.length) : DEFAULT_PERIOD_LENGTH;
  const variation = Math.max(...intervals) - Math.min(...intervals);
  const halfRange = Math.min(5, Math.max(2, Math.ceil(variation / 2)));
  const likely = addDays(last.startDate, cycleLen);
  let earliest = addDays(likely, -halfRange);
  if (compareDays(earliest, todayDay) <= 0) earliest = addDays(todayDay, 1);
  let latest = addDays(likely, halfRange);
  if (compareDays(latest, earliest) < 0) latest = earliest;
  const phases = buildPhases(cycleLen, periodLen);
  const cycleDay = sinceStart + 1;
  const ov = phases.find((p) => p.key === 'ovulatory')!;
  return {
    status: 'ok',
    lastPeriodStart: last.startDate,
    cycleDay,
    phase: cycleDay > cycleLen ? 'luteal' : phaseOnDay(phases, cycleDay),
    phases,
    medianCycleLength: cycleLen,
    variation,
    medianPeriodLength: periodLen,
    intervalsUsed: intervals.length,
    confidence: confidenceFor(intervals),
    nextPeriod: {
      earliest,
      latest,
      likely,
      inDaysMin: diffDays(todayDay, earliest),
      inDaysMax: diffDays(todayDay, latest),
    },
    ovulatoryWindow: { start: addDays(last.startDate, ov.startDay - 1), end: addDays(last.startDate, ov.endDay - 1) },
    averagePeriodLength: avgPeriod,
  };
}

export type DayMark = 'recorded_period' | 'estimated_period' | 'estimated_ovulatory' | 'none';

/** What the cycle calendar shows for a day (spec CY-03). Recorded always wins over estimated. */
export function markForDay(day: LocalDay, periods: Period[], estimate: CycleEstimate): DayMark {
  for (const p of periods) {
    const end = p.endDate ?? addDays(p.startDate, (estimate.status === 'ok' ? estimate.medianPeriodLength : DEFAULT_PERIOD_LENGTH) - 1);
    if (compareDays(day, p.startDate) >= 0 && compareDays(day, end) <= 0) {
      return p.endDate || compareDays(day, p.startDate) === 0 ? 'recorded_period' : 'estimated_period';
    }
  }
  if (estimate.status !== 'ok') return 'none';
  const { nextPeriod, ovulatoryWindow, medianPeriodLength } = estimate;
  const estEnd = addDays(nextPeriod.likely, medianPeriodLength - 1);
  if (compareDays(day, nextPeriod.likely) >= 0 && compareDays(day, estEnd) <= 0) return 'estimated_period';
  if (compareDays(day, ovulatoryWindow.start) >= 0 && compareDays(day, ovulatoryWindow.end) <= 0) {
    return 'estimated_ovulatory';
  }
  return 'none';
}

/** Manual records win over imported ones when they overlap (tech spec 2.4). */
export function mergePeriods(manual: Period[], imported: Period[]): Period[] {
  const overlaps = (a: Period, b: Period) => {
    const aEnd = a.endDate ?? a.startDate;
    const bEnd = b.endDate ?? b.startDate;
    return compareDays(a.startDate, bEnd) <= 0 && compareDays(b.startDate, aEnd) <= 0;
  };
  const kept = imported.filter((imp) => !manual.some((m) => overlaps(m, imp)));
  return sortPeriods([...manual, ...kept]);
}

export interface CycleStats {
  cycles: { start: LocalDay; length?: number; periodLength?: number; source: PeriodSource }[];
}

/** History list, newest first: each recorded period with the cycle length that followed it. */
export function cycleHistory(periods: Period[]): CycleStats['cycles'] {
  const sorted = sortPeriods(periods);
  return sorted
    .map((p, i) => {
      const next = sorted[i + 1];
      return {
        start: p.startDate,
        length: next ? diffDays(p.startDate, next.startDate) : undefined,
        periodLength: periodLength(p),
        source: p.source,
      };
    })
    .reverse();
}
