import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { AppText, Button, EmptyState, ErrorState, IconButton, ListRow, LoadingState, Screen, Section, Segmented } from '@/components/primitives';
import { MonthGrid } from '@/components/MonthGrid';
import { expandOccurrences, KIND_LABELS, viewerDay, type Occurrence } from '@/features/calendar/recurrence';
import { addDays, daysInMonth, formatDayLabel, formatYmd, parseDay, today, type LocalDay } from '@/lib/dates';
import { useQuery } from '@/lib/useQuery';
import { backend } from '@/services';
import { useTheme } from '@/theme/ThemeProvider';

function timeLabel(o: Occurrence) {
  if (o.event.allDay || !o.startsAt) return 'All day';
  return o.startsAt.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

/** Calendar (Module 05): month grid and agenda over the person's private and shared events. */
export default function CalendarScreen() {
  const t = useTheme();
  const q = useQuery('events', () => backend().listEvents());
  const now = parseDay(today());
  const [ym, setYm] = useState({ y: now.y, m: now.m });
  const [selected, setSelected] = useState<LocalDay>(today());
  const [view, setView] = useState<'month' | 'agenda'>('month');

  const monthOcc = useMemo(() => {
    if (!q.data) return [];
    const from = formatYmd(ym.y, ym.m, 1);
    return expandOccurrences(q.data, addDays(from, -1), formatYmd(ym.y, ym.m, daysInMonth(ym.y, ym.m)));
  }, [q.data, ym]);
  const byDay = useMemo(() => {
    const m = new Map<LocalDay, Occurrence[]>();
    for (const o of monthOcc) {
      const d = viewerDay(o);
      m.set(d, [...(m.get(d) ?? []), o]);
    }
    return m;
  }, [monthOcc]);
  const agenda = useMemo(() => (q.data ? expandOccurrences(q.data, today(), addDays(today(), 60)) : []), [q.data]);

  const row = (o: Occurrence) => (
    <ListRow
      key={`${o.event.id}:${o.day}`}
      title={o.event.title}
      subtitle={`${timeLabel(o)} · ${KIND_LABELS[o.event.kind]} · ${o.event.visibility === 'shared' ? 'Shared' : 'Only you'}`}
      icon={o.event.visibility === 'shared' ? 'people-outline' : 'lock-closed-outline'}
      onPress={() => router.push({ pathname: '/calendar/event', params: { id: o.event.id } })}
    />
  );

  return (
    <Screen
      title="Calendar"
      headerRight={<IconButton icon="add" label="Add event" onPress={() => router.push({ pathname: '/calendar/event', params: { date: selected } })} />}
    >
      <Segmented label="View" value={view} onChange={setView} options={[{ value: 'month', label: 'Month' }, { value: 'agenda', label: 'Upcoming' }]} />
      {q.loading && !q.data ? <LoadingState lines={5} /> : null}
      {q.error && !q.data ? <ErrorState message={q.error} onRetry={q.reload} /> : null}
      {q.data && view === 'month' ? (
        <>
          <MonthGrid
            year={ym.y}
            month={ym.m}
            selected={selected}
            onSelect={setSelected}
            onChangeMonth={(y, m) => setYm({ y, m })}
            decorate={(d) => {
              const list = byDay.get(d);
              return list?.length ? { dot: t.colors.accentInk, label: `${list.length} event${list.length > 1 ? 's' : ''}` } : undefined;
            }}
          />
          <Section title={formatDayLabel(selected, undefined, { weekday: 'long', day: 'numeric', month: 'long' })}>
            {(byDay.get(selected) ?? []).map(row)}
            {(byDay.get(selected) ?? []).length === 0 ? (
              <View style={{ gap: 8 }}>
                <AppText role="supporting" tone="secondary">Nothing planned.</AppText>
                <Button label="Add an event on this day" variant="secondary" onPress={() => router.push({ pathname: '/calendar/event', params: { date: selected } })} />
              </View>
            ) : null}
          </Section>
        </>
      ) : null}
      {q.data && view === 'agenda' ? (
        agenda.length === 0 ? (
          <EmptyState icon="calendar-outline" title="No upcoming events" body="Add anniversaries, birthdays and date nights to see them here." actionLabel="Add event" onAction={() => router.push('/calendar/event')} />
        ) : (
          <Section title="Next 60 days">
            {agenda.map((o) => (
              <View key={`${o.event.id}:${o.day}`}>
                <AppText role="caption" tone="secondary">{formatDayLabel(viewerDay(o))}</AppText>
                {row(o)}
              </View>
            ))}
          </Section>
        )
      ) : null}
    </Screen>
  );
}
