import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert } from 'react-native';
import { Button, Notice, Screen, TextField, VisibilityIndicator } from '@/components/primitives';
import { DateField } from '@/components/DateField';
import { useCycle } from '@/features/cycle/store';
import { NOTES_MAX } from '@/features/cycle/validation';
import { isLocalDay, today, type LocalDay } from '@/lib/dates';

/** CY-04 Log or edit a period. Validation copy comes from validatePeriodInput. */
export default function LogPeriod() {
  const { id, start: startParam } = useLocalSearchParams<{ id?: string; start?: string }>();
  const existing = useCycle((s) => (id ? s.manual.find((m) => m.id === id) : undefined));
  const savePeriod = useCycle((s) => s.savePeriod);
  const deletePeriod = useCycle((s) => s.deletePeriod);
  const [start, setStart] = useState<LocalDay | undefined>(existing?.startDate ?? (startParam && isLocalDay(startParam) ? startParam : today()));
  const [end, setEnd] = useState<LocalDay | undefined>(existing?.endDate);
  const [notes, setNotes] = useState(existing?.notes ?? '');
  const [errors, setErrors] = useState<Partial<Record<'startDate' | 'endDate' | 'notes', string>>>({});
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setBusy(true);
    const r = await savePeriod({ startDate: start, endDate: end, notes }, existing?.id);
    setBusy(false);
    if (!r.ok) return setErrors({ [r.field]: r.message });
    router.back();
  };

  const remove = () =>
    existing &&
    Alert.alert('Delete this period?', 'It is removed from this phone and your estimates update.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await deletePeriod(existing.id);
          router.back();
        },
      },
    ]);

  return (
    <Screen>
      <Stack.Screen options={{ title: existing ? 'Edit period' : 'Log period' }} />
      <VisibilityIndicator kind="device_only" />
      {id && !existing ? <Notice tone="caution" title="That record no longer exists." /> : null}
      <DateField label="Start date" value={start} onChange={setStart} maximumDate={today()} error={errors.startDate} />
      <DateField label="End date" value={end} onChange={setEnd} maximumDate={today()} minimumDate={start} optional error={errors.endDate} />
      <TextField label="Notes (optional)" value={notes} onChangeText={setNotes} maxLength={NOTES_MAX} multiline error={errors.notes} />
      <Button label="Save" onPress={save} loading={busy} />
      {existing ? <Button label="Delete period" variant="destructive" onPress={remove} /> : null}
    </Screen>
  );
}
