import * as LocalAuthentication from 'expo-local-authentication';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert } from 'react-native';
import { AppText, ListRow, Notice, Screen, Section, Segmented, ToggleRow } from '@/components/primitives';
import { useCycle } from '@/features/cycle/store';
import { useJournal } from '@/features/growth/journal';
import { cancelPlanned } from '@/features/notifications/service';
import { config } from '@/lib/config';
import { toAppError, userMessage } from '@/lib/errors';
import { backend } from '@/services';
import { usePreferences, type Appearance } from '@/stores/preferences';
import { useSession } from '@/stores/session';

export default function Settings() {
  const session = useSession((s) => s.session);
  const appearance = usePreferences((s) => s.appearance);
  const setAppearance = usePreferences((s) => s.setAppearance);
  const lock = usePreferences((s) => s.appLockEnabled);
  const setLock = usePreferences((s) => s.setAppLockEnabled);
  const cycleEnabled = useCycle((s) => s.settings.enabled);
  const [error, setError] = useState<string>();

  const toggleLock = async (v: boolean) => {
    if (!v) return setLock(false);
    const enrolled = await LocalAuthentication.isEnrolledAsync().catch(() => false);
    if (!enrolled) return setError('Set up Face ID, Touch ID or a device passcode first.');
    const r = await LocalAuthentication.authenticateAsync({ promptMessage: 'Turn on app lock' });
    if (r.success) setLock(true);
  };

  const run = (fn: () => Promise<void>) => async () => {
    try {
      await fn();
    } catch (e) {
      setError(userMessage(toAppError(e)));
    }
  };

  const signOut = run(async () => {
    await cancelPlanned().catch(() => undefined);
    useCycle.getState().close();
    await backend().signOut();
  });

  const deleteAccount = () =>
    Alert.alert(
      'Delete your account?',
      'Your account is scheduled for deletion in 14 days and you are signed out. Sign in before then to cancel. If you are connected, your partner is disconnected now. Cycle data on this phone is deleted separately in Cycle settings.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete account',
          style: 'destructive',
          onPress: run(async () => {
            await backend().requestAccountDeletion();
            useJournal.getState().clearAll();
            await signOut();
          }),
        },
      ],
    );

  return (
    <Screen>
      {error ? <Notice tone="caution" title={error} /> : null}
      <Section title="Account">
        <ListRow title={session?.email ?? ''} subtitle={config.isPreviewMode ? 'Preview account on this device only' : 'Signed in'} icon="person-circle-outline" />
        <ListRow title="Edit my profile" icon="create-outline" onPress={() => router.push('/settings/profile')} />
      </Section>
      <Section title="Notifications">
        <ListRow title="Notifications" subtitle="Daily prompts, reminders and quiet hours" icon="notifications-outline" onPress={() => router.push('/settings/notifications')} />
      </Section>
      <Section title="Appearance">
        <Segmented<Appearance>
          label="Appearance"
          value={appearance}
          onChange={setAppearance}
          options={[
            { value: 'system', label: 'System' },
            { value: 'light', label: 'Light' },
            { value: 'dark', label: 'Dark' },
          ]}
        />
      </Section>
      <Section title="Privacy" footer="Hides PERFECT behind Face ID, Touch ID or your passcode after a minute in the background. The app content is always hidden in the app switcher.">
        <ToggleRow title="App lock" value={lock} onChange={(v) => void toggleLock(v)} />
        <ListRow title="Privacy centre" subtitle="What is stored where, and who can see it" icon="shield-checkmark-outline" onPress={() => router.push('/settings/privacy')} />
        {cycleEnabled ? <ListRow title="Cycle data" subtitle="On this device only" icon="water-outline" onPress={() => router.push('/couple/cycle/settings')} /> : null}
      </Section>
      <Section title="Session">
        <ListRow title="Sign out" icon="log-out-outline" onPress={() => void signOut()} />
        {!config.isPreviewMode ? <ListRow title="Sign out on all devices" icon="phone-portrait-outline" onPress={run(() => backend().signOutEverywhere())} /> : null}
        <ListRow title="Delete account" icon="trash-outline" destructive onPress={deleteAccount} />
      </Section>
      <AppText role="caption" tone="secondary" style={{ textAlign: 'center' }}>
        PERFECT · {config.env}{config.isPreviewMode ? ' · preview mode' : ''}
      </AppText>
    </Screen>
  );
}
