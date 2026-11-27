import { router, Stack } from 'expo-router';
import { EmptyState, ListRow, Screen, Section, VisibilityIndicator } from '@/components/primitives';
import { cycleHistory, periodLength } from '@/features/cycle/engine';
import { useCycle } from '@/features/cycle/store';
import { formatDayLabel } from '@/lib/dates';

/** Cycle history, newest first. Manual records open for editing; Apple Health records are read-only. */
export default function CycleHistory() {
  const periods = useCycle((s) => s.periods);
  const history = cycleHistory(periods);
  return (
    <Screen>
      <Stack.Screen options={{ title: 'History' }} />
      <VisibilityIndicator kind="device_only" />
      {history.length === 0 ? (
        <EmptyState icon="time-outline" title="No periods recorded" actionLabel="Log a period" onAction={() => router.push('/couple/cycle/log')} />
      ) : (
        <Section>
          {history.map((c) => {
            const p = periods.find((x) => x.startDate === c.start && x.source === c.source);
            const len = p ? periodLength(p) : undefined;
            return (
              <ListRow
                key={`${c.start}:${c.source}`}
                title={formatDayLabel(c.start, undefined, { day: 'numeric', month: 'long', year: 'numeric' })}
                subtitle={[len ? `Period ${len} days` : 'End not recorded', c.length ? `cycle ${c.length} days` : 'current cycle', c.source === 'manual' ? 'logged by you' : 'Apple Health'].join(' · ')}
                onPress={c.source === 'manual' && p ? () => router.push({ pathname: '/couple/cycle/log', params: { id: p.id } }) : undefined}
              />
            );
          })}
        </Section>
      )}
    </Screen>
  );
}
