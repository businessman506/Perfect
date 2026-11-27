import { NativeTabs } from 'expo-router/unstable-native-tabs';
import { useBootstrap } from '@/features/home/useBootstrap';
import { useTheme } from '@/theme/ThemeProvider';

/**
 * The five approved destinations (spec 4.1). Native tab bar on each platform: the floating iOS
 * tab bar that minimises on scroll, and the Material navigation bar on Android. No sixth tab.
 */
export default function TabsLayout() {
  const t = useTheme();
  useBootstrap();
  return (
    <NativeTabs tintColor={t.colors.accentInk} minimizeBehavior="onScrollDown">
      <NativeTabs.Trigger name="home">
        <NativeTabs.Trigger.Label>Home</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'house', selected: 'house.fill' }} md="home" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="couple">
        <NativeTabs.Trigger.Label>My Couple</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'heart', selected: 'heart.fill' }} md="favorite" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="coach">
        <NativeTabs.Trigger.Label>Coach</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'bubble.left.and.bubble.right', selected: 'bubble.left.and.bubble.right.fill' }} md="forum" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="calendar">
        <NativeTabs.Trigger.Label>Calendar</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'calendar', selected: 'calendar' }} md="calendar_month" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="growth">
        <NativeTabs.Trigger.Label>Growth</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'leaf', selected: 'leaf.fill' }} md="spa" />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
