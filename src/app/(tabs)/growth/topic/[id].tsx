import { router, Stack, useLocalSearchParams } from 'expo-router';
import { AppText, Card, EmptyState, ListRow, Screen, Section } from '@/components/primitives';
import { findTopic } from '@/features/growth/content';
import { useQuery } from '@/lib/useQuery';
import { backend } from '@/services';

const KIND_TEXT = { scenario: 'Choose a response', steps: 'Guided practice', reflect: 'Private reflection', builder: 'Build it' } as const;

export default function TopicScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const topic = findTopic(String(id));
  const q = useQuery('progress', () => backend().listProgress());
  if (!topic) return <Screen><EmptyState title="Topic not found" /></Screen>;
  const done = new Set((q.data ?? []).filter((p) => p.state === 'completed').map((p) => p.contentId));
  return (
    <Screen>
      <Stack.Screen options={{ title: topic.title }} />
      <AppText role="body">{topic.summary}</AppText>
      <Card>
        <AppText role="rowTitle">Key ideas</AppText>
        {topic.keyIdeas.map((k) => (
          <AppText key={k} role="supporting">• {k}</AppText>
        ))}
      </Card>
      <Section title="Exercises">
        {topic.exercises.map((e) => (
          <ListRow
            key={e.id}
            title={e.title}
            subtitle={`${KIND_TEXT[e.kind]} · ${e.minutes} min${e.together ? ' · together' : ''}${done.has(e.id) ? ' · done' : ''}`}
            icon={done.has(e.id) ? 'checkmark-circle' : 'play-circle-outline'}
            onPress={() => router.push(`/growth/exercise/${e.id}`)}
          />
        ))}
      </Section>
    </Screen>
  );
}
