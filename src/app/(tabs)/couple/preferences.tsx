import { router, Stack } from 'expo-router';
import { useState } from 'react';
import { Button, ChipGroup, ErrorState, LoadingState, Notice, Screen, Section, ToggleRow, VisibilityIndicator } from '@/components/primitives';
import { LABELS, options } from '@/features/couple/labels';
import { toAppError, userMessage } from '@/lib/errors';
import { invalidate, useQuery } from '@/lib/useQuery';
import { backend, type RelationshipProfile } from '@/services';

type Draft = Omit<RelationshipProfile, 'userId'>;
const EMPTY: Draft = { focusAreas: [], loveLanguages: [], shareWithPartner: false };

function single<K extends string>(current: K | undefined, v: K): K | undefined {
  return current === v ? undefined : v;
}
function toggle<K extends string>(list: K[], v: K, max = 3): K[] {
  return list.includes(v) ? list.filter((x) => x !== v) : list.length >= max ? list : [...list, v];
}

/** The person's own relationship and communication preferences. Private unless they share. */
export default function Preferences() {
  const q = useQuery('rel-profile', () => backend().getRelationshipProfile());
  if (q.loading) return <Screen><LoadingState /></Screen>;
  if (q.error) return <Screen><ErrorState message={q.error} onRetry={q.reload} /></Screen>;
  return <PreferencesForm initial={q.data ? withoutUser(q.data) : EMPTY} />;
}

function withoutUser({ userId: _userId, ...rest }: RelationshipProfile): Draft {
  return rest;
}

function PreferencesForm({ initial }: { initial: Draft }) {
  const [d, setD] = useState<Draft>(initial);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setBusy(true);
    setError(undefined);
    try {
      await backend().saveRelationshipProfile(d);
      invalidate('rel-profile', 'couple');
      router.back();
    } catch (e) {
      setError(userMessage(toAppError(e)));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: 'My preferences' }} />
      {error ? <Notice tone="caution" title={error} /> : null}
      <VisibilityIndicator kind={d.shareWithPartner ? 'shared' : 'only_you'} />
      <Section title="Relationship stage">
        <ChipGroup label="Relationship stage" options={options(LABELS.stage)} selected={d.stage ? [d.stage] : []} onToggle={(v) => setD({ ...d, stage: single(d.stage, v) })} />
      </Section>
      <Section title="What you want to focus on" footer="Choose up to three.">
        <ChipGroup label="Focus areas" options={options(LABELS.focus)} selected={d.focusAreas} onToggle={(v) => setD({ ...d, focusAreas: toggle(d.focusAreas, v) })} />
      </Section>
      <Section title="Love languages" footer="Choose up to three.">
        <ChipGroup label="Love languages" options={options(LABELS.loveLanguage)} selected={d.loveLanguages} onToggle={(v) => setD({ ...d, loveLanguages: toggle(d.loveLanguages, v) })} />
      </Section>
      <Section title="How you like to communicate">
        <ChipGroup label="Communication style" options={options(LABELS.communication)} selected={d.communicationStyle ? [d.communicationStyle] : []} onToggle={(v) => setD({ ...d, communicationStyle: single(d.communicationStyle, v) })} />
      </Section>
      <Section title="In a disagreement, you prefer to">
        <ChipGroup label="Conflict style" options={options(LABELS.conflict)} selected={d.conflictStyle ? [d.conflictStyle] : []} onToggle={(v) => setD({ ...d, conflictStyle: single(d.conflictStyle, v) })} />
      </Section>
      <Section title="Check-ins">
        <ChipGroup label="Check-in preference" options={options(LABELS.checkIn)} selected={d.checkInPreference ? [d.checkInPreference] : []} onToggle={(v) => setD({ ...d, checkInPreference: single(d.checkInPreference, v) })} />
      </Section>
      <Section title="Sharing" footer="Off by default. When on, your partner sees these preferences, nothing else. You can turn it off at any time.">
        <ToggleRow title="Share with my partner" value={d.shareWithPartner} onChange={(v) => setD({ ...d, shareWithPartner: v })} />
      </Section>
      <Button label="Save" onPress={save} loading={busy} />
    </Screen>
  );
}
