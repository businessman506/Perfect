import { router, Stack } from 'expo-router';
import { useState } from 'react';
import { Button, ErrorState, LoadingState, Notice, Screen, TextField } from '@/components/primitives';
import { DateField } from '@/components/DateField';
import { today, type LocalDay } from '@/lib/dates';
import { toAppError, userMessage } from '@/lib/errors';
import { invalidate, useQuery } from '@/lib/useQuery';
import { backend, type Couple } from '@/services';

export default function RelationshipDetails() {
  const q = useQuery('couple-details', () => backend().getCouple());
  return (
    <Screen>
      <Stack.Screen options={{ title: 'Relationship details' }} />
      {q.loading ? <LoadingState /> : null}
      {q.error ? <ErrorState message={q.error} onRetry={q.reload} /> : null}
      {q.data === null ? <Notice title="Create your couple space first." /> : null}
      {q.data ? <DetailsForm couple={q.data} /> : null}
    </Screen>
  );
}

function DetailsForm({ couple }: { couple: Couple }) {
  const [name, setName] = useState(couple.relationshipName ?? '');
  const [anniversary, setAnniversary] = useState<LocalDay | undefined>(couple.anniversaryDate);
  const [since, setSince] = useState<LocalDay | undefined>(couple.togetherSince);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setBusy(true);
    setError(undefined);
    try {
      await backend().updateCouple({ relationshipName: name.trim() || undefined, anniversaryDate: anniversary, togetherSince: since });
      invalidate('couple', 'home');
      router.back();
    } catch (e) {
      setError(userMessage(toAppError(e)));
    } finally {
      setBusy(false);
    }
  };

  return (
        <>
          {error ? <Notice tone="caution" title={error} /> : null}
          <TextField label="Name for your relationship (optional)" value={name} onChangeText={setName} maxLength={60} placeholder="Sam & Alex" />
          <DateField label="Together since" value={since} onChange={setSince} maximumDate={today()} optional />
          <DateField label="Anniversary" value={anniversary} onChange={setAnniversary} maximumDate={today()} optional />
          <Button label="Save" onPress={save} loading={busy} />
        </>
  );
}
