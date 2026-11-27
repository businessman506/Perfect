/**
 * Applies the notification plan with expo-notifications (local notifications only; no push
 * server in this pass). The permission prompt is only shown after the person turns a
 * notification type on (spec 9.3: ask in context, never on first launch).
 */
// The import plugin can't see the enums that expo-notifications re-exports at runtime
// (checked in build/index.js), so its namespace rule is off for this file.
/* eslint-disable import/namespace */
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { deviceTimeZone, today } from '@/lib/dates';
import type { CalendarEvent, NotificationPrefs } from '@/services/types';
import type { LocalDay } from '@/lib/dates';
import { planNotifications, type PlannedNotification } from './planner';

const PLAN_TAG = 'perfect-plan';
export const CHANNELS = {
  daily: 'daily-practice',
  calendar: 'calendar',
  private: 'private-reminders',
} as const;

let configured = false;

export function configureNotificationHandling() {
  if (configured || Platform.OS === 'web') return;
  configured = true;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });
  if (Platform.OS === 'android') {
    const privateVisibility = Notifications.AndroidNotificationVisibility.PRIVATE;
    void Notifications.setNotificationChannelAsync(CHANNELS.daily, {
      name: 'Daily practice',
      importance: Notifications.AndroidImportance.DEFAULT,
      lockscreenVisibility: privateVisibility,
    }).catch(() => undefined);
    void Notifications.setNotificationChannelAsync(CHANNELS.calendar, {
      name: 'Calendar',
      importance: Notifications.AndroidImportance.HIGH,
      lockscreenVisibility: privateVisibility,
    }).catch(() => undefined);
    void Notifications.setNotificationChannelAsync(CHANNELS.private, {
      name: 'Private reminders',
      importance: Notifications.AndroidImportance.DEFAULT,
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.SECRET,
    }).catch(() => undefined);
  }
}

export type PermissionState = 'granted' | 'denied' | 'undetermined' | 'unsupported';

export async function getPermission(): Promise<PermissionState> {
  if (Platform.OS === 'web') return 'unsupported';
  const p = await Notifications.getPermissionsAsync();
  if (p.granted) return 'granted';
  return p.canAskAgain ? 'undetermined' : 'denied';
}

export async function requestPermission(): Promise<PermissionState> {
  if (Platform.OS === 'web') return 'unsupported';
  const current = await getPermission();
  if (current === 'granted' || current === 'denied') return current;
  const p = await Notifications.requestPermissionsAsync({ ios: { allowAlert: true, allowSound: true, allowBadge: false } });
  return p.granted ? 'granted' : 'denied';
}

function channelFor(n: PlannedNotification) {
  return n.kind === 'morning' || n.kind === 'evening' ? CHANNELS.daily : CHANNELS.calendar;
}

/** Cancels every PERFECT-planned notification (not the cycle vault's private reminder). */
export async function cancelPlanned() {
  if (Platform.OS === 'web') return;
  const pending = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    pending
      .filter((p) => (p.content.data as { tag?: string } | undefined)?.tag === PLAN_TAG)
      .map((p) => Notifications.cancelScheduledNotificationAsync(p.identifier)),
  );
}

/**
 * Replaces the scheduled plan. Returns how many notifications were scheduled, or 0 when
 * permission is missing (nothing is scheduled and the settings screen explains why).
 */
export async function rescheduleAll(input: { prefs: NotificationPrefs; events: CalendarEvent[]; anniversary?: LocalDay }): Promise<number> {
  if (Platform.OS === 'web') return 0;
  await cancelPlanned();
  if ((await getPermission()) !== 'granted') return 0;
  const tz = deviceTimeZone();
  const plan = planNotifications({ ...input, today: today(new Date(), tz), now: new Date(), timeZone: tz });
  for (const n of plan) {
    await Notifications.scheduleNotificationAsync({
      identifier: n.id,
      content: { title: n.title, body: n.body, data: { tag: PLAN_TAG, route: n.route } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: n.at, channelId: channelFor(n) },
    });
  }
  return plan.length;
}

/** Opens the notification's route after a tap. Route is opaque (no content). */
export function onNotificationOpened(cb: (route: string) => void): () => void {
  if (Platform.OS === 'web') return () => undefined;
  const sub = Notifications.addNotificationResponseReceivedListener((r) => {
    const route = (r.notification.request.content.data as { route?: string } | undefined)?.route;
    if (route && route.startsWith('/')) cb(route);
  });
  return () => sub.remove();
}
