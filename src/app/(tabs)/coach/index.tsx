import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useState } from 'react';
import { Linking, View } from 'react-native';
import { AppText, Button, Card, ChipGroup, IconButton, LoadingState, Notice, Screen, Section, TextField, styles } from '@/components/primitives';
import { config } from '@/lib/config';
import { toAppError, userMessage } from '@/lib/errors';
import { backend, type CoachRequest, type CoachResponse } from '@/services';
import {
  COACH_CONTEXTS,
  COACH_LANGUAGES,
  COACH_STYLES,
  CONTEXT_LABELS,
  LANGUAGE_LABELS,
  STYLE_LABELS,
  TEXT_MAX,
  type CoachContext,
  type CoachLanguage,
  type CoachStyle,
} from '../../../../supabase/functions/_shared/coach/contract';

type Item = { style: CoachStyle; text: string };

/**
 * Conversation Coach (Module 04). Requests go to the ai-gateway Edge Function; the app holds no
 * AI key. Nothing typed here is stored, and the Coach never receives cycle or health data.
 */
export default function Coach() {
  const [text, setText] = useState('');
  const [context, setContext] = useState<CoachContext>('everyday');
  const [language, setLanguage] = useState<CoachLanguage>('en');
  const [only, setOnly] = useState<CoachStyle | undefined>();
  const [items, setItems] = useState<Item[]>([]);
  const [safety, setSafety] = useState<CoachResponse['safety']>();
  const [truncated, setTruncated] = useState(false);
  const [busy, setBusy] = useState<string>();
  const [error, setError] = useState<string>();
  const [inputError, setInputError] = useState<string>();
  const [copied, setCopied] = useState<CoachStyle>();

  const send = async (req: Omit<CoachRequest, 'text' | 'context' | 'language'>, busyKey: string, replace?: CoachStyle) => {
    const trimmed = text.trim();
    if (!trimmed) return setInputError('Type the message you want help with.');
    if (trimmed.length > TEXT_MAX) return setInputError(`Keep it under ${TEXT_MAX} characters.`);
    setInputError(undefined);
    setError(undefined);
    setBusy(busyKey);
    try {
      const res = await backend().askCoach({ text: trimmed, context, language, ...req });
      setSafety(res.safety.status === 'ok' ? undefined : res.safety);
      setTruncated(!!res.truncated);
      if (res.safety.status !== 'ok') {
        setItems([]);
      } else if (replace) {
        setItems((prev) => prev.map((p) => (p.style === replace ? (res.responses.find((r) => r.style === replace) ?? p) : p)));
      } else {
        setItems(res.responses);
      }
    } catch (e) {
      setError(userMessage(toAppError(e)));
    } finally {
      setBusy(undefined);
    }
  };

  const copy = async (item: Item) => {
    await Clipboard.setStringAsync(item.text);
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
    setCopied(item.style);
    setTimeout(() => setCopied((c) => (c === item.style ? undefined : c)), 2000);
  };

  return (
    <Screen title="Conversation Coach" subtitle="Reply ideas in five styles. You choose what to send." headerRight={<IconButton icon="settings-outline" label="Settings" onPress={() => router.push('/settings')} />}>
      {config.isPreviewMode ? (
        <Notice tone="caution" title="Coach needs a live server" body="Preview mode has no AI connection. Connect a Supabase project with the ai-gateway function deployed to use the Coach." />
      ) : null}
      <TextField
        label="What do you want to reply to or say?"
        value={text}
        onChangeText={setText}
        maxLength={TEXT_MAX}
        multiline
        error={inputError}
        helper="Don't include health details, passwords or anything you wouldn't want processed by an AI service."
        placeholder={'"Can\'t stop thinking about last night"'}
      />
      <Section title="Context">
        <ChipGroup label="Context" options={COACH_CONTEXTS.map((c) => ({ value: c, label: CONTEXT_LABELS[c] }))} selected={[context]} onToggle={setContext} />
      </Section>
      <Section title="Language">
        <ChipGroup label="Reply language" options={COACH_LANGUAGES.map((l) => ({ value: l, label: LANGUAGE_LABELS[l] }))} selected={[language]} onToggle={setLanguage} />
      </Section>
      <Section title="Style" footer="Leave all unselected to get all five styles.">
        <ChipGroup
          label="Style"
          options={COACH_STYLES.map((s) => ({ value: s, label: STYLE_LABELS[s] }))}
          selected={only ? [only] : []}
          onToggle={(s) => setOnly((cur) => (cur === s ? undefined : s))}
        />
      </Section>
      <Button
        label={items.length ? 'Regenerate' : 'Get reply ideas'}
        icon={items.length ? 'refresh' : 'sparkles-outline'}
        onPress={() => send(items.length ? { action: 'regenerate', style: only } : { action: 'generate', style: only }, 'all', items.length && only && items.some((i) => i.style === only) ? only : undefined)}
        loading={busy === 'all'}
        disabled={!!busy}
      />

      {error ? <Notice tone="caution" title={error} /> : null}
      {busy === 'all' ? <LoadingState lines={3} /> : null}

      {safety ? (
        <Notice tone="caution" title={safety.message ?? "The Coach can't help with this one."} />
      ) : null}
      {safety?.resources.map((r) => (
        <Card key={r.name} onPress={r.url ? () => void Linking.openURL(r.url!) : undefined} accessibilityLabel={`${r.name}. ${r.detail}`}>
          <AppText role="rowTitle">{r.name}</AppText>
          <AppText role="supporting" tone="secondary">{r.detail}</AppText>
        </Card>
      ))}

      {items.length && !safety ? (
        <Section title="Ideas" footer="Generated by AI. Read before you send: it can get tone or facts wrong. Nothing here is saved.">
          {truncated ? <AppText role="caption" tone="secondary">Some ideas were cut short.</AppText> : null}
          {items.map((item) => (
            <Card key={item.style}>
              <View style={styles.row}>
                <AppText role="caption" tone="accent" style={{ flex: 1 }}>
                  {STYLE_LABELS[item.style].toUpperCase()} · AI
                </AppText>
              </View>
              {busy === item.style ? <LoadingState lines={1} /> : <AppText role="body" selectable>{item.text}</AppText>}
              <View style={[styles.row, { flexWrap: 'wrap', gap: 8 }]}>
                <Button label={copied === item.style ? 'Copied' : 'Copy'} icon={copied === item.style ? 'checkmark' : 'copy-outline'} variant="secondary" onPress={() => copy(item)} />
                <Button label="Shorter" variant="ghost" disabled={!!busy} onPress={() => send({ action: 'shorter', style: item.style, previous: item.text }, item.style, item.style)} />
                <Button label="More natural" variant="ghost" disabled={!!busy} onPress={() => send({ action: 'more_natural', style: item.style, previous: item.text }, item.style, item.style)} />
              </View>
            </Card>
          ))}
        </Section>
      ) : null}
    </Screen>
  );
}
