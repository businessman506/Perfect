import { router, Stack } from 'expo-router';
import { useState } from 'react';
import { Platform, View } from 'react-native';
import { AppText, Button, Card, ErrorState, EstimateLabel, ListRow, LoadingState, Notice, Screen, Section, SourceChip, VisibilityIndicator } from '@/components/primitives';
import { PHASE_LABELS } from '@/features/cycle/engine';
import { HealthKit } from '@/features/cycle/healthkit';
import { useCycle } from '@/features/cycle/store';
import { SYNC_COPY } from '@/features/cycle/copy';
import { formatDayLabel } from '@/lib/dates';
import { useSession } from '@/stores/session';

const DISCLAIMER = 'Estimates are based on what you record. They are not medical advice and must not be used for contraception or to diagnose anything.';

/** CY-01 setup and CY-02 overview. Everything on this screen is read from the on-device vault. */
export default function CycleHome() {
  const status = useCycle((s) => s.status);
  const error = useCycle((s) => s.error);
  const settings = useCycle((s) => s.settings);
  const userId = useSession((s) => s.session?.userId);
  const open = useCycle((s) => s.open);

  return (
    <Screen>
      <Stack.Screen options={{ title: 'Cycle' }} />
      <VisibilityIndicator kind="device_only" />
      {status === 'loading' || status === 'idle' ? <LoadingState /> : null}
      {status === 'error' ? <ErrorState message={error ?? 'Something went wrong.'} onRetry={userId ? () => open(userId) : undefined} /> : null}
      {status === 'ready' ? (settings.enabled ? <Overview /> : <Setup />) : null}
    </Screen>
  );
}

function Setup() {
  const updateSettings = useCycle((s) => s.updateSettings);
  const connectHealth = useCycle((s) => s.connectHealth);
  const [busy, setBusy] = useState(false);
  const healthAvailable = Platform.OS === 'ios' && HealthKit.isSupported();

  const start = async (withHealth: boolean) => {
    setBusy(true);
    try {
      await updateSettings({ enabled: true, mode: 'manual' });
      if (withHealth) await connectHealth();
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ gap: 16 }}>
      <AppText role="sectionTitle">Track your cycle privately</AppText>
      <AppText role="body">
        Log periods to see an estimate of your cycle phase and when your next period may start. This is optional and you can delete everything at any time.
      </AppText>
      <Notice
        tone="good"
        title="Stays on this phone"
        body="Records are encrypted on this device. They are never sent to PERFECT's servers, shared with your partner, used for analytics or given to the Coach."
      />
      <Button label="Start with manual logging" onPress={() => start(false)} loading={busy} />
      {healthAvailable ? (
        <Button label="Also read from Apple Health" variant="secondary" onPress={() => start(true)} disabled={busy} accessibilityHint="Asks for read-only access to menstrual flow records" />
      ) : Platform.OS === 'ios' ? (
        <AppText role="caption" tone="secondary">Apple Health isn’t available in this build. Manual logging works fully.</AppText>
      ) : null}
      <AppText role="caption" tone="secondary">{DISCLAIMER}</AppText>
    </View>
  );
}

function Overview() {
  const estimate = useCycle((s) => s.estimate);
  const settings = useCycle((s) => s.settings);
  const sync = settings.healthConnection.state;

  return (
    <View style={{ gap: 16 }}>
      <Card>
        {estimate.status === 'ok' ? (
          <>
            <EstimateLabel />
            <AppText role="sectionTitle">Day {estimate.cycleDay}</AppText>
            <AppText role="body">{PHASE_LABELS[estimate.phase]}</AppText>
            <AppText role="supporting" tone="secondary">
              {estimate.nextPeriod.inDaysMax < 0
                ? 'Your period is later than estimated. That can be normal; log it when it starts.'
                : `Next period estimated ${formatDayLabel(estimate.nextPeriod.earliest)}–${formatDayLabel(estimate.nextPeriod.latest)}.`}
            </AppText>
            <AppText role="caption" tone="secondary">
              Based on {estimate.intervalsUsed} cycles · usual length about {estimate.medianCycleLength} days · confidence {estimate.confidence === 'higher' ? 'higher' : 'lower'}
            </AppText>
          </>
        ) : estimate.status === 'insufficient' ? (
          <>
            <AppText role="rowTitle">Keep logging to see estimates</AppText>
            <AppText role="supporting" tone="secondary">
              {estimate.periodsRecorded} of {estimate.periodsNeeded} periods recorded. Last started {formatDayLabel(estimate.lastPeriodStart)}.
            </AppText>
          </>
        ) : estimate.status === 'stale' ? (
          <>
            <AppText role="rowTitle">It’s been a while</AppText>
            <AppText role="supporting" tone="secondary">
              Your last recorded period started {estimate.daysSinceLastStart} days ago, so there’s no current estimate. Log your latest period to see one.
            </AppText>
          </>
        ) : (
          <>
            <AppText role="rowTitle">No periods yet</AppText>
            <AppText role="supporting" tone="secondary">Log your most recent period to get started.</AppText>
          </>
        )}
        <Button label="Log a period" icon="add" onPress={() => router.push('/couple/cycle/log')} />
      </Card>

      {settings.mode === 'apple_health' ? (
        <View style={{ gap: 4 }}>
          <SourceChip text="Apple Health" />
          <AppText role="caption" tone="secondary">{SYNC_COPY[sync]}</AppText>
        </View>
      ) : null}

      <Section>
        <ListRow title="Calendar" icon="calendar-outline" onPress={() => router.push('/couple/cycle/calendar')} />
        <ListRow title="History" icon="time-outline" onPress={() => router.push('/couple/cycle/history')} />
        <ListRow title="Cycle settings and privacy" icon="lock-closed-outline" onPress={() => router.push('/couple/cycle/settings')} />
      </Section>
      <AppText role="caption" tone="secondary">{DISCLAIMER}</AppText>
    </View>
  );
}
