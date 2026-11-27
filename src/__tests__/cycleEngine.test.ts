import { buildPhases, cycleHistory, estimateCycle, markForDay, median, mergePeriods, type Period } from '@/features/cycle/engine';
import { validatePeriodInput } from '@/features/cycle/validation';
import { derivePeriodsFromSamples, historyMonths } from '@/features/cycle/healthSync';
import { flowFromRaw } from '@/features/cycle/healthkit';
import type { HealthSample } from '@/features/cycle/types';

const p = (id: string, startDate: string, endDate?: string, source: Period['source'] = 'manual'): Period => ({ id, startDate, endDate, source });

// Starts 28, 29, 27, 28 days apart.
const regular = [p('a', '2026-07-01', '2026-07-05'), p('b', '2026-07-29', '2026-08-02'), p('c', '2026-08-27', '2026-08-31'), p('d', '2026-09-23', '2026-09-27'), p('e', '2026-10-21', '2026-10-25')];

describe('cycle engine', () => {
  test('median handles odd and even lists', () => {
    expect(median([28, 30, 27])).toBe(28);
    expect(median([27, 28, 29, 30])).toBe(29);
  });

  test('no records gives an empty state', () => {
    expect(estimateCycle([], '2026-11-01')).toEqual({ status: 'empty' });
  });

  test('fewer than three complete intervals hides the forecast and says how many are needed', () => {
    const est = estimateCycle(regular.slice(0, 2), '2026-08-10');
    expect(est).toMatchObject({ status: 'insufficient', periodsRecorded: 2, periodsNeeded: 2 });
  });

  test('uses the median of the latest intervals and labels confidence', () => {
    const est = estimateCycle(regular, '2026-10-28');
    if (est.status !== 'ok') throw new Error('expected ok');
    expect(est.medianCycleLength).toBe(28);
    expect(est.intervalsUsed).toBe(4);
    expect(est.variation).toBe(2);
    expect(est.confidence).toBe('higher');
    expect(est.cycleDay).toBe(8);
    expect(est.phase).toBe('follicular');
    expect(est.nextPeriod.likely).toBe('2026-11-18');
    expect(est.nextPeriod.earliest).toBe('2026-11-16');
    expect(est.nextPeriod.latest).toBe('2026-11-20');
    expect(est.medianPeriodLength).toBe(5);
  });

  test('irregular intervals give lower confidence and a wider range', () => {
    const irregular = [p('a', '2026-03-01'), p('b', '2026-03-25'), p('c', '2026-04-29'), p('d', '2026-05-27')];
    const est = estimateCycle(irregular, '2026-06-01');
    if (est.status !== 'ok') throw new Error('expected ok');
    expect(est.confidence).toBe('lower');
    expect(est.nextPeriod.inDaysMax - est.nextPeriod.inDaysMin).toBeGreaterThanOrEqual(8);
  });

  test('implausible gaps (a missed log) are not counted as cycles', () => {
    const withGap = [p('a', '2026-01-01'), p('b', '2026-01-29'), p('c', '2026-04-20'), p('d', '2026-05-18'), p('e', '2026-06-15')];
    const est = estimateCycle(withGap, '2026-06-20');
    expect(est.status).toBe('ok');
    if (est.status === 'ok') expect(est.intervalsUsed).toBe(3);
  });

  test('an old estimate becomes stale after 1.5 x the median cycle without a record', () => {
    const est = estimateCycle(regular, '2026-12-05');
    expect(est.status).toBe('stale');
  });

  test('future-dated periods are ignored', () => {
    const est = estimateCycle([...regular, p('z', '2027-01-01')], '2026-10-28');
    expect(est.status).toBe('ok');
  });

  test('phases cover every cycle day without gaps', () => {
    for (const len of [21, 24, 28, 35, 45]) {
      const phases = buildPhases(len, 5);
      expect(phases[0]!.startDay).toBe(1);
      expect(phases[phases.length - 1]!.endDay).toBe(len);
      for (let i = 1; i < phases.length; i++) expect(phases[i]!.startDay).toBe(phases[i - 1]!.endDay + 1);
    }
  });

  test('calendar marks recorded days over estimates', () => {
    const est = estimateCycle(regular, '2026-10-28');
    expect(markForDay('2026-10-22', regular, est)).toBe('recorded_period');
    expect(markForDay('2026-11-18', regular, est)).toBe('estimated_period');
    expect(markForDay('2026-11-04', regular, est)).toBe('estimated_ovulatory');
    expect(markForDay('2026-10-28', regular, est)).toBe('none');
  });

  test('manual records win over overlapping imported ones', () => {
    const merged = mergePeriods([p('m', '2026-07-02', '2026-07-06')], [p('hk', '2026-07-01', '2026-07-05', 'apple_health'), p('hk2', '2026-07-29', '2026-08-02', 'apple_health')]);
    expect(merged.map((x) => x.id)).toEqual(['m', 'hk2']);
  });

  test('history lists newest first with the following cycle length', () => {
    const h = cycleHistory(regular);
    expect(h[0]).toMatchObject({ start: '2026-10-21', length: undefined, periodLength: 5 });
    expect(h[1]).toMatchObject({ start: '2026-09-23', length: 28 });
  });
});

describe('log period validation (CY-04 copy)', () => {
  const today = '2026-10-28';
  test('requires a start date', () => {
    expect(validatePeriodInput({}, regular, today)).toMatchObject({ ok: false, field: 'startDate' });
  });
  test('rejects a future start date', () => {
    expect(validatePeriodInput({ startDate: '2026-10-29' }, [], today)).toMatchObject({ message: 'Choose today or an earlier date.' });
  });
  test('rejects an end before the start', () => {
    expect(validatePeriodInput({ startDate: '2026-10-10', endDate: '2026-10-09' }, [], today)).toMatchObject({
      message: "The end date can't be before the start date.",
    });
  });
  test('rejects a duplicate start and an overlap', () => {
    expect(validatePeriodInput({ startDate: '2026-10-21' }, regular, today)).toMatchObject({ message: 'A period starting on this day is already recorded.' });
    expect(validatePeriodInput({ startDate: '2026-10-19', endDate: '2026-10-22' }, regular, today)).toMatchObject({
      message: 'This overlaps a period you already recorded. Edit that one instead.',
    });
  });
  test('editing a record does not collide with itself', () => {
    expect(validatePeriodInput({ startDate: '2026-10-21', endDate: '2026-10-26' }, regular, today, 'e')).toEqual({ ok: true });
  });
});

describe('Apple Health sample derivation', () => {
  const s = (uuid: string, startAt: string, flow: HealthSample['flow'] = 'medium', cycleStart = false): HealthSample => ({
    uuid, startAt, endAt: startAt, flow, cycleStart, timeZone: 'Europe/London', importedAt: '2026-11-01T00:00:00Z',
  });
  test('groups consecutive bleeding days and skips "none" samples', () => {
    const periods = derivePeriodsFromSamples([
      s('1', '2026-09-01T08:00:00Z'), s('2', '2026-09-02T08:00:00Z'), s('3', '2026-09-04T08:00:00Z'),
      s('4', '2026-09-10T08:00:00Z', 'none'), s('5', '2026-09-29T08:00:00Z'),
    ]);
    expect(periods.map((x) => [x.startDate, x.endDate])).toEqual([['2026-09-01', '2026-09-04'], ['2026-09-29', '2026-09-29']]);
    expect(periods.every((x) => x.source === 'apple_health')).toBe(true);
  });
  test('a cycle-start flag opens a new period', () => {
    const periods = derivePeriodsFromSamples([s('1', '2026-09-01T08:00:00Z'), s('2', '2026-09-02T08:00:00Z', 'light', true)]);
    expect(periods).toHaveLength(2);
  });
  test('uses the sample time zone for the calendar day', () => {
    const periods = derivePeriodsFromSamples([{ ...s('1', '2026-09-01T23:30:00Z'), timeZone: 'Asia/Tokyo' }]);
    expect(periods[0]!.startDate).toBe('2026-09-02');
  });
  test('history months and HealthKit flow mapping', () => {
    expect(historyMonths([p('a', '2026-05-01')], '2026-11-01')).toBe(6);
    expect([1, 2, 3, 4, 5].map(flowFromRaw)).toEqual(['unspecified', 'light', 'medium', 'heavy', 'none']);
  });
});
