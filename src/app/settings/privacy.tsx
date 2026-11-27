import { Stack } from 'expo-router';
import { AppText, Card, Screen, VisibilityIndicator } from '@/components/primitives';

const ROWS: { title: string; where: 'only_you' | 'device_only' | 'shared'; body: string }[] = [
  { title: 'Cycle records', where: 'device_only', body: 'Encrypted on this phone and excluded from backups. Never sent to our servers, your partner, analytics or the AI Coach.' },
  { title: 'Growth reflections', where: 'device_only', body: 'Your written answers stay on this phone. Only the fact that you finished an exercise is saved to your account.' },
  { title: 'Coach messages', where: 'only_you', body: 'Sent to our AI service to generate ideas, then discarded. We keep usage counts for limits, never the text.' },
  { title: 'My preferences', where: 'only_you', body: 'Private by default. Shared with your partner only if you turn sharing on.' },
  { title: 'Private events', where: 'only_you', body: 'Only you can see them, even when you are connected.' },
  { title: 'Shared events, goals and activities', where: 'shared', body: 'Visible to both of you while connected. Disconnecting removes access straight away.' },
];

export default function PrivacyCentre() {
  return (
    <>
      <Stack.Screen options={{ title: 'Privacy centre' }} />
      <Screen>
        <AppText role="body">Here’s where each kind of data lives and who can see it.</AppText>
        {ROWS.map((r) => (
          <Card key={r.title}>
            <AppText role="rowTitle">{r.title}</AppText>
            <VisibilityIndicator kind={r.where} />
            <AppText role="supporting" tone="secondary">{r.body}</AppText>
          </Card>
        ))}
      </Screen>
    </>
  );
}
