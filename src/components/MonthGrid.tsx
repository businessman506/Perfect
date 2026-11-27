import { Pressable, View } from 'react-native';
import { daysInMonth, formatYmd, monthTitle, spokenDay, today, weekdayOf, type LocalDay } from '@/lib/dates';
import { useTheme } from '@/theme/ThemeProvider';
import { AppText, IconButton, styles } from './primitives';

export interface DayDecoration {
  /** Filled background (for example a recorded period). */
  fill?: string;
  /** Dashed outline (for example an estimate). */
  outline?: string;
  /** Small dot under the number (for example an event). */
  dot?: string;
  /** Spoken description added to the day's accessibility label. */
  label?: string;
}

const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

/** Month grid shared by the Calendar and Cycle screens. Weeks start on Monday. */
export function MonthGrid({
  year,
  month,
  selected,
  onSelect,
  onChangeMonth,
  decorate,
}: {
  year: number;
  month: number;
  selected?: LocalDay;
  onSelect: (d: LocalDay) => void;
  onChangeMonth: (y: number, m: number) => void;
  decorate: (d: LocalDay) => DayDecoration | undefined;
}) {
  const t = useTheme();
  const first = formatYmd(year, month, 1);
  const lead = (weekdayOf(first) + 6) % 7; // Monday = 0
  const count = daysInMonth(year, month);
  const cells: (LocalDay | null)[] = [...Array<null>(lead).fill(null), ...Array.from({ length: count }, (_, i) => formatYmd(year, month, i + 1))];
  while (cells.length % 7) cells.push(null);
  const now = today();
  const shift = (n: number) => {
    const idx = year * 12 + (month - 1) + n;
    onChangeMonth(Math.floor(idx / 12), (idx % 12) + 1);
  };

  return (
    <View style={{ gap: 8 }}>
      <View style={styles.row}>
        <IconButton icon="chevron-back" label="Previous month" onPress={() => shift(-1)} />
        <AppText role="rowTitle" style={{ flex: 1, textAlign: 'center' }} accessibilityRole="header">
          {monthTitle(year, month)}
        </AppText>
        <IconButton icon="chevron-forward" label="Next month" onPress={() => shift(1)} />
      </View>
      <View style={{ flexDirection: 'row' }} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        {WEEKDAYS.map((w, i) => (
          <AppText key={i} role="caption" tone="secondary" style={{ flex: 1, textAlign: 'center' }}>
            {w}
          </AppText>
        ))}
      </View>
      {Array.from({ length: cells.length / 7 }, (_, r) => (
        <View key={r} style={{ flexDirection: 'row' }}>
          {cells.slice(r * 7, r * 7 + 7).map((d, i) => {
            if (!d) return <View key={i} style={{ flex: 1, height: 48 }} />;
            const deco = decorate(d);
            const isSel = d === selected;
            const isToday = d === now;
            return (
              <Pressable
                key={d}
                onPress={() => onSelect(d)}
                accessibilityRole="button"
                accessibilityState={{ selected: isSel }}
                accessibilityLabel={[spokenDay(d), isToday ? 'today' : '', deco?.label ?? ''].filter(Boolean).join(', ')}
                style={{ flex: 1, height: 48, alignItems: 'center', justifyContent: 'center' }}
              >
                <View
                  style={{
                    width: 38,
                    height: 38,
                    borderRadius: 19,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: isSel ? t.colors.accentFill : deco?.fill,
                    borderWidth: deco?.outline || isToday ? 1.5 : 0,
                    borderStyle: deco?.outline ? 'dashed' : 'solid',
                    borderColor: deco?.outline ?? t.colors.accentInk,
                  }}
                >
                  <AppText role="supporting" style={{ color: isSel ? t.colors.onAccentFill : t.colors.textPrimary, fontWeight: isToday ? '700' : '400' }}>
                    {Number(d.slice(8))}
                  </AppText>
                </View>
                {deco?.dot ? <View style={{ position: 'absolute', bottom: 2, width: 5, height: 5, borderRadius: 3, backgroundColor: deco.dot }} /> : null}
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}
