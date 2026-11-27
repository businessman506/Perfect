import { Stack } from 'expo-router';
import { Linking } from 'react-native';
import { AppText, Card, Notice, Screen } from '@/components/primitives';

/**
 * Safety resources. Placeholder list pending the safety reviewer's region-specific sign-off
 * (OPEN_QUESTIONS.md); the international directory is a safe default.
 */
const RESOURCES = [
  { name: 'Emergency services', detail: 'If you or someone else is in immediate danger, call your local emergency number.' },
  { name: 'Find a helpline', detail: 'Free, confidential helplines worldwide for crisis, abuse and emotional support.', url: 'https://findahelpline.com' },
];

export default function Resources() {
  return (
    <Screen>
      <Stack.Screen options={{ title: 'Support' }} />
      <Notice tone="caution" title="PERFECT is not a crisis service" body="The exercises here are for everyday relationship skills. If a relationship feels controlling, frightening or unsafe, please reach out for help." />
      {RESOURCES.map((r) => (
        <Card key={r.name} onPress={r.url ? () => void Linking.openURL(r.url) : undefined} accessibilityLabel={`${r.name}. ${r.detail}`}>
          <AppText role="rowTitle">{r.name}</AppText>
          <AppText role="supporting" tone="secondary">{r.detail}</AppText>
        </Card>
      ))}
    </Screen>
  );
}
