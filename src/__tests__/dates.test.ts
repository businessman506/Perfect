import { addDays, describeDuration, diffDays, isLocalDay, toLocalDay, zonedTimeToUtc } from '@/lib/dates';

describe('dates', () => {
  test('validates calendar days including leap years', () => {
    expect(isLocalDay('2028-02-29')).toBe(true);
    expect(isLocalDay('2027-02-29')).toBe(false);
    expect(isLocalDay('2026-13-01')).toBe(false);
  });
  test('day arithmetic crosses month, year and DST boundaries without drift', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-28', 2)).toBe('2026-03-30');
    expect(diffDays('2026-03-01', '2026-04-01')).toBe(31);
  });
  test('local day follows the time zone, not UTC', () => {
    const instant = new Date('2026-06-30T23:30:00Z');
    expect(toLocalDay(instant, 'Europe/Berlin')).toBe('2026-07-01');
    expect(toLocalDay(instant, 'America/Los_Angeles')).toBe('2026-06-30');
  });
  test('wall time to UTC handles daylight saving', () => {
    expect(zonedTimeToUtc('2026-01-15', 9, 0, 'Europe/London').toISOString()).toBe('2026-01-15T09:00:00.000Z');
    expect(zonedTimeToUtc('2026-07-15', 9, 0, 'Europe/London').toISOString()).toBe('2026-07-15T08:00:00.000Z');
    expect(zonedTimeToUtc('2026-03-08', 12, 0, 'America/New_York').toISOString()).toBe('2026-03-08T16:00:00.000Z');
  });
  test('relationship duration reads naturally', () => {
    expect(describeDuration('2024-02-14', '2026-11-27')).toBe('2 years, 9 months');
    expect(describeDuration('2026-11-20', '2026-11-27')).toBe('7 days');
  });
});
