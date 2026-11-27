import { router, Stack } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { AppText, Button, Card, EstimateLabel, Screen, VisibilityIndicator, styles } from '@/components/primitives';
import { MonthGrid } from '@/components/MonthGrid';
import { markForDay, phaseOnDay, PHASE_LABELS, type DayMark } from '@/features/cycle/engine';
import { useCycle } from '@/features/cycle/store';
import { diffDays, formatDayLabel, parseDay, today, type LocalDay } from '@/lib/dates';
import { useTheme } from '@/theme/ThemeProvider';

const MARK_TEXT: Record<DayMark, string> = {
  recorded_period: 'Recorded period',
  estimated_period: 'Estimated period',
  estimated_ovulatory: 'Estimated ovulatory period',
  none: '',
};

/** CY-03 interactive cycle calendar. Recorded days are filled; estimates are dashed outlines. */
export default function CycleCalendar() {
  const t = useTheme();
  const periods = useCycle((s) => s.periods);
  const estimate = useCycle((s) => s.estimate);
  const manual = useCycle((s) => s.manual);
  const now = parseDay(today());
  const [ym, setYm] = useState({ y: now.y, m: now.m });
  const [selected, setSelected] = useState<LocalDay>(today());

  const mark = markForDay(selected, periods, estimate);
  const cycleDay = estimate.status === 'ok' ? diffDays(estimate.lastPeriodStart, selected) + 1 : 0;
  const phase =
    estimate.status === 'ok' && cycleDay >= 1 && cycleDay <= estimate.medianCycleLength ? phaseOnDay(estimate.phases, cycleDay) : undefined;
  const recordOnDay = manual.find((m) => m.startDate === selected);

  return (
    <Screen>
      <Stack.Screen options={{ title: 'Cycle calendar' }} />
      <VisibilityIndicator kind="device_only" />
      <MonthGrid
        year={ym.y}
        month={ym.m}
        selected={selected}
        onSelect={setSelected}
        onChangeMonth={(y, m) => setYm({ y, m })}
        decorate={(d) => {
          const k = markForDay(d, periods, estimate);
          if (k === 'recorded_period') return { fill: t.colors.cyclePeriod + '55', label: MARK_TEXT[k] };
          if (k === 'estimated_period') return { outline: t.colors.cyclePeriod, label: MARK_TEXT[k] };
          if (k === 'estimated_ovulatory') return { outline: t.colors.cycleFertile, label: MARK_TEXT[k] };
          return undefined;
        }}
      />
      <View style={[styles.row, { gap: 16, flexWrap: 'wrap' }]}>
        <Legend color={t.colors.cyclePeriod} filled text="Recorded" />
        <Legend color={t.colors.cyclePeriod} text="Estimated period" />
        <Legend color={t.colors.cycleFertile} text="Estimated ovulatory" />
      </View>
      <Card>
        <AppText role="rowTitle">{formatDayLabel(selected, undefined, { weekday: 'long', day: 'numeric', month: 'long' })}</AppText>
        {mark !== 'none' ? <AppText role="supporting">{MARK_TEXT[mark]}</AppText> : null}
        {phase ? (
          <View style={styles.row}>
            <EstimateLabel />
            <AppText role="supporting" tone="secondary">{PHASE_LABELS[phase]}</AppText>
          </View>
        ) : null}
        {recordOnDay ? (
          <Button label="Edit this period" variant="secondary" onPress={() => router.push({ pathname: '/couple/cycle/log', params: { id: recordOnDay.id } })} />
        ) : selected <= today() ? (
          <Button label="Log a period starting this day" variant="secondary" onPress={() => router.push({ pathname: '/couple/cycle/log', params: { start: selected } })} />
        ) : null}
      </Card>
    </Screen>
  );
}

function Legend({ color, filled, text }: { color: string; filled?: boolean; text: string }) {
  return (
    <View style={styles.row}>
      <View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: filled ? color + '55' : undefined, borderWidth: filled ? 0 : 1.5, borderStyle: 'dashed', borderColor: color }} />
      <AppText role="caption" tone="secondary">{text}</AppText>
    </View>
  );
}
