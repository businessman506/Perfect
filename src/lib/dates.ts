/**
 * Date helpers. A "LocalDay" is a YYYY-MM-DD string meaning a calendar day in the person's own
 * time zone (tech spec 2.1, 3.1). Day arithmetic is done in UTC on the day number, so daylight-saving
 * changes can never shift a day.
 */
export type LocalDay = string;

const DAY_MS = 86_400_000;
const DAY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isLocalDay(value: string): value is LocalDay {
  const m = DAY_RE.exec(value);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
}

export function parseDay(day: LocalDay): { y: number; m: number; d: number } {
  const match = DAY_RE.exec(day);
  if (!match || !isLocalDay(day)) throw new Error(`Invalid day: ${day}`);
  return { y: Number(match[1]), m: Number(match[2]), d: Number(match[3]) };
}

export function dayNumber(day: LocalDay): number {
  const { y, m, d } = parseDay(day);
  return Math.round(Date.UTC(y, m - 1, d) / DAY_MS);
}

export function fromDayNumber(n: number): LocalDay {
  const dt = new Date(n * DAY_MS);
  return formatYmd(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

export function formatYmd(y: number, m: number, d: number): LocalDay {
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

export function addDays(day: LocalDay, n: number): LocalDay {
  return fromDayNumber(dayNumber(day) + n);
}

/** Whole days from a to b (b - a). */
export function diffDays(a: LocalDay, b: LocalDay): number {
  return dayNumber(b) - dayNumber(a);
}

export function compareDays(a: LocalDay, b: LocalDay): number {
  return dayNumber(a) - dayNumber(b);
}

/** The calendar day of an instant in a given IANA time zone (defaults to the device zone). */
export function toLocalDay(instant: Date, timeZone?: string): LocalDay {
  const parts = zonedParts(instant, timeZone);
  return formatYmd(parts.year, parts.month, parts.day);
}

export function today(now: Date = new Date(), timeZone?: string): LocalDay {
  return toLocalDay(now, timeZone);
}

export interface ZonedParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  weekday: number; // 0 = Sunday
}

const formatterCache = new Map<string, Intl.DateTimeFormat>();
function formatterFor(timeZone: string | undefined): Intl.DateTimeFormat {
  const key = timeZone ?? '__device__';
  let f = formatterCache.get(key);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      weekday: 'short',
    });
    formatterCache.set(key, f);
  }
  return f;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function zonedParts(instant: Date, timeZone?: string): ZonedParts {
  const parts = formatterFor(timeZone).formatToParts(instant);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '0';
  return {
    year: Number(get('year')),
    month: Number(get('month')),
    day: Number(get('day')),
    hour: Number(get('hour')) % 24,
    minute: Number(get('minute')),
    second: Number(get('second')),
    weekday: WEEKDAYS.indexOf(get('weekday')),
  };
}

/**
 * Converts a wall-clock time in a time zone to a UTC instant. For a wall time skipped by a
 * daylight-saving jump the result moves forward by the gap, which matches platform calendars.
 */
export function zonedTimeToUtc(day: LocalDay, hour: number, minute: number, timeZone: string): Date {
  const { y, m, d } = parseDay(day);
  const guess = Date.UTC(y, m - 1, d, hour, minute);
  let result = guess - offsetMs(new Date(guess), timeZone);
  // Second pass resolves instants near a transition.
  const second = guess - offsetMs(new Date(result), timeZone);
  if (second !== result) result = second;
  return new Date(result);
}

/** Offset of a zone from UTC at an instant, in ms (positive east of Greenwich). */
export function offsetMs(instant: Date, timeZone: string): number {
  const p = zonedParts(instant, timeZone);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return asUtc - Math.floor(instant.getTime() / 1000) * 1000;
}

export function deviceTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone ?? 'UTC';
}

export function daysInMonth(y: number, m: number): number {
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

export function weekdayOf(day: LocalDay): number {
  const { y, m, d } = parseDay(day);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function formatDayLabel(day: LocalDay, locale?: string, opts?: Intl.DateTimeFormatOptions): string {
  const { y, m, d } = parseDay(day);
  return new Intl.DateTimeFormat(locale, { timeZone: 'UTC', month: 'short', day: 'numeric', ...opts }).format(
    new Date(Date.UTC(y, m - 1, d)),
  );
}

/** "Saturday 21 March" style text for screen readers (spec 11). */
export function spokenDay(day: LocalDay, locale?: string): string {
  return formatDayLabel(day, locale, { weekday: 'long', day: 'numeric', month: 'long' });
}

export function monthTitle(y: number, m: number, locale?: string): string {
  return new Intl.DateTimeFormat(locale, { timeZone: 'UTC', month: 'long', year: 'numeric' }).format(
    new Date(Date.UTC(y, m - 1, 1)),
  );
}

/** Whole months and years between two days, for "together for 2 years, 3 months". */
export function durationBetween(from: LocalDay, to: LocalDay): { years: number; months: number; days: number } {
  const a = parseDay(from);
  const b = parseDay(to);
  let months = (b.y - a.y) * 12 + (b.m - a.m);
  let days = b.d - a.d;
  if (days < 0) {
    months -= 1;
    const prevMonth = b.m - 1 === 0 ? 12 : b.m - 1;
    const prevYear = b.m - 1 === 0 ? b.y - 1 : b.y;
    days += daysInMonth(prevYear, prevMonth);
  }
  if (months < 0) return { years: 0, months: 0, days: 0 };
  return { years: Math.floor(months / 12), months: months % 12, days };
}

export function describeDuration(from: LocalDay, to: LocalDay): string {
  const { years, months, days } = durationBetween(from, to);
  const parts: string[] = [];
  if (years) parts.push(`${years} ${years === 1 ? 'year' : 'years'}`);
  if (months) parts.push(`${months} ${months === 1 ? 'month' : 'months'}`);
  if (!years && !months) parts.push(`${days} ${days === 1 ? 'day' : 'days'}`);
  return parts.join(', ');
}
