import { router } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, Share, View } from 'react-native';
import {
  AppText,
  Button,
  Card,
  EmptyState,
  ErrorState,
  IconButton,
  ListRow,
  LoadingState,
  Notice,
  Screen,
  Section,
  Segmented,
  TextField,
  VisibilityIndicator,
} from '@/components/primitives';
import { useCycle } from '@/features/cycle/store';
import { LABELS } from '@/features/couple/labels';
import { describeDuration, formatDayLabel, today } from '@/lib/dates';
import { toAppError, userMessage } from '@/lib/errors';
import { invalidate, useQuery } from '@/lib/useQuery';
import { config } from '@/lib/config';
import { backend, type SharedActivity, type SharedGoal } from '@/services';

/**
 * My Couple (Module 02). "Us" is the shared space; "Me" is the person's own preferences and the
 * private Cycle area (which never leaves the device). Works fully with one registered person.
 */
export default function MyCouple() {
  const [segment, setSegment] = useState<'us' | 'me'>('us');
  return (
    <Screen title="My Couple" headerRight={<IconButton icon="settings-outline" label="Settings" onPress={() => router.push('/settings')} />}>
      <Segmented
        label="Section"
        value={segment}
        onChange={setSegment}
        options={[
          { value: 'us', label: 'Us' },
          { value: 'me', label: 'Me' },
        ]}
      />
      {segment === 'us' ? <Us /> : <Me />}
    </Screen>
  );
}

function Us() {
  const load = useCallback(async () => {
    const b = backend();
    const couple = await b.getCouple();
    if (!couple) return { couple, partner: null, pending: [], goals: [], activities: [], partnerPrefs: null };
    const [partner, pending, goals, activities, partnerPrefs] = await Promise.all([
      b.getPartner(),
      couple.status === 'pending_partner' ? b.listPendingInvitations().catch(() => []) : Promise.resolve([]),
      b.listGoals(),
      b.listActivities(),
      b.getPartnerPreferences().catch(() => null),
    ]);
    return { couple, partner, pending, goals, activities, partnerPrefs };
  }, []);
  const q = useQuery('couple', load);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setError(undefined);
    try {
      await fn();
      invalidate('couple', 'home');
    } catch (e) {
      setError(userMessage(toAppError(e)));
    } finally {
      setBusy(false);
    }
  };

  if (q.loading && !q.data) return <LoadingState lines={4} />;
  if (q.error && !q.data) return <ErrorState message={q.error} onRetry={q.reload} />;
  if (!q.data) return null;
  const { couple, partner, pending, goals, activities, partnerPrefs } = q.data;

  if (!couple) {
    return (
      <EmptyState
        icon="heart-outline"
        title="No couple space yet"
        body="Create one to plan dates, set shared goals and invite your partner. Everything else works on your own."
        actionLabel="Create our space"
        onAction={() => run(() => backend().createCouple())}
      />
    );
  }

  const invite = () =>
    run(async () => {
      const inv = await backend().createInvitation();
      await Share.share({ message: `Join me on PERFECT: ${inv.link}` });
    });

  const unlink = () =>
    Alert.alert(
      'Disconnect from your partner?',
      'You will both lose access to shared events, goals and activities straight away. Your private data stays yours. This cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Disconnect', style: 'destructive', onPress: () => void run(() => backend().unlinkCouple()) },
      ],
    );

  const since = couple.togetherSince ?? couple.anniversaryDate;
  return (
    <View style={{ gap: 16 }}>
      {error ? <Notice tone="caution" title={error} /> : null}
      <Card>
        <AppText role="sectionTitle">{couple.relationshipName || (partner ? `You and ${partner.displayName}` : 'Our space')}</AppText>
        {since ? <AppText role="supporting" tone="secondary">Together {describeDuration(since, today())}</AppText> : null}
        {couple.anniversaryDate ? <AppText role="supporting" tone="secondary">Anniversary {formatDayLabel(couple.anniversaryDate)}</AppText> : null}
        <Button label="Edit relationship details" variant="secondary" onPress={() => router.push('/couple/details')} />
      </Card>

      {couple.status === 'pending_partner' ? (
        <Section title="Invite your partner" footer="Links expire after 7 days and work once. Your partner needs their own account; connecting does not share private notes or cycle data.">
          {config.isPreviewMode ? (
            <Notice tone="info" title="Invitations need a live server" body="Preview mode runs on this device only, so a partner can't join. Connect a Supabase project to test invitations." />
          ) : (
            <Button label="Create and share an invite link" icon="share-outline" onPress={invite} loading={busy} />
          )}
          {pending.map((p) => (
            <ListRow
              key={p.id}
              title="Invite link"
              subtitle={`Expires ${new Date(p.expiresAt).toLocaleDateString()}`}
              accessory={<Button label="Revoke" variant="ghost" onPress={() => run(() => backend().revokeInvitation(p.id))} />}
            />
          ))}
        </Section>
      ) : null}

      {partner ? (
        <Section title="Your partner">
          <ListRow title={partner.displayName} subtitle={`Connected ${new Date(partner.joinedAt).toLocaleDateString()}`} icon="person-outline" />
          {partnerPrefs ? (
            <Card>
              <VisibilityIndicator kind="shared" name={partner.displayName} />
              {partnerPrefs.loveLanguages.length ? <AppText role="supporting">Love languages: {partnerPrefs.loveLanguages.map((l) => LABELS.loveLanguage[l]).join(', ')}</AppText> : null}
              {partnerPrefs.communicationStyle ? <AppText role="supporting">Communication: {LABELS.communication[partnerPrefs.communicationStyle]}</AppText> : null}
              {partnerPrefs.conflictStyle ? <AppText role="supporting">In a disagreement: {LABELS.conflict[partnerPrefs.conflictStyle]}</AppText> : null}
            </Card>
          ) : (
            <AppText role="supporting" tone="secondary">{partner.displayName} hasn’t shared their preferences.</AppText>
          )}
        </Section>
      ) : null}

      <SharedList
        title="Shared goals"
        items={goals}
        placeholder="Plan a weekend away"
        isDone={(g: SharedGoal) => g.status === 'done'}
        onAdd={(title) => run(() => backend().saveGoal({ title }))}
        onToggle={(g) => run(() => backend().saveGoal({ ...g, status: g.status === 'done' ? 'active' : 'done' }))}
        onDelete={(g) => run(() => backend().deleteGoal(g.id))}
      />
      <SharedList
        title="Shared activities"
        items={activities}
        placeholder="Cook a new recipe together"
        isDone={(a: SharedActivity) => a.status === 'done'}
        onAdd={(title) => run(() => backend().saveActivity({ title }))}
        onToggle={(a) => run(() => backend().saveActivity({ ...a, status: a.status === 'done' ? 'planned' : 'done' }))}
        onDelete={(a) => run(() => backend().deleteActivity(a.id))}
      />

      {couple.status === 'active' ? (
        <Section title="Connection">
          <ListRow title="Disconnect from partner" icon="unlink-outline" destructive onPress={unlink} />
        </Section>
      ) : null}
    </View>
  );
}

function SharedList<T extends { id: string; title: string }>({
  title,
  items,
  placeholder,
  isDone,
  onAdd,
  onToggle,
  onDelete,
}: {
  title: string;
  items: T[];
  placeholder: string;
  isDone: (i: T) => boolean;
  onAdd: (title: string) => Promise<void>;
  onToggle: (i: T) => Promise<void>;
  onDelete: (i: T) => Promise<void>;
}) {
  const [text, setText] = useState('');
  const add = async () => {
    const v = text.trim();
    if (!v) return;
    await onAdd(v.slice(0, 120));
    setText('');
  };
  return (
    <Section title={title}>
      <VisibilityIndicator kind="shared" />
      {items.map((i) => (
        <ListRow
          key={i.id}
          title={i.title}
          icon={isDone(i) ? 'checkmark-circle' : 'ellipse-outline'}
          subtitle={isDone(i) ? 'Done' : undefined}
          onPress={() => void onToggle(i)}
          accessory={<IconButton icon="trash-outline" label={`Delete ${i.title}`} onPress={() => void onDelete(i)} />}
        />
      ))}
      <TextField label={`Add to ${title.toLowerCase()}`} value={text} onChangeText={setText} placeholder={placeholder} maxLength={120} onSubmitEditing={add} returnKeyType="done" />
      <Button label="Add" variant="secondary" onPress={add} disabled={!text.trim()} />
    </Section>
  );
}

function Me() {
  const settings = useCycle((s) => s.settings);
  return (
    <View style={{ gap: 16 }}>
      <Section title="About me">
        <ListRow title="My relationship preferences" subtitle="Love languages, communication and conflict style" icon="person-circle-outline" onPress={() => router.push('/couple/preferences')} />
      </Section>
      <Section title="Private" footer="Cycle tracking is optional. Records stay encrypted on this phone and are never sent to PERFECT's servers, your partner, analytics or the Coach.">
        <ListRow
          title="Cycle tracking"
          subtitle={settings.enabled ? (settings.mode === 'apple_health' ? 'On · Apple Health and manual' : 'On · Manual') : 'Off'}
          icon="water-outline"
          onPress={() => router.push('/couple/cycle')}
        />
        <VisibilityIndicator kind="device_only" />
      </Section>
    </View>
  );
}
