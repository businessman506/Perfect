import { useState } from 'react';
import { AppText, Button, Card, Notice, Screen } from '@/components/primitives';
import { toAppError, userMessage } from '@/lib/errors';
import { backend } from '@/services';
import { useSession } from '@/stores/session';

/**
 * Onboarding step 2: start alone or create a couple space. Both paths finish onboarding; the
 * invite itself is sent from My Couple, so a single registered person gets a full app (FR My Couple).
 */
export default function TogetherStep() {
  const setProfile = useSession((s) => s.setProfile);
  const [busy, setBusy] = useState<'alone' | 'couple'>();
  const [error, setError] = useState<string>();

  const finish = async (createCouple: boolean) => {
    setBusy(createCouple ? 'couple' : 'alone');
    setError(undefined);
    try {
      if (createCouple) {
        const existing = await backend().getCouple();
        if (!existing) await backend().createCouple();
      }
      setProfile(await backend().saveProfile({ onboardingState: 'complete' }));
    } catch (err) {
      setError(userMessage(toAppError(err)));
    } finally {
      setBusy(undefined);
    }
  };

  return (
    <Screen title="How do you want to start?">
      {error ? <Notice tone="caution" title={error} /> : null}
      <Card>
        <AppText role="rowTitle">Set up our couple space</AppText>
        <AppText role="supporting" tone="secondary">
          Creates a shared space. You can invite your partner from My Couple whenever you’re ready. Connecting shares only what you each choose.
        </AppText>
        <Button label="Create our space" onPress={() => finish(true)} loading={busy === 'couple'} disabled={!!busy} />
      </Card>
      <Card>
        <AppText role="rowTitle">Start on my own</AppText>
        <AppText role="supporting" tone="secondary">
          Everything works for one person. You can create a couple space later.
        </AppText>
        <Button label="Continue on my own" variant="secondary" onPress={() => finish(false)} loading={busy === 'alone'} disabled={!!busy} />
      </Card>
    </Screen>
  );
}
