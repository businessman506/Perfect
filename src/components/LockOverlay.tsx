import * as LocalAuthentication from 'expo-local-authentication';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import { usePreferences } from '@/stores/preferences';
import { backend } from '@/services';
import { useTheme } from '@/theme/ThemeProvider';
import { AppText, Button, Icon } from './primitives';

const LOCK_AFTER_MS = 60_000; // spec 9.4 [R]

/**
 * C17 lock overlay. Covers the app in the app switcher (always) and after one minute in the
 * background when app lock is on, so no card text is visible until the person unlocks.
 */
export function LockOverlay() {
  const t = useTheme();
  const lockEnabled = usePreferences((s) => s.appLockEnabled);
  const [covered, setCovered] = useState(false);
  const [locked, setLocked] = useState(false);
  const backgroundedAt = useRef<number | null>(null);

  const unlock = useCallback(async () => {
    const res = await LocalAuthentication.authenticateAsync({ promptMessage: 'Unlock PERFECT', disableDeviceFallback: false });
    if (res.success) setLocked(false);
  }, []);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        setCovered(false);
        if (lockEnabled && backgroundedAt.current && Date.now() - backgroundedAt.current > LOCK_AFTER_MS) {
          setLocked(true);
          void unlock();
        }
        backgroundedAt.current = null;
      } else {
        setCovered(true);
        if (state === 'background') backgroundedAt.current = Date.now();
      }
    });
    return () => sub.remove();
  }, [lockEnabled, unlock]);

  if (!covered && !locked) return null;
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: t.colors.canvas, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 32 }]} accessibilityViewIsModal>
      <Icon name="lock-closed" size={40} color={t.colors.accentInk} />
      <AppText role="sectionTitle">PERFECT is locked.</AppText>
      {locked ? (
        <>
          <Button label="Unlock" onPress={unlock} />
          <Button label="Sign out" variant="ghost" onPress={() => void backend().signOut().then(() => setLocked(false))} />
        </>
      ) : null}
    </View>
  );
}
