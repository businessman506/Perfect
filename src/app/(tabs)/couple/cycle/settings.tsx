import { router, Stack } from 'expo-router';
import { useState } from 'react';
import { Alert, Linking, Platform } from 'react-native';
import { AppText, Button, ListRow, Notice, Screen, Section, ToggleRow, VisibilityIndicator } from '@/components/primitives';
import { SYNC_COPY } from '@/features/cycle/copy';
import { HealthKit } from '@/features/cycle/healthkit';
import { useCycle } from '@/features/cycle/store';

/** CY-06 Apple Health connection, CY-07 privacy, CY-08 delete. */
export default function CycleSettings() {
  const settings = useCycle((s) => s.settings);
  const manualCount = useCycle((s) => s.manual.length);
  const sampleCount = useCycle((s) => s.samples.length);
  const updateSettings = useCycle((s) => s.updateSettings);
  const connectHealth = useCycle((s) => s.connectHealth);
  const syncHealth = useCycle((s) => s.syncHealth);
  const disconnectHealth = useCycle((s) => s.disconnectHealth);
  const deleteAll = useCycle((s) => s.deleteAll);
  const [message, setMessage] = useState<string>();
  const [busy, setBusy] = useState(false);
  const health = settings.healthConnection;
  const healthPossible = Platform.OS === 'ios' && HealthKit.isSupported();

  const wrap = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
    } finally {
      setBusy(false);
    }
  };

  const disconnect = () =>
    Alert.alert('Disconnect Apple Health?', 'PERFECT stops reading new records. You can also remove the copies already imported to this phone. Your Health app data is never changed.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Keep imported copies', onPress: () => void wrap(async () => void (await disconnectHealth(false))) },
      {
        text: 'Remove imported copies',
        style: 'destructive',
        onPress: () => void wrap(async () => setMessage(`${await disconnectHealth(true)} imported records removed from this phone.`)),
      },
    ]);

  const wipe = () =>
    Alert.alert(
      'Delete all cycle data?',
      `This permanently removes ${manualCount + sampleCount} records and your cycle settings from this phone. Records in Apple Health are not affected. This cannot be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete everything',
          style: 'destructive',
          onPress: () =>
            void wrap(async () => {
              await deleteAll();
              router.dismissTo('/couple');
            }),
        },
      ],
    );

  return (
    <Screen>
      <Stack.Screen options={{ title: 'Cycle settings' }} />
      {message ? <Notice tone="good" title={message} /> : null}
      <Section title="Privacy" footer="Cycle records are encrypted on this phone, excluded from device backups and never sent to PERFECT's servers, your partner, analytics or the Coach.">
        <VisibilityIndicator kind="device_only" />
        <ToggleRow title="Show a summary on Home" subtitle="Visible to anyone who can see your screen" value={settings.showOnHome} onChange={(v) => void updateSettings({ showOnHome: v })} />
      </Section>

      <Section title="Apple Health" footer="Read-only access to menstrual flow. PERFECT never writes to Apple Health.">
        {healthPossible ? (
          <>
            <AppText role="supporting" tone="secondary">{SYNC_COPY[health.state]}</AppText>
            {health.lastSyncAt ? <AppText role="caption" tone="secondary">Last read {new Date(health.lastSyncAt).toLocaleString()} · {health.importedCount} records</AppText> : null}
            {settings.mode === 'apple_health' ? (
              <>
                <Button label="Read again now" variant="secondary" onPress={() => wrap(syncHealth)} loading={busy && health.state === 'importing'} />
                <Button label="Disconnect Apple Health" variant="ghost" onPress={disconnect} />
                <Button label="Manage access in Settings" variant="ghost" onPress={() => void Linking.openSettings()} />
              </>
            ) : (
              <Button label="Connect Apple Health" variant="secondary" onPress={() => wrap(connectHealth)} loading={busy} />
            )}
          </>
        ) : (
          <AppText role="supporting" tone="secondary">{SYNC_COPY.device_unsupported}</AppText>
        )}
      </Section>

      <Section title="Tracking">
        <ListRow title="Turn off cycle tracking" subtitle="Hides the cycle area. Records stay on this phone until you delete them." onPress={() => void updateSettings({ enabled: false, showOnHome: false })} />
        <ListRow title="Delete all cycle data" destructive icon="trash-outline" onPress={wipe} />
      </Section>
    </Screen>
  );
}
