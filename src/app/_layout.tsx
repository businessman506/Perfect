import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { Component, useEffect, type ReactNode } from 'react';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppText, Button } from '@/components/primitives';
import { LockOverlay } from '@/components/LockOverlay';
import { configureNotificationHandling } from '@/features/notifications/service';
import { useSession } from '@/stores/session';
import { ThemeProvider, useTheme } from '@/theme/ThemeProvider';

void SplashScreen.preventAutoHideAsync().catch(() => undefined);
configureNotificationHandling();

/** Global error boundary: a crash in one screen shows a calm recovery view, never a blank app. */
class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  render() {
    if (this.state.error) return <Recovery onReset={() => this.setState({ error: null })} />;
    return this.props.children;
  }
}

function Recovery({ onReset }: { onReset: () => void }) {
  const t = useTheme();
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 16, backgroundColor: t.colors.canvas }}>
      <AppText role="sectionTitle">Something went wrong.</AppText>
      <AppText role="body" tone="secondary" style={{ textAlign: 'center' }}>
        Your saved data hasn’t changed. Try again, and if it keeps happening, restart the app.
      </AppText>
      <Button label="Try again" onPress={onReset} />
    </View>
  );
}

function RootNavigator() {
  const t = useTheme();
  const status = useSession((s) => s.status);
  const onboarding = useSession((s) => s.profile?.onboardingState);
  const init = useSession((s) => s.init);

  useEffect(() => {
    void init();
  }, [init]);

  useEffect(() => {
    if (status !== 'loading') void SplashScreen.hideAsync().catch(() => undefined);
  }, [status]);

  if (status === 'loading') return <View style={{ flex: 1, backgroundColor: t.colors.canvas }} />;

  const signedIn = status === 'signed_in';
  const onboarded = signedIn && onboarding === 'complete';

  return (
    <>
      <StatusBar style={t.scheme === 'dark' ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: t.colors.canvas } }}>
        <Stack.Protected guard={!signedIn}>
          <Stack.Screen name="(auth)" />
        </Stack.Protected>
        <Stack.Protected guard={signedIn && !onboarded}>
          <Stack.Screen name="onboarding" />
        </Stack.Protected>
        <Stack.Protected guard={onboarded}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="settings" options={{ presentation: 'modal' }} />
        </Stack.Protected>
        <Stack.Protected guard={signedIn}>
          <Stack.Screen name="invite/[token]" options={{ presentation: 'modal' }} />
        </Stack.Protected>
      </Stack>
      <LockOverlay />
    </>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <ErrorBoundary>
          <RootNavigator />
        </ErrorBoundary>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
