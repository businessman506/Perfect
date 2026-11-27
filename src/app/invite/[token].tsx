import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { AppText, Button, ErrorState, LoadingState, Notice, Screen } from '@/components/primitives';
import { toAppError, userMessage } from '@/lib/errors';
import { invalidate, useQuery } from '@/lib/useQuery';
import { backend } from '@/services';
import { useSession } from '@/stores/session';

/**
 * Accept or decline an invitation. Only reachable when signed in (the root layout guards it);
 * the server checks the token, expiry, single use and that neither person is already linked.
 */
export default function Invite() {
  const { token } = useLocalSearchParams<{ token: string }>();
  const onboarded = useSession((s) => s.profile?.onboardingState === 'complete');
  const load = useCallback(() => backend().previewInvitation(String(token ?? '')), [token]);
  const q = useQuery(`invite:${token}`, load, !!token);
  const [busy, setBusy] = useState<'accept' | 'decline'>();
  const [error, setError] = useState<string>();
  const [done, setDone] = useState<'accepted' | 'declined'>();

  const act = async (kind: 'accept' | 'decline') => {
    setBusy(kind);
    setError(undefined);
    try {
      if (kind === 'accept') await backend().acceptInvitation(String(token));
      else await backend().declineInvitation(String(token));
      invalidate('couple', 'home');
      setDone(kind === 'accept' ? 'accepted' : 'declined');
    } catch (e) {
      setError(userMessage(toAppError(e)));
    } finally {
      setBusy(undefined);
    }
  };

  const close = () => (router.canGoBack() ? router.back() : router.replace(onboarded ? '/home' : '/onboarding'));

  if (done) {
    return (
      <Screen title={done === 'accepted' ? "You're connected" : 'Invitation declined'}>
        <AppText role="body">
          {done === 'accepted'
            ? 'You now share a couple space. Shared events, goals and activities appear for both of you. Private notes and cycle records stay private.'
            : 'Nothing was shared. The person who invited you will see that the invitation is no longer active.'}
        </AppText>
        <Button label="Done" onPress={close} />
      </Screen>
    );
  }

  return (
    <Screen title="Invitation">
      {q.loading ? <LoadingState /> : null}
      {q.error ? <ErrorState message={q.error} onRetry={q.reload} /> : null}
      {error ? <Notice tone="caution" title={error} /> : null}
      {q.data ? (
        <>
          <AppText role="body">{q.data.inviterName} invited you to connect on PERFECT.</AppText>
          <Notice
            title="What connecting shares"
            body="Your name, shared calendar events, goals and activities. Not your private events, notes, reflections or cycle records. Either of you can disconnect at any time."
          />
          <AppText role="caption" tone="secondary">
            Expires {new Date(q.data.expiresAt).toLocaleString()}
          </AppText>
          <Button label="Accept and connect" onPress={() => act('accept')} loading={busy === 'accept'} disabled={!!busy} />
          <Button label="Decline" variant="secondary" onPress={() => act('decline')} loading={busy === 'decline'} disabled={!!busy} />
        </>
      ) : null}
      <Button label="Not now" variant="ghost" onPress={close} />
    </Screen>
  );
}
