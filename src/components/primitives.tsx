/**
 * Shared UI primitives. Every screen builds from these so there is one visual system (spec 6).
 * All controls meet the touch-target minimum, expose a role, name and state to screen readers,
 * and scale with the system text size.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useState, type ComponentProps, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { config } from '@/lib/config';
import { useTheme } from '@/theme/ThemeProvider';
import type { TypeRole } from '@/theme/tokens';

export type IconName = ComponentProps<typeof Ionicons>['name'];

// ---------------------------------------------------------------------------------------------
// Text
// ---------------------------------------------------------------------------------------------
type Tone = 'primary' | 'secondary' | 'accent' | 'critical' | 'good' | 'caution' | 'calm';

export function AppText({
  role = 'body',
  tone = 'primary',
  style,
  children,
  ...rest
}: { role?: TypeRole; tone?: Tone; style?: StyleProp<TextStyle>; children: ReactNode } & Omit<ComponentProps<typeof Text>, 'style' | 'role'>) {
  const t = useTheme();
  const color = {
    primary: t.colors.textPrimary,
    secondary: t.colors.textSecondary,
    accent: t.colors.accentInk,
    critical: t.colors.statusCritical,
    good: t.colors.statusGood,
    caution: t.colors.statusCaution,
    calm: t.colors.accentCalm,
  }[tone];
  return (
    <Text
      accessibilityRole={role === 'screenTitle' || role === 'sectionTitle' ? 'header' : undefined}
      style={[t.font(role), { color }, style]}
      {...rest}
    >
      {children}
    </Text>
  );
}

export function Icon({ name, size = 22, color, label }: { name: IconName; size?: number; color?: string; label?: string }) {
  const t = useTheme();
  return (
    <Ionicons
      name={name}
      size={size}
      color={color ?? t.colors.textPrimary}
      accessibilityElementsHidden={!label}
      importantForAccessibility={label ? 'yes' : 'no-hide-descendants'}
      accessibilityLabel={label}
    />
  );
}

// ---------------------------------------------------------------------------------------------
// Screen
// ---------------------------------------------------------------------------------------------
export function Screen({
  children,
  scroll = true,
  title,
  subtitle,
  headerRight,
  contentStyle,
}: {
  children: ReactNode;
  scroll?: boolean;
  title?: string;
  subtitle?: string;
  headerRight?: ReactNode;
  contentStyle?: StyleProp<ViewStyle>;
}) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const header = title ? (
    <View style={styles.headerRow}>
      <View style={{ flex: 1 }}>
        <AppText role="screenTitle">{title}</AppText>
        {subtitle ? (
          <AppText role="supporting" tone="secondary" style={{ marginTop: 4 }}>
            {subtitle}
          </AppText>
        ) : null}
      </View>
      {headerRight}
    </View>
  ) : null;
  const body = (
    <>
      {config.isPreviewMode ? <PreviewBanner /> : null}
      {header}
      {children}
    </>
  );
  const padding = { paddingHorizontal: 16, paddingTop: 12, paddingBottom: insets.bottom + 96, gap: 16 };
  if (!scroll) return <View style={[{ flex: 1, backgroundColor: t.colors.canvas }, padding, contentStyle]}>{body}</View>;
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: t.colors.canvas }}
      contentContainerStyle={[padding, contentStyle]}
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
    >
      {body}
    </ScrollView>
  );
}

export function PreviewBanner() {
  const t = useTheme();
  return (
    <View
      accessibilityRole="summary"
      style={[styles.banner, { backgroundColor: t.colors.surfaceRaised, borderColor: t.colors.hairline }]}
    >
      <Icon name="phone-portrait-outline" size={18} color={t.colors.statusCaution} />
      <AppText role="caption" tone="secondary" style={{ flex: 1 }}>
        Preview mode. Your data stays on this device and nothing syncs. Partner invitations and Coach need the PERFECT server.
      </AppText>
    </View>
  );
}

// ---------------------------------------------------------------------------------------------
// Buttons
// ---------------------------------------------------------------------------------------------
type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'destructive';

export function Button({
  label,
  onPress,
  variant = 'primary',
  disabled,
  loading,
  icon,
  accessibilityHint,
  style,
}: {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  disabled?: boolean;
  loading?: boolean;
  icon?: IconName;
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const t = useTheme();
  const palette = {
    primary: { bg: t.colors.accentFill, fg: t.colors.onAccentFill, border: t.colors.accentFill },
    secondary: { bg: t.colors.surfaceRaised, fg: t.colors.textPrimary, border: t.colors.surfaceRaised },
    ghost: { bg: 'transparent', fg: t.colors.accentInk, border: 'transparent' },
    destructive: { bg: 'transparent', fg: t.colors.statusCritical, border: t.colors.statusCritical },
  }[variant];
  const inactive = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: !!inactive, busy: !!loading }}
      disabled={inactive}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: palette.bg, borderColor: palette.border, opacity: inactive ? 0.5 : pressed ? 0.8 : 1, minHeight: t.hitSlop },
        style,
      ]}
    >
      {loading ? <ActivityIndicator color={palette.fg} /> : icon ? <Icon name={icon} size={20} color={palette.fg} /> : null}
      <AppText role="rowTitle" style={{ color: palette.fg }}>
        {label}
      </AppText>
    </Pressable>
  );
}

export function IconButton({ icon, label, onPress, color }: { icon: IconName; label: string; onPress: () => void; color?: string }) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={8}
      style={({ pressed }) => [styles.iconButton, { minWidth: t.hitSlop, minHeight: t.hitSlop, opacity: pressed ? 0.6 : 1 }]}
    >
      <Icon name={icon} color={color ?? t.colors.accentInk} />
    </Pressable>
  );
}

// ---------------------------------------------------------------------------------------------
// Cards and rows
// ---------------------------------------------------------------------------------------------
export function Card({ children, style, onPress, accessibilityLabel }: { children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void; accessibilityLabel?: string }) {
  const t = useTheme();
  const base = [styles.card, { backgroundColor: t.colors.surface, borderColor: t.colors.hairline }, style];
  if (!onPress) return <View style={base}>{children}</View>;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel} onPress={onPress} style={({ pressed }) => [...base, { opacity: pressed ? 0.85 : 1 }]}>
      {children}
    </Pressable>
  );
}

/** C1 Today card: one title, one or two lines of text, at most one action. */
export function TodayCard({ eyebrow, title, body, actionLabel, onAction, icon, badge }: {
  eyebrow: string;
  title: string;
  body?: string;
  actionLabel?: string;
  onAction?: () => void;
  icon?: IconName;
  badge?: string;
}) {
  const t = useTheme();
  return (
    <Card onPress={onAction} accessibilityLabel={`${eyebrow}. ${title}. ${body ?? ''}`}>
      <View style={styles.rowBetween}>
        <View style={styles.row}>
          {icon ? <Icon name={icon} size={18} color={t.colors.accentInk} /> : null}
          <AppText role="caption" tone="secondary">
            {eyebrow}
          </AppText>
        </View>
        {badge ? <EstimateLabel text={badge} /> : null}
      </View>
      <AppText role="sectionTitle" numberOfLines={2}>
        {title}
      </AppText>
      {body ? (
        <AppText role="supporting" tone="secondary" numberOfLines={2}>
          {body}
        </AppText>
      ) : null}
      {actionLabel && onAction ? (
        <AppText role="rowTitle" tone="accent">
          {actionLabel}
        </AppText>
      ) : null}
    </Card>
  );
}

export function Section({ title, children, footer, action }: { title?: string; children: ReactNode; footer?: string; action?: ReactNode }) {
  const t = useTheme();
  return (
    <View style={{ gap: 8 }}>
      {title || action ? (
        <View style={styles.rowBetween}>
          {title ? (
            <AppText role="caption" tone="secondary" style={{ textTransform: 'uppercase', letterSpacing: 0.6 }} accessibilityRole="header">
              {title}
            </AppText>
          ) : (
            <View />
          )}
          {action}
        </View>
      ) : null}
      <View style={[styles.group, { backgroundColor: t.colors.surface, borderColor: t.colors.hairline }]}>{children}</View>
      {footer ? (
        <AppText role="caption" tone="secondary">
          {footer}
        </AppText>
      ) : null}
    </View>
  );
}

export function ListRow({
  title,
  subtitle,
  value,
  icon,
  onPress,
  destructive,
  accessory,
}: {
  title: string;
  subtitle?: string;
  value?: string;
  icon?: IconName;
  onPress?: () => void;
  destructive?: boolean;
  accessory?: ReactNode;
}) {
  const t = useTheme();
  const content = (
    <View style={[styles.listRow, { minHeight: t.hitSlop + 8, borderBottomColor: t.colors.hairline }]}>
      {icon ? <Icon name={icon} size={20} color={destructive ? t.colors.statusCritical : t.colors.accentInk} /> : null}
      <View style={{ flex: 1, gap: 2 }}>
        <AppText role="body" tone={destructive ? 'critical' : 'primary'}>
          {title}
        </AppText>
        {subtitle ? (
          <AppText role="supporting" tone="secondary">
            {subtitle}
          </AppText>
        ) : null}
      </View>
      {value ? (
        <AppText role="supporting" tone="secondary" style={{ maxWidth: '45%', textAlign: 'right' }}>
          {value}
        </AppText>
      ) : null}
      {accessory}
      {onPress && !accessory ? <Icon name="chevron-forward" size={18} color={t.colors.textSecondary} /> : null}
    </View>
  );
  if (!onPress) return content;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={[title, value, subtitle].filter(Boolean).join(', ')} onPress={onPress}>
      {({ pressed }) => <View style={{ opacity: pressed ? 0.7 : 1 }}>{content}</View>}
    </Pressable>
  );
}

export function ToggleRow({ title, subtitle, value, onChange, disabled }: { title: string; subtitle?: string; value: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  const t = useTheme();
  return (
    <View style={[styles.listRow, { minHeight: t.hitSlop + 8, borderBottomColor: t.colors.hairline }]}>
      <View style={{ flex: 1, gap: 2 }}>
        <AppText role="body">{title}</AppText>
        {subtitle ? (
          <AppText role="supporting" tone="secondary">
            {subtitle}
          </AppText>
        ) : null}
      </View>
      <Switch
        accessibilityLabel={title}
        accessibilityHint={subtitle}
        value={value}
        onValueChange={onChange}
        disabled={disabled}
        trackColor={{ true: t.colors.accentFill, false: t.colors.surfaceRaised }}
        thumbColor={Platform.OS === 'android' ? t.colors.surface : undefined}
        ios_backgroundColor={t.colors.surfaceRaised}
      />
    </View>
  );
}

// ---------------------------------------------------------------------------------------------
// Inputs
// ---------------------------------------------------------------------------------------------
export function TextField({
  label,
  helper,
  error,
  maxLength,
  value,
  style,
  ...rest
}: { label: string; helper?: string; error?: string; value: string } & TextInputProps) {
  const t = useTheme();
  return (
    <View style={{ gap: 6 }}>
      <AppText role="rowTitle" nativeID={`label-${label}`}>
        {label}
      </AppText>
      <TextInput
        accessibilityLabel={label}
        accessibilityHint={helper}
        value={value}
        maxLength={maxLength}
        placeholderTextColor={t.colors.textSecondary}
        style={[
          t.font('body'),
          styles.input,
          { color: t.colors.textPrimary, backgroundColor: t.colors.surfaceRaised, borderColor: error ? t.colors.statusCritical : t.colors.borderStrong, minHeight: t.hitSlop },
          rest.multiline ? { minHeight: 96, textAlignVertical: 'top' } : null,
          style,
        ]}
        {...rest}
      />
      <View style={styles.rowBetween}>
        {error ? (
          <AppText role="caption" tone="critical" accessibilityLiveRegion="polite" accessibilityRole="alert" style={{ flex: 1 }}>
            {error}
          </AppText>
        ) : helper ? (
          <AppText role="caption" tone="secondary" style={{ flex: 1 }}>
            {helper}
          </AppText>
        ) : (
          <View />
        )}
        {maxLength ? (
          <AppText role="caption" tone={value.length >= maxLength * 0.9 ? 'caution' : 'secondary'}>
            {value.length} / {maxLength}
          </AppText>
        ) : null}
      </View>
    </View>
  );
}

/** C13 segmented control. Two or three segments, labels up to 12 characters. */
export function Segmented<T extends string>({ options, value, onChange, label }: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void; label: string }) {
  const t = useTheme();
  return (
    <View accessibilityRole="tablist" accessibilityLabel={label} style={[styles.segmented, { backgroundColor: t.colors.surfaceRaised }]}>
      {options.map((o) => {
        const selected = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            accessibilityLabel={o.label}
            onPress={() => onChange(o.value)}
            style={[styles.segment, { minHeight: t.hitSlop - 8, backgroundColor: selected ? t.colors.surface : 'transparent', borderColor: selected ? t.colors.hairline : 'transparent' }]}
          >
            <AppText role="rowTitle" tone={selected ? 'primary' : 'secondary'}>
              {o.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Chip({ label, selected, onPress, icon }: { label: string; selected?: boolean; onPress?: () => void; icon?: IconName }) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : 'text'}
      accessibilityState={onPress ? { selected: !!selected } : undefined}
      accessibilityLabel={label}
      onPress={onPress}
      style={[
        styles.chip,
        {
          minHeight: t.hitSlop - 8,
          backgroundColor: selected ? t.colors.accentFill : t.colors.surfaceRaised,
          borderColor: selected ? t.colors.onAccentFill : t.colors.hairline,
        },
      ]}
    >
      {icon ? <Icon name={icon} size={16} color={selected ? t.colors.onAccentFill : t.colors.textPrimary} /> : null}
      <AppText role="supporting" style={{ color: selected ? t.colors.onAccentFill : t.colors.textPrimary }}>
        {label}
      </AppText>
      {selected ? <Icon name="checkmark" size={14} color={t.colors.onAccentFill} /> : null}
    </Pressable>
  );
}

export function ChipGroup<T extends string>({ options, selected, onToggle, label }: { options: { value: T; label: string }[]; selected: T[]; onToggle: (v: T) => void; label: string }) {
  return (
    <View accessibilityLabel={label} style={styles.wrap}>
      {options.map((o) => (
        <Chip key={o.value} label={o.label} selected={selected.includes(o.value)} onPress={() => onToggle(o.value)} />
      ))}
    </View>
  );
}

// ---------------------------------------------------------------------------------------------
// Status, privacy and state views
// ---------------------------------------------------------------------------------------------
/** C3 estimate label. Always says "Estimated". */
export function EstimateLabel({ text = 'Estimated' }: { text?: string }) {
  const t = useTheme();
  return (
    <View style={styles.row} accessibilityLabel={text}>
      <View style={[styles.dot, { borderColor: t.colors.cycleNeutral }]} />
      <AppText role="caption" tone="secondary">
        {text}
      </AppText>
    </View>
  );
}

/** C2 source chip. */
export function SourceChip({ text }: { text: string }) {
  const t = useTheme();
  return (
    <View style={[styles.sourceChip, { backgroundColor: t.colors.surfaceRaised }]} accessibilityLabel={`Source: ${text}`}>
      <AppText role="caption" tone="secondary">
        {text}
      </AppText>
    </View>
  );
}

/** Visibility indicator (spec 9.1): glyph plus text, never colour alone. */
export function VisibilityIndicator({ kind, name }: { kind: 'only_you' | 'device_only' | 'shared'; name?: string }) {
  const t = useTheme();
  const map = {
    only_you: { icon: 'lock-closed-outline' as IconName, text: 'Only you' },
    device_only: { icon: 'phone-portrait-outline' as IconName, text: 'On this device only' },
    shared: { icon: 'people-outline' as IconName, text: name ? `Shared with ${name}` : 'Shared with your partner' },
  }[kind];
  return (
    <View style={styles.row} accessibilityLabel={map.text}>
      <Icon name={map.icon} size={16} color={t.colors.textSecondary} />
      <AppText role="caption" tone="secondary">
        {map.text}
      </AppText>
    </View>
  );
}

export function Notice({ tone = 'info', title, body, actionLabel, onAction }: { tone?: 'info' | 'caution' | 'good'; title: string; body?: string; actionLabel?: string; onAction?: () => void }) {
  const t = useTheme();
  const color = tone === 'caution' ? t.colors.statusCaution : tone === 'good' ? t.colors.statusGood : t.colors.accentCalm;
  const icon: IconName = tone === 'caution' ? 'alert-circle-outline' : tone === 'good' ? 'checkmark-circle-outline' : 'information-circle-outline';
  return (
    <View style={[styles.notice, { backgroundColor: t.colors.surface, borderColor: color }]} accessibilityRole="summary">
      <Icon name={icon} color={color} />
      <View style={{ flex: 1, gap: 4 }}>
        <AppText role="rowTitle">{title}</AppText>
        {body ? (
          <AppText role="supporting" tone="secondary">
            {body}
          </AppText>
        ) : null}
        {actionLabel && onAction ? <Button label={actionLabel} variant="ghost" onPress={onAction} style={{ alignSelf: 'flex-start', paddingHorizontal: 0 }} /> : null}
      </View>
    </View>
  );
}

export function EmptyState({ icon = 'leaf-outline', title, body, actionLabel, onAction }: { icon?: IconName; title: string; body?: string; actionLabel?: string; onAction?: () => void }) {
  const t = useTheme();
  return (
    <Card style={{ alignItems: 'center', paddingVertical: 28 }}>
      <Icon name={icon} size={32} color={t.colors.accentInk} />
      <AppText role="rowTitle" style={{ textAlign: 'center' }}>
        {title}
      </AppText>
      {body ? (
        <AppText role="supporting" tone="secondary" style={{ textAlign: 'center' }}>
          {body}
        </AppText>
      ) : null}
      {actionLabel && onAction ? <Button label={actionLabel} onPress={onAction} variant="secondary" /> : null}
    </Card>
  );
}

/** Shows nothing for the first 300 ms, then placeholders (spec 10). */
export function LoadingState({ lines = 3 }: { lines?: number }) {
  const t = useTheme();
  const [show, setShow] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setShow(true), 300);
    return () => clearTimeout(id);
  }, []);
  if (!show) return null;
  return (
    <View accessibilityRole="progressbar" accessibilityLabel="Loading" style={{ gap: 10 }}>
      {Array.from({ length: lines }, (_, i) => (
        <View key={i} style={{ height: 56, borderRadius: 12, backgroundColor: t.colors.surfaceRaised, opacity: 0.7 }} />
      ))}
    </View>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return <Notice tone="caution" title={message} actionLabel={onRetry ? 'Try again' : undefined} onAction={onRetry} />;
}

export function Divider() {
  const t = useTheme();
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: t.colors.hairline }} />;
}

export const styles = StyleSheet.create({
  headerRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  banner: { flexDirection: 'row', gap: 8, alignItems: 'center', padding: 12, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth },
  button: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 20, paddingVertical: 12, borderRadius: 999, borderWidth: 1.5 },
  iconButton: { alignItems: 'center', justifyContent: 'center' },
  card: { borderRadius: 20, padding: 16, gap: 8, borderWidth: StyleSheet.hairlineWidth },
  group: { borderRadius: 16, paddingHorizontal: 16, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  listRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  input: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10 },
  segmented: { flexDirection: 'row', borderRadius: 12, padding: 4, gap: 4 },
  segment: { flex: 1, alignItems: 'center', justifyContent: 'center', borderRadius: 9, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 8 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1 },
  dot: { width: 8, height: 8, borderRadius: 4, borderWidth: 1.5 },
  sourceChip: { alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8 },
  notice: { flexDirection: 'row', gap: 12, padding: 14, borderRadius: 16, borderWidth: 1 },
});
