import { router } from 'expo-router';
import { ErrorState, IconButton, ListRow, LoadingState, Screen, Section, TodayCard, type IconName } from '@/components/primitives';
import { dailyPrompt, TOPICS } from '@/features/growth/content';
import { dayNumber, today } from '@/lib/dates';
import { useQuery } from '@/lib/useQuery';
import { backend } from '@/services';

/** Relationship Growth (Module 06): ten topics with interactive exercises. */
export default function Growth() {
  const q = useQuery('progress', () => backend().listProgress());
  const done = new Set((q.data ?? []).filter((p) => p.state === 'completed').map((p) => p.contentId));
  const prompt = dailyPrompt(dayNumber(today()));
  return (
    <Screen title="Growth" subtitle="Short, practical exercises. Educational, not therapy." headerRight={<IconButton icon="settings-outline" label="Settings" onPress={() => router.push('/settings')} />}>
      <TodayCard
        eyebrow="Today's practice"
        title={prompt.title}
        body={prompt.body}
        icon="leaf-outline"
        actionLabel={prompt.exerciseId ? 'Start' : undefined}
        onAction={prompt.exerciseId ? () => router.push(`/growth/exercise/${prompt.exerciseId}`) : undefined}
      />
      {q.loading && !q.data ? <LoadingState lines={2} /> : null}
      {q.error && !q.data ? <ErrorState message={q.error} onRetry={q.reload} /> : null}
      <Section title="Topics">
        {TOPICS.map((t) => {
          const n = t.exercises.filter((e) => done.has(e.id)).length;
          return (
            <ListRow
              key={t.id}
              title={t.title}
              subtitle={`${t.summary} · ${n} of ${t.exercises.length} done`}
              icon={t.icon as IconName}
              onPress={() => router.push(`/growth/topic/${t.id}`)}
            />
          );
        })}
      </Section>
      <Section>
        <ListRow title="If you need support" subtitle="Help with abuse, crisis or feeling unsafe" icon="help-buoy-outline" onPress={() => router.push('/growth/resources')} />
      </Section>
    </Screen>
  );
}
