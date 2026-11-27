/**
 * Signed-in, onboarded app start: opens the person's on-device cycle vault, refreshes the local
 * notification plan and routes notification taps. Runs once in the tabs layout.
 */
import { router, type Href } from 'expo-router';
import { useEffect } from 'react';
import { useCycle } from '@/features/cycle/store';
import { onNotificationOpened, rescheduleAll } from '@/features/notifications/service';
import { backend } from '@/services';
import { useSession } from '@/stores/session';

export async function refreshNotificationPlan() {
  try {
    const b = backend();
    const [prefs, events, couple] = await Promise.all([b.getNotificationPrefs(), b.listEvents(), b.getCouple()]);
    return await rescheduleAll({ prefs, events, anniversary: couple?.anniversaryDate });
  } catch {
    return 0; // Scheduling is best-effort; the settings screen shows permission state.
  }
}

export function useBootstrap() {
  const userId = useSession((s) => s.session?.userId);
  const openCycle = useCycle((s) => s.open);
  const closeCycle = useCycle((s) => s.close);

  useEffect(() => {
    if (!userId) return;
    void openCycle(userId);
    void refreshNotificationPlan();
    return () => closeCycle();
  }, [userId, openCycle, closeCycle]);

  useEffect(() => onNotificationOpened((route) => router.push(route as Href)), []);
}
