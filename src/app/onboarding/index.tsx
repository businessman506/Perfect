import { router } from 'expo-router';
import { useState } from 'react';
import { Button, Notice, Screen, TextField } from '@/components/primitives';
import { DateField } from '@/components/DateField';
import { displayNameSchema, firstError } from '@/lib/forms';
import { deviceTimeZone, today, type LocalDay } from '@/lib/dates';
import { toAppError, userMessage } from '@/lib/errors';
import { backend } from '@/services';
import { useSession } from '@/stores/session';

/** Onboarding step 1: the person's own profile. */
export default function ProfileStep() {
  const profile = useSession((s) => s.profile);
  const setProfile = useSession((s) => s.setProfile);
  const [name, setName] = useState(profile?.displayName ?? '');
  const [pronouns, setPronouns] = useState(profile?.pronouns ?? '');
  const [birthday, setBirthday] = useState<LocalDay | undefined>(profile?.birthday);
  const [error, setError] = useState<string>();
  const [formError, setFormError] = useState<string>();
  const [busy, setBusy] = useState(false);

  const next = async () => {
    const e = firstError(displayNameSchema, name);
    setError(e);
    if (e) return;
    setBusy(true);
    try {
      const p = await backend().saveProfile({
        displayName: name.trim(),
        pronouns: pronouns.trim() || undefined,
        birthday,
        timeZone: deviceTimeZone(),
        onboardingState: 'profile_done',
      });
      setProfile(p);
      router.push('/onboarding/together');
    } catch (err) {
      setFormError(userMessage(toAppError(err)));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen title="About you" subtitle="Only your name is required. Your partner sees your name once you connect.">
      {formError ? <Notice tone="caution" title={formError} /> : null}
      <TextField label="Name" value={name} onChangeText={setName} error={error} maxLength={40} />
      <TextField label="Pronouns (optional)" value={pronouns} onChangeText={setPronouns} maxLength={30} />
      <DateField label="Birthday (optional)" value={birthday} onChange={setBirthday} maximumDate={today()} optional />
      <Button label="Continue" onPress={next} loading={busy} />
    </Screen>
  );
}
