import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { useState } from 'react';
import { Platform, Pressable, View } from 'react-native';
import { formatDayLabel, formatYmd, isLocalDay, parseDay, type LocalDay } from '@/lib/dates';
import { useTheme } from '@/theme/ThemeProvider';
import { AppText, Button, TextField, styles } from './primitives';

/** Native date picker on each platform (spec 3: graphical on iOS, Material dialog on Android). */
export function DateField({
  label,
  value,
  onChange,
  maximumDate,
  minimumDate,
  optional,
  error,
}: {
  label: string;
  value?: LocalDay;
  onChange: (v: LocalDay | undefined) => void;
  maximumDate?: LocalDay;
  minimumDate?: LocalDay;
  optional?: boolean;
  error?: string;
}) {
  const t = useTheme();
  const [webText, setWebText] = useState(value ?? '');
  const toDate = (d: LocalDay) => {
    const p = parseDay(d);
    return new Date(p.y, p.m - 1, p.d, 12);
  };
  const fromDate = (d: Date) => formatYmd(d.getFullYear(), d.getMonth() + 1, d.getDate());
  const current = value ? toDate(value) : maximumDate ? toDate(maximumDate) : new Date();

  if (Platform.OS === 'web') {
    return (
      <TextField
        label={label}
        value={webText}
        placeholder="YYYY-MM-DD"
        error={error}
        onChangeText={(s) => {
          setWebText(s);
          onChange(isLocalDay(s) ? s : undefined);
        }}
      />
    );
  }

  return (
    <View style={{ gap: 6 }}>
      <AppText role="rowTitle">{label}</AppText>
      <View style={styles.rowBetween}>
        {Platform.OS === 'ios' && value ? (
          <DateTimePicker
            accessibilityLabel={label}
            value={current}
            mode="date"
            display="compact"
            maximumDate={maximumDate ? toDate(maximumDate) : undefined}
            minimumDate={minimumDate ? toDate(minimumDate) : undefined}
            accentColor={t.colors.accentFill}
            onChange={(_e, d) => d && onChange(fromDate(d))}
          />
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${label}: ${value ? formatDayLabel(value, undefined, { year: 'numeric' }) : 'not set'}`}
            onPress={() => {
              if (Platform.OS === 'ios') {
                onChange(fromDate(current));
                return;
              }
              DateTimePickerAndroid.open({
                value: current,
                mode: 'date',
                maximumDate: maximumDate ? toDate(maximumDate) : undefined,
                minimumDate: minimumDate ? toDate(minimumDate) : undefined,
                onChange: (e, d) => {
                  if (e.type === 'set' && d) onChange(fromDate(d));
                },
              });
            }}
            style={[styles.input, { minHeight: t.hitSlop, justifyContent: 'center', backgroundColor: t.colors.surfaceRaised, borderColor: error ? t.colors.statusCritical : t.colors.borderStrong, flex: 1 }]}
          >
            <AppText role="body" tone={value ? 'primary' : 'secondary'}>
              {value ? formatDayLabel(value, undefined, { year: 'numeric' }) : 'Choose a date'}
            </AppText>
          </Pressable>
        )}
        {optional && value ? <Button label="Clear" variant="ghost" onPress={() => onChange(undefined)} /> : null}
      </View>
      {error ? (
        <AppText role="caption" tone="critical" accessibilityRole="alert">
          {error}
        </AppText>
      ) : null}
    </View>
  );
}

/** Time of day as HH:MM. Wheel on iOS, Material dialog on Android. */
export function TimeField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const t = useTheme();
  const [h, m] = value.split(':').map(Number);
  const date = new Date(2026, 0, 1, h ?? 8, m ?? 0);
  const fmt = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  if (Platform.OS === 'web') return <TextField label={label} value={value} onChangeText={(s) => /^\d{2}:\d{2}$/.test(s) && onChange(s)} />;
  return (
    <View style={[styles.rowBetween, { minHeight: t.hitSlop }]}>
      <AppText role="body">{label}</AppText>
      {Platform.OS === 'ios' ? (
        <DateTimePicker accessibilityLabel={label} value={date} mode="time" display="compact" onChange={(_e, d) => d && onChange(fmt(d))} />
      ) : (
        <Button
          label={value}
          variant="secondary"
          accessibilityHint={`Change ${label}`}
          onPress={() =>
            DateTimePickerAndroid.open({ value: date, mode: 'time', onChange: (e, d) => e.type === 'set' && d && onChange(fmt(d)) })
          }
        />
      )}
    </View>
  );
}
