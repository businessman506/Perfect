import { Stack } from 'expo-router';
import { useTheme } from '@/theme/ThemeProvider';

/** Each tab keeps its own stack (spec 4.2 rule 1). */
export default function TabStack() {
  const t = useTheme();
  return (
    <Stack
      screenOptions={{
        headerTintColor: t.colors.accentInk,
        headerStyle: { backgroundColor: t.colors.canvas },
        headerTitleStyle: { color: t.colors.textPrimary },
        headerShadowVisible: false,
        contentStyle: { backgroundColor: t.colors.canvas },
        headerBackButtonDisplayMode: 'minimal',
      }}
    >
      <Stack.Screen name="index" options={{ headerShown: false }} />
    </Stack>
  );
}
