import { router } from 'expo-router';
import { View } from 'react-native';
import { AppText, Button, Screen } from '@/components/primitives';
import { useTheme } from '@/theme/ThemeProvider';

export default function Welcome() {
  const t = useTheme();
  return (
    <Screen contentStyle={{ flexGrow: 1, justifyContent: 'center' }}>
      <View style={{ gap: 12, alignItems: 'flex-start', paddingVertical: 48 }}>
        <View style={{ width: 56, height: 56, borderRadius: 16, backgroundColor: t.colors.accentFill, alignItems: 'center', justifyContent: 'center' }}>
          <AppText role="screenTitle" style={{ color: t.colors.onAccentFill }} accessibilityElementsHidden>
            P
          </AppText>
        </View>
        <AppText role="screenTitle">PERFECT</AppText>
        <AppText role="body" tone="secondary">
          Better communication. Deeper connection.
        </AppText>
      </View>
      <View style={{ gap: 12 }}>
        <Button label="Create an account" onPress={() => router.push('/sign-up')} />
        <Button label="I already have an account" variant="secondary" onPress={() => router.push('/sign-in')} />
        <AppText role="caption" tone="secondary" style={{ textAlign: 'center', marginTop: 8 }}>
          PERFECT is for adults aged 18 and over. You can use it on your own and invite a partner later.
        </AppText>
      </View>
    </Screen>
  );
}
