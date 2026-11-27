import { router } from 'expo-router';
import { useCallback, type ReactNode } from 'react';
import { View } from 'react-native';
import { AppText, Button, EmptyState, ErrorState, IconButton, LoadingState, Screen, Section, TodayCard, VisibilityIndicator } from '@/components/primitives';
import { PHASE_LABELS } from '@/features/cycle/engine';
import { useCycle } from '@/features/cycle/store';
import { importantUpcoming, KIND_LABELS } from '@/features/calendar/recurrence';
import { dailyPrompt } from '@/features/growth/content';
import { dayNumber, describeDuration, diffDays, formatDayLabel, today, type LocalDay } from '@/lib/dates';
import { useQuery } from '@/lib/useQuery';
import { backend, type CalendarEvent, type Couple, type ExerciseProgress, type Partner } from '@/services';

import { useSession } from '@/stores/session';

interface HomeData {
  couple: Couple | null;
  partner: Partner | null;
  events: CalendarEvent[];
  progress: ExerciseProgress[];
}


function greeting(hour: number) {
  if (hour < 5) return 'Good evening';
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

/**
 * Home (Module 01). A short "Today" stack of at most four cards, then quick links. Every card is
 * backed by the person's own data; nothing here is placeholder content.
 */
export default function Home() {
  const profile = useSession((s) => s.profile);
  const day = today();
  const load = useCallback(async (): Promise<HomeData> => {
    const b = backend();
    const [couple, partner, events, progress] = await Promise.all([b.getCouple(), b.getPartner(), b.listEvents(), b.listProgress()]);
    return { couple, partner, events, progress };
  }, []);
  const q = useQuery('home', load);
  const cycleSettings = useCycle((s) => s.settings);
  const estimate = useCycle((s) => s.estimate);

  const name = profile?.displayName ?? '';
  const header = (
    <Screen
      title={`${greeting(new Date().getHours())}${name ? `, ${name}` : ''}`}
      subtitle={formatDayLabel(day, undefined, { weekday: 'long', day: 'numeric', month: 'long' })}
      headerRight={<IconButton icon="settings-outline" label="Settings" onPress={() => router.push('/settings')} />}
    >
      {q.loading && !q.data ? <LoadingState lines={4} /> : null}
      {q.error && !q.data ? <ErrorState message={q.error} onRetry={q.reload} /> : null}
      {q.data ? <TodayStack data={q.data} day={day} /> : null}
      {cycleSettings.enabled && cycleSettings.showOnHome ? (
        <Section title="Your cycle">
          <View style={{ gap: 8 }}>
            <VisibilityIndicator kind="device_only" />
            {estimate.status === 'ok' ? (
              <TodayCard
                eyebrow="Estimated"
                title={`Day ${estimate.cycleDay} · ${PHASE_LABELS[estimate.phase]}`}
                body={
                  estimate.nextPeriod.inDaysMin > 0
                    ? `Next period estimated in ${estimate.nextPeriod.inDaysMin}–${estimate.nextPeriod.inDaysMax} days.`
                    : 'Your next period may start around now.'
                }
                actionLabel="Open cycle"
                onAction={() => router.push('/couple/cycle')}
                icon="water-outline"
              />
            ) : (
              <TodayCard eyebrow="Cycle" title="Log a period to see estimates" actionLabel="Open cycle" onAction={() => router.push('/couple/cycle')} icon="water-outline" />
            )}
          </View>
        </Section>
      ) : null}
      <Section title="Quick access">
        <View style={{ gap: 8 }}>
          <Button label="Ask the Conversation Coach" icon="chatbubbles-outline" variant="secondary" onPress={() => router.push('/coach')} />
          <Button label="Add a date" icon="calendar-outline" variant="secondary" onPress={() => router.push('/calendar/event')} />
        </View>
      </Section>
    </Screen>
  );
  return header;
}

function TodayStack({ data, day }: { data: HomeData; day: LocalDay }) {
  const cards: ReactNode[] = [];
  const { couple, partner, events, progress } = data;
  const since = couple?.togetherSince ?? couple?.anniversaryDate;

  if (couple?.status === 'active' && since) {
    cards.push(
      <TodayCard
        key="duration"
        eyebrow={partner ? `You and ${partner.displayName}` : 'Together'}
        title={`Together ${describeDuration(since, day)}`}
        icon="heart-outline"
      />,
    );
  } else if (!couple || couple.status !== 'active') {
    cards.push(
      <TodayCard
        key="invite"
        eyebrow="My Couple"
        title={couple ? 'Invite your partner' : 'Set up your couple space'}
        body="PERFECT works on your own too. Connecting shares only what you both choose."
        actionLabel={couple ? 'Invite' : 'Set up'}
        onAction={() => router.push('/couple')}
        icon="person-add-outline"
      />,
    );
  }

  const upcoming = importantUpcoming(events, day, 30, 2);
  for (const o of upcoming) {
    const inDays = diffDays(day, o.day);
    cards.push(
      <TodayCard
        key={`${o.event.id}:${o.day}`}
        eyebrow={KIND_LABELS[o.event.kind]}
        title={o.event.title}
        body={inDays === 0 ? 'Today' : inDays === 1 ? 'Tomorrow' : `${formatDayLabel(o.day)} · in ${inDays} days`}
        actionLabel="Open calendar"
        onAction={() => router.push('/calendar')}
        icon="calendar-outline"
      />,
    );
  }

  const prompt = dailyPrompt(dayNumber(day));
  const done = prompt.exerciseId ? progress.some((p) => p.contentId === prompt.exerciseId && p.state === 'completed') : false;
  cards.push(
    <TodayCard
      key="daily"
      eyebrow="Today's practice"
      title={prompt.title}
      body={prompt.body}
      badge={done ? 'Done before' : undefined}
      actionLabel={prompt.exerciseId ? 'Start' : undefined}
      onAction={prompt.exerciseId ? () => router.push(`/growth/exercise/${prompt.exerciseId}`) : undefined}
      icon="leaf-outline"
    />,
  );

  if (cards.length === 0) return <EmptyState title="Nothing planned today" body="Add a date or try a practice in Growth." />;
  return (
    <Section title="Today">
      <View style={{ gap: 12 }}>{cards.slice(0, 4)}</View>
      {upcoming.length === 0 ? (
        <AppText role="supporting" tone="secondary">
          No dates in the next 30 days.
        </AppText>
      ) : null}
    </Section>
  );
}
