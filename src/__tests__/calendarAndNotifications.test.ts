import { expandOccurrences, importantUpcoming, occursOn, validateEventDraft } from '@/features/calendar/recurrence';
import { COPY, frequencyAllows, inQuietHours, MAX_PLANNED, planNotifications } from '@/features/notifications/planner';
import { DEFAULT_NOTIFICATION_PREFS, type CalendarEvent, type NotificationPrefs } from '@/services/types';

const base: CalendarEvent = {
  id: 'e1',
  ownerId: 'u1',
  title: 'Dinner at Luca',
  kind: 'event',
  allDay: true,
  localDate: '2026-12-01',
  timeZone: 'Europe/London',
  visibility: 'shared',
  recurrence: 'none',
  reminders: [],
  version: 1,
};

describe('recurrence', () => {
  test('one-off events occur only on their day', () => {
    expect(occursOn(base, '2026-12-01', '2026-12-01')).toBe(true);
    expect(occursOn(base, '2026-12-01', '2026-12-02')).toBe(false);
  });
  test('weekly repeats every seven days and respects the end date', () => {
    const e = { ...base, recurrence: 'weekly' as const, recurrenceUntil: '2026-12-15' };
    const days = expandOccurrences([e], '2026-11-25', '2026-12-31').map((o) => o.day);
    expect(days).toEqual(['2026-12-01', '2026-12-08', '2026-12-15']);
  });
  test('monthly repeats on the same day of month', () => {
    const e = { ...base, recurrence: 'monthly' as const, localDate: '2026-01-15' };
    expect(expandOccurrences([e], '2026-01-01', '2026-03-31').map((o) => o.day)).toEqual(['2026-01-15', '2026-02-15', '2026-03-15']);
  });
  test('a 29 February anniversary falls on 28 February in common years', () => {
    const e = { ...base, kind: 'anniversary' as const, recurrence: 'yearly' as const, localDate: '2024-02-29' };
    expect(expandOccurrences([e], '2027-02-01', '2027-03-05').map((o) => o.day)).toEqual(['2027-02-28']);
    expect(expandOccurrences([e], '2028-02-01', '2028-03-05').map((o) => o.day)).toEqual(['2028-02-29']);
  });
  test('timed events keep their wall-clock time in their own zone across a DST change', () => {
    const e: CalendarEvent = { ...base, allDay: false, localDate: undefined, startsAt: '2026-03-21T19:00:00.000Z', recurrence: 'weekly' };
    const occ = expandOccurrences([e], '2026-03-21', '2026-04-04');
    // London moves to BST on 29 March 2026; 19:00 local becomes 18:00 UTC.
    expect(occ.map((o) => o.startsAt!.toISOString())).toEqual(['2026-03-21T19:00:00.000Z', '2026-03-28T19:00:00.000Z', '2026-04-04T18:00:00.000Z']);
  });
  test('Home shows shared events and important dates, not private everyday events', () => {
    const priv = { ...base, id: 'p', visibility: 'private' as const };
    const bday = { ...base, id: 'b', kind: 'birthday' as const, visibility: 'private' as const, localDate: '2026-12-03' };
    expect(importantUpcoming([priv, bday, base], '2026-11-28').map((o) => o.event.id)).toEqual(['e1', 'b']);
  });
  test('event validation', () => {
    expect(validateEventDraft({ title: ' ', allDay: true, localDate: '2026-12-01' })).toBe('Give the event a name.');
    expect(validateEventDraft({ title: 'x', allDay: false, localDate: '2026-12-01', startTime: '19:00', endTime: '18:00' })).toMatch(/end time/);
    expect(validateEventDraft({ title: 'x', allDay: true, localDate: '2026-12-01' })).toBeNull();
  });
});

describe('notification planner', () => {
  const tz = 'Europe/London';
  const now = new Date('2026-11-30T06:00:00.000Z'); // Monday
  const prefs = (p: Partial<NotificationPrefs>): NotificationPrefs => ({ ...DEFAULT_NOTIFICATION_PREFS, ...p });

  test('frequency rules', () => {
    expect(frequencyAllows('weekdays', '2026-12-05')).toBe(false); // Saturday
    expect(frequencyAllows('three_per_week', '2026-12-02')).toBe(true); // Wednesday
    expect(frequencyAllows('weekly', '2026-12-01')).toBe(false); // Tuesday
  });
  test('quiet hours can cross midnight', () => {
    expect(inQuietHours(23 * 60, '22:00', '07:30')).toBe(true);
    expect(inQuietHours(7 * 60, '22:00', '07:30')).toBe(true);
    expect(inQuietHours(12 * 60, '22:00', '07:30')).toBe(false);
  });
  test('morning prompts use generic text and skip quiet hours', () => {
    const plan = planNotifications({ prefs: prefs({ morningEnabled: true, morningTime: '07:00' }), events: [], today: '2026-11-30', now, timeZone: tz, days: 3 });
    expect(plan).toHaveLength(0); // 07:00 is inside 22:00–07:30
    const plan2 = planNotifications({ prefs: prefs({ morningEnabled: true, morningTime: '08:30' }), events: [], today: '2026-11-30', now, timeZone: tz, days: 3 });
    expect(plan2).toHaveLength(3);
    expect(plan2.every((p) => p.body === COPY.morning && p.title === COPY.title)).toBe(true);
  });
  test('event reminders hide the title unless previews are on', () => {
    const e = { ...base, reminders: [1440] };
    const hidden = planNotifications({ prefs: prefs({}), events: [e], today: '2026-11-30', now, timeZone: tz });
    expect(hidden.map((p) => p.body)).toEqual([COPY.eventGeneric]);
    const shown = planNotifications({ prefs: prefs({ showPreviews: true }), events: [e], today: '2026-11-30', now, timeZone: tz });
    expect(shown.map((p) => p.body)).toEqual(['Dinner at Luca']);
    const priv = planNotifications({ prefs: prefs({ showPreviews: true }), events: [{ ...e, visibility: 'private' }], today: '2026-11-30', now, timeZone: tz });
    expect(priv.map((p) => p.body)).toEqual([COPY.eventGeneric]);
  });
  test('reminders inside quiet hours move to the end of quiet hours', () => {
    const e: CalendarEvent = { ...base, allDay: false, localDate: undefined, startsAt: '2026-12-01T12:00:00.000Z', reminders: [300] }; // 07:00 local
    const plan = planNotifications({ prefs: prefs({}), events: [e], today: '2026-11-30', now, timeZone: tz });
    expect(plan[0]!.at.toISOString()).toBe('2026-12-01T07:30:00.000Z');
  });
  test('the plan is capped below the iOS pending limit', () => {
    const plan = planNotifications({ prefs: prefs({ morningEnabled: true, eveningEnabled: true, quietStart: undefined, quietEnd: undefined }), events: [], today: '2026-11-30', now, timeZone: tz, days: 60 });
    expect(plan.length).toBe(MAX_PLANNED);
  });
  test('no notification text mentions cycle or health topics', () => {
    expect(Object.values(COPY).join(' ')).not.toMatch(/cycle|period|ovulat|fertil|health|pregnan/i);
  });
});
