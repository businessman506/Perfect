import * as Haptics from 'expo-haptics';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { AppText, Button, Card, EmptyState, Icon, Notice, Screen, TextField, VisibilityIndicator, styles } from '@/components/primitives';
import { findExercise, type Exercise } from '@/features/growth/content';
import { useJournal } from '@/features/growth/journal';
import { toAppError, userMessage } from '@/lib/errors';
import { invalidate } from '@/lib/useQuery';
import { backend } from '@/services';
import { useTheme } from '@/theme/ThemeProvider';

/** Runs one exercise. Completion (no text) is saved to the account; written answers stay local. */
export default function ExerciseScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const found = findExercise(String(id));
  const [error, setError] = useState<string>();
  const [finished, setFinished] = useState(false);
  if (!found) return <Screen><EmptyState title="Exercise not found" /></Screen>;
  const { exercise } = found;

  const complete = async () => {
    try {
      await backend().saveProgress({ contentId: exercise.id, state: 'completed', completedAt: new Date().toISOString() });
      invalidate('progress', 'home');
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
      setFinished(true);
    } catch (e) {
      setError(userMessage(toAppError(e)));
    }
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: exercise.title }} />
      <AppText role="caption" tone="secondary">
        {found.topic.title} · about {exercise.minutes} min{exercise.together ? ' · do this together' : ''}
      </AppText>
      <AppText role="body">{exercise.intro}</AppText>
      {exercise.kind === 'scenario' ? <Scenario ex={exercise} onDone={complete} /> : null}
      {exercise.kind === 'steps' ? <Steps ex={exercise} onDone={complete} /> : null}
      {exercise.kind === 'reflect' ? <Reflect ex={exercise} onDone={complete} /> : null}
      {exercise.kind === 'builder' ? <Builder ex={exercise} onDone={complete} /> : null}
      {error ? <Notice tone="caution" title={error} /> : null}
      {finished ? (
        <Notice tone="good" title="Nicely done" body="Saved to your progress." actionLabel="Back to topic" onAction={() => router.back()} />
      ) : null}
    </Screen>
  );
}

function Scenario({ ex, onDone }: { ex: Exercise; onDone: () => void }) {
  const t = useTheme();
  const [picked, setPicked] = useState<number>();
  const options = ex.options ?? [];
  const choice = picked !== undefined ? options[picked] : undefined;
  return (
    <View style={{ gap: 12 }}>
      <Card>
        <AppText role="rowTitle">{ex.situation}</AppText>
      </Card>
      {options.map((o, i) => {
        const isPicked = picked === i;
        const reveal = picked !== undefined && (isPicked || o.helpful);
        return (
          <Pressable
            key={i}
            onPress={() => setPicked(i)}
            accessibilityRole="radio"
            accessibilityState={{ checked: isPicked }}
            style={{
              borderRadius: 16,
              padding: 16,
              gap: 6,
              borderWidth: isPicked ? 2 : 1,
              borderColor: isPicked ? t.colors.accentInk : t.colors.borderStrong,
              backgroundColor: t.colors.surface,
            }}
          >
            <AppText role="body">{o.text}</AppText>
            {reveal ? (
              <View style={styles.row}>
                <Icon name={o.helpful ? 'checkmark-circle' : 'information-circle-outline'} size={18} color={o.helpful ? t.colors.statusGood : t.colors.textSecondary} />
                <AppText role="supporting" tone={o.helpful ? 'good' : 'secondary'} style={{ flex: 1 }}>
                  {o.helpful ? 'Helpful. ' : 'Less helpful. '}
                  {o.why}
                </AppText>
              </View>
            ) : null}
          </Pressable>
        );
      })}
      {choice ? <Button label={choice.helpful ? 'Mark as done' : 'Try another, or mark as done'} onPress={onDone} /> : null}
    </View>
  );
}

function Steps({ ex, onDone }: { ex: Exercise; onDone: () => void }) {
  const t = useTheme();
  const [checked, setChecked] = useState<number[]>([]);
  const items = ex.items ?? [];
  return (
    <View style={{ gap: 8 }}>
      {items.map((s, i) => {
        const on = checked.includes(i);
        return (
          <Pressable
            key={i}
            onPress={() => setChecked((c) => (on ? c.filter((x) => x !== i) : [...c, i]))}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: on }}
            style={[styles.row, { minHeight: 48, gap: 12 }]}
          >
            <Icon name={on ? 'checkbox' : 'square-outline'} color={on ? t.colors.accentInk : t.colors.textSecondary} />
            <AppText role="body" style={{ flex: 1, textDecorationLine: on ? 'line-through' : 'none' }}>
              {i + 1}. {s}
            </AppText>
          </Pressable>
        );
      })}
      <AppText role="caption" tone="secondary">{checked.length} of {items.length} steps</AppText>
      <Button label="Finish" onPress={onDone} disabled={checked.length < items.length} />
    </View>
  );
}

function Reflect({ ex, onDone }: { ex: Exercise; onDone: () => void }) {
  const answers = useJournal((s) => s.answers[ex.id]) ?? {};
  const setAnswer = useJournal((s) => s.setAnswer);
  const clear = useJournal((s) => s.clear);
  const items = ex.items ?? [];
  const filled = items.filter((_, i) => (answers[String(i)] ?? '').trim()).length;
  return (
    <View style={{ gap: 12 }}>
      <VisibilityIndicator kind="device_only" />
      {items.map((p, i) => (
        <TextField key={i} label={p} value={answers[String(i)] ?? ''} onChangeText={(v) => setAnswer(ex.id, String(i), v)} multiline maxLength={2000} />
      ))}
      <Button label="Finish" onPress={onDone} disabled={filled === 0} />
      {filled > 0 ? <Button label="Clear my answers" variant="ghost" onPress={() => clear(ex.id)} /> : null}
    </View>
  );
}

function Builder({ ex, onDone }: { ex: Exercise; onDone: () => void }) {
  const answers = useJournal((s) => s.answers[ex.id]) ?? {};
  const setAnswer = useJournal((s) => s.setAnswer);
  const parts = ex.parts ?? [];
  const complete = parts.every((p) => (answers[p.key] ?? '').trim());
  const sentence = parts.map((p) => `${p.join}${(answers[p.key] ?? '').trim() || '…'}`).join('') + (ex.id.startsWith('nvc') ? '?' : '.');
  return (
    <View style={{ gap: 12 }}>
      <VisibilityIndicator kind="device_only" />
      {parts.map((p) => (
        <TextField key={p.key} label={p.label} placeholder={p.placeholder} value={answers[p.key] ?? ''} onChangeText={(v) => setAnswer(ex.id, p.key, v)} maxLength={300} />
      ))}
      <Card>
        <AppText role="caption" tone="secondary">Your sentence</AppText>
        <AppText role="body" selectable>{sentence}</AppText>
      </Card>
      <Button label="Finish" onPress={onDone} disabled={!complete} />
    </View>
  );
}
