import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { Platform, useColorScheme } from 'react-native';
import { palettes, radius, space, typeScale, type ColorScheme, type Palette, type TypeRole } from './tokens';
import { usePreferences } from '@/stores/preferences';

export interface Theme {
  scheme: ColorScheme;
  colors: Palette;
  space: typeof space;
  radius: typeof radius;
  font: (role: TypeRole) => { fontSize: number; fontWeight: '400' | '600' | '700'; lineHeight: number };
  hitSlop: number;
}

function buildTheme(scheme: ColorScheme): Theme {
  const isIOS = Platform.OS === 'ios';
  return {
    scheme,
    colors: palettes[scheme],
    space,
    radius,
    font: (role) => {
      const t = typeScale[role];
      const size = isIOS ? t.ios : t.android;
      return { fontSize: size, fontWeight: t.weight, lineHeight: Math.round(size * t.lineHeight) };
    },
    hitSlop: isIOS ? 44 : 48,
  };
}

const ThemeContext = createContext<Theme>(buildTheme('light'));

export function ThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const appearance = usePreferences((s) => s.appearance);
  const scheme: ColorScheme = appearance === 'system' ? (system === 'dark' ? 'dark' : 'light') : appearance;
  const theme = useMemo(() => buildTheme(scheme), [scheme]);
  return <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>;
}

export function useTheme(): Theme {
  return useContext(ThemeContext);
}
