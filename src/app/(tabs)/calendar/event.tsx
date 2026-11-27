import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert } from 'react-native';
import { Button, ChipGroup, ErrorState, LoadingState, Notice, Screen, Section, Segmented, TextField, ToggleRow } from '@/components/primitives';
import { DateField, TimeField } from '@/components/DateField';
import { KIND_LABELS, RECURRENCE_LABELS, REMINDER_OPTIONS, validateEventDraft } from '@/features/calendar/recurrence';
import { refreshNotificationPlan } from '@/features/home/useBootstrap';
import { deviceTimeZone, formatYmd, isLocalDay, today, zonedParts, zonedTimeToUtc, type LocalDay } from '@/lib/dates';
import { toAppError, userMessage } from '@/lib/errors';
import { invalidate, useQuery } from '@/lib/useQuery';
import { backend, EVENT_KINDS, RECURRENCES, type CalendarEvent, type EventInput, type EventKind, type Recurrence, type Visibility } from '@/services';

const pad = (n: number) => String(n).padStart(2, '0');
function hhmmOf(iso: string, tz: string) {
  const p = zonedParts(new Date(iso), tz);
  return `${pad(p.hour)}:${pad(p.minute)}`;
}
function dayOf(iso: string, tz: string): LocalDay {
  const p = zonedParts(new Date(iso), tz);
  return formatYmd(p.year, p.month, p.day);
}

/** Create or edit an event. Timed events are stored as instants plus the zone they were made in. */
export default function EventEditor() {
  const params = useLocalSearchParams<{ id?: string; date?: string }>();
  const load = useCallback(async () => {
    const b = backend();
    const [events, couple] = await Promise.all([b.listEvents(), b.getCouple()]);
    return { event: params.id ? events.find((e) => e.id === params.id) : undefined, coupleActive: couple?.status === 'active', userId: (await b.getSession())?.userId };
  }, [params.id]);
  const q = useQuery(`event:${params.id ?? 'new'}`, load);

  if (q.loading) return <Screen><LoadingState /></Screen>;
  if (q.error || !q.data) return <Screen><ErrorState message={q.error ?? 'Something went wrong.'} onRetry={q.reload} /></Screen>;
  return (
    <EventForm
      key={q.data.event?.id ?? 'new'}
      existing={q.data.event}
      missing={!!params.id && !q.data.event}
      coupleActive={q.data.coupleActive}
      userId={q.data.userId}
      initialDate={params.date && isLocalDay(params.date) ? params.date : today()}
    />
  );
}

function EventForm({
  existing,
  missing,
  coupleActive,
  userId,
  initialDate,
}: {
  existing?: CalendarEvent;
  missing: boolean;
  coupleActive: boolean;
  userId?: string;
  initialDate: LocalDay;
}) {
  const timed = existing && !existing.allDay && existing.startsAt ? existing : undefined;
  const [title, setTitle] = useState(existing?.title ?? '');
  const [notes, setNotes] = useState(existing?.notes ?? '');
  const [kind, setKind] = useState<EventKind>(existing?.kind ?? 'event');
  const [allDay, setAllDay] = useState(existing?.allDay ?? true);
  const [day, setDay] = useState<LocalDay | undefined>(
    timed ? dayOf(timed.startsAt!, timed.timeZone) : (existing?.localDate ?? initialDate),
  );
  const [start, setStart] = useState(timed ? hhmmOf(timed.startsAt!, timed.timeZone) : '19:00');
  const [end, setEnd] = useState(timed?.endsAt ? hhmmOf(timed.endsAt, timed.timeZone) : '');
  const [visibility, setVisibility] = useState<Visibility>(existing?.visibility ?? 'private');
  const [recurrence, setRecurrence] = useState<Recurrence>(existing?.recurrence ?? 'none');
  const [reminders, setReminders] = useState<number[]>(existing?.reminders ?? []);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const readOnly = !!existing && !!userId && existing.ownerId !== userId;

  const pickKind = (k: EventKind) => {
    setKind(k);
    if ((k === 'anniversary' || k === 'birthday') && recurrence === 'none') {
      setRecurrence('yearly');
      setAllDay(true);
    }
  };

  const save = async () => {
    const problem = validateEventDraft({ title, allDay, localDate: day, startTime: allDay ? undefined : start, endTime: allDay ? undefined : end || undefined });
    if (problem) return setError(problem);
    const tz = existing?.timeZone ?? deviceTimeZone();
    const at = (hhmm: string) => {
      const [h, m] = hhmm.split(':').map(Number);
      return zonedTimeToUtc(day!, h ?? 0, m ?? 0, tz).toISOString();
    };
    const input: EventInput = {
      title: title.trim(),
      notes: notes.trim() || undefined,
      kind,
      allDay,
      localDate: allDay ? day : undefined,
      startsAt: allDay ? undefined : at(start),
      endsAt: allDay || !end ? undefined : at(end),
      timeZone: tz,
      visibility,
      recurrence,
      reminders,
    };
    setBusy(true);
    setError(undefined);
    try {
      await backend().saveEvent(input, existing?.id, existing?.version);
      invalidate('events', 'home');
      void refreshNotificationPlan();
      router.back();
    } catch (e) {
      setError(userMessage(toAppError(e)));
    } finally {
      setBusy(false);
    }
  };

  const remove = () =>
    existing &&
    Alert.alert('Delete this event?', existing.visibility === 'shared' ? 'It is removed for both of you.' : 'This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await backend().deleteEvent(existing.id);
            invalidate('events', 'home');
            void refreshNotificationPlan();
            router.back();
          } catch (e) {
            setError(userMessage(toAppError(e)));
          }
        },
      },
    ]);

  return (
    <Screen>
      <Stack.Screen options={{ title: existing ? (readOnly ? 'Event' : 'Edit event') : 'New event' }} />
      {missing ? <Notice tone="caution" title="This event no longer exists." /> : null}
      {readOnly ? <Notice title="Added by your partner" body="You can see shared events. Only the person who created one can change it." /> : null}
      {error ? <Notice tone="caution" title={error} /> : null}
      <TextField label="Name" value={title} onChangeText={setTitle} maxLength={120} editable={!readOnly} />
      <Section title="Type">
        <ChipGroup label="Event type" options={EVENT_KINDS.map((k) => ({ value: k, label: KIND_LABELS[k] }))} selected={[kind]} onToggle={readOnly ? () => undefined : pickKind} />
      </Section>
      <DateField label="Date" value={day} onChange={setDay} />
      <ToggleRow title="All day" value={allDay} onChange={setAllDay} disabled={readOnly} />
      {!allDay ? (
        <>
          <TimeField label="Starts" value={start} onChange={setStart} />
          <TimeField label="Ends (optional)" value={end} onChange={setEnd} />
        </>
      ) : null}
      <Section title="Repeats">
        <ChipGroup label="Repeats" options={RECURRENCES.map((r) => ({ value: r, label: RECURRENCE_LABELS[r] }))} selected={[recurrence]} onToggle={readOnly ? () => undefined : setRecurrence} />
      </Section>
      <Section title="Who can see it" footer={coupleActive ? undefined : 'Connect with your partner to share events.'}>
        <Segmented
          label="Visibility"
          value={visibility}
          onChange={(v) => !readOnly && (v === 'private' || coupleActive) && setVisibility(v)}
          options={[
            { value: 'private', label: 'Only me' },
            { value: 'shared', label: 'Shared' },
          ]}
        />
      </Section>
      <Section title="Remind me" footer="Reminders are yours only. Lock-screen text stays generic unless you turn on previews in Settings.">
        <ChipGroup
          label="Reminders"
          options={REMINDER_OPTIONS.map((r) => ({ value: String(r.minutes), label: r.label }))}
          selected={reminders.map(String)}
          onToggle={(v) => {
            const n = Number(v);
            setReminders((cur) => (cur.includes(n) ? cur.filter((x) => x !== n) : [...cur, n].sort((a, b) => a - b)));
          }}
        />
      </Section>
      <TextField label="Notes (optional)" value={notes} onChangeText={setNotes} maxLength={1000} multiline editable={!readOnly} />
      {!readOnly ? <Button label="Save" onPress={save} loading={busy} /> : null}
      {existing && !readOnly ? <Button label="Delete event" variant="destructive" onPress={remove} /> : null}
    </Screen>
  );
}
