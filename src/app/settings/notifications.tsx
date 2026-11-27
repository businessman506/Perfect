import { Stack } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking } from 'react-native';
import { AppText, Button, ChipGroup, ErrorState, LoadingState, Notice, Screen, Section, ToggleRow } from '@/components/primitives';
import { TimeField } from '@/components/DateField';
import { refreshNotificationPlan } from '@/features/home/useBootstrap';
import { getPermission, requestPermission, type PermissionState } from '@/features/notifications/service';
import { toAppError, userMessage } from '@/lib/errors';
import { useQuery } from '@/lib/useQuery';
import { backend, DEFAULT_NOTIFICATION_PREFS, type Frequency, type NotificationPrefs } from '@/services';

const FREQUENCIES: { value: Frequency; label: string }[] = [
  { value: 'daily', label: 'Every day' },
  { value: 'weekdays', label: 'Weekdays' },
  { value: 'three_per_week', label: '3 times a week' },
  { value: 'weekly', label: 'Once a week' },
];

/** Module 07: connection prompts, reminders, quiet hours, previews and permission state. */
export default function NotificationSettings() {
  const q = useQuery('notification-prefs', () => backend().getNotificationPrefs());
  if (q.loading) return <Screen><LoadingState /></Screen>;
  if (q.error) return <Screen><ErrorState message={q.error} onRetry={q.reload} /></Screen>;
  return <NotificationForm initial={q.data ?? DEFAULT_NOTIFICATION_PREFS} />;
}

function NotificationForm({ initial }: { initial: NotificationPrefs }) {
  const [prefs, setPrefs] = useState<NotificationPrefs>(initial);
  const [permission, setPermission] = useState<PermissionState>('undetermined');
  const [error, setError] = useState<string>();
  const [scheduled, setScheduled] = useState<number>();
  useEffect(() => {
    void getPermission().then(setPermission).catch(() => setPermission('unsupported'));
  }, []);

  const update = async (patch: Partial<NotificationPrefs>) => {
    const next = { ...prefs, ...patch };
    setPrefs(next);
    setError(undefined);
    const turningOn = Object.entries(patch).some(([k, v]) => v === true && k !== 'showPreviews');
    if (turningOn && permission === 'undetermined') setPermission(await requestPermission());
    try {
      await backend().saveNotificationPrefs(next);
      setScheduled(await refreshNotificationPlan());
    } catch (e) {
      setError(userMessage(toAppError(e)));
    }
  };

  const quiet = !!prefs.quietStart && !!prefs.quietEnd;
  return (
    <Screen>
      <Stack.Screen options={{ title: 'Notifications' }} />
      {permission === 'denied' ? (
        <Notice tone="caution" title="Notifications are off for PERFECT" body="Turn them on in your phone's settings to get prompts and reminders." actionLabel="Open settings" onAction={() => void Linking.openSettings()} />
      ) : null}
      {permission === 'unsupported' ? <Notice title="Notifications aren't available here" body="They work in the iOS and Android apps." /> : null}
      {error ? <Notice tone="caution" title={error} /> : null}

      <Section title="Connection prompts">
        <ToggleRow title="Morning prompt" value={prefs.morningEnabled} onChange={(v) => void update({ morningEnabled: v })} />
        {prefs.morningEnabled ? <TimeField label="Morning time" value={prefs.morningTime} onChange={(v) => void update({ morningTime: v })} /> : null}
        <ToggleRow title="Evening prompt" value={prefs.eveningEnabled} onChange={(v) => void update({ eveningEnabled: v })} />
        {prefs.eveningEnabled ? <TimeField label="Evening time" value={prefs.eveningTime} onChange={(v) => void update({ eveningTime: v })} /> : null}
        <ChipGroup label="How often" options={FREQUENCIES} selected={[prefs.frequency]} onToggle={(v) => void update({ frequency: v })} />
      </Section>

      <Section title="Reminders">
        <ToggleRow title="Calendar reminders" subtitle="Uses the reminder times on each event" value={prefs.calendarReminders} onChange={(v) => void update({ calendarReminders: v })} />
        <ToggleRow title="Anniversary reminder" subtitle="The day before your anniversary" value={prefs.anniversaryReminders} onChange={(v) => void update({ anniversaryReminders: v })} />
      </Section>

      <Section title="Quiet hours" footer="Prompts are skipped during quiet hours. Reminders move to the end of quiet hours when there's still time before the event.">
        <ToggleRow title="Use quiet hours" value={quiet} onChange={(v) => void update(v ? { quietStart: '22:00', quietEnd: '07:30' } : { quietStart: undefined, quietEnd: undefined })} />
        {quiet ? (
          <>
            <TimeField label="From" value={prefs.quietStart!} onChange={(v) => void update({ quietStart: v })} />
            <TimeField label="Until" value={prefs.quietEnd!} onChange={(v) => void update({ quietEnd: v })} />
          </>
        ) : null}
      </Section>

      <Section title="Lock screen" footer="Off: notifications say only that something is ready. On: shared event names can appear. Cycle and health topics never appear.">
        <ToggleRow title="Show event names in notifications" value={prefs.showPreviews} onChange={(v) => void update({ showPreviews: v })} />
      </Section>

      {permission === 'undetermined' ? <Button label="Allow notifications" variant="secondary" onPress={async () => setPermission(await requestPermission())} /> : null}
      {scheduled !== undefined && permission === 'granted' ? <AppText role="caption" tone="secondary">{scheduled} notifications scheduled for the next two weeks.</AppText> : null}
    </Screen>
  );
}
