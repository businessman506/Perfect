/**
 * PERFECT design tokens. Single source of truth for colour, type, spacing, shape and motion.
 * Values come from the UI/UX Design Specification section 5. Only the five brand colours are
 * fixed by the brief; every other value is a spec proposal [R]. Never type a hex value in a
 * screen: add a token here instead (spec 14.2).
 */
export const brand = {
  warmCream: '#FFF8F0',
  burntOrange: '#F47721',
  deepCharcoal: '#202124',
  softBeige: '#F1E7DC',
  white: '#FFFFFF',
} as const;

export type ColorScheme = 'light' | 'dark';

export interface Palette {
  canvas: string;
  surface: string;
  surfaceRaised: string;
  textPrimary: string;
  textSecondary: string;
  /** Fill of main actions. Never used as text on light surfaces (2.7:1). */
  accentFill: string;
  /** Label colour on top of accentFill (charcoal, 5.8:1). */
  onAccentFill: string;
  /** Orange used as text, links and icons. */
  accentInk: string;
  accentCalm: string;
  accentOrbit: string;
  statusGood: string;
  statusCaution: string;
  statusCritical: string;
  borderStrong: string;
  hairline: string;
  cyclePeriod: string;
  cycleFertile: string;
  cycleLuteal: string;
  cycleNeutral: string;
  overlay: string;
}

export const palettes: Record<ColorScheme, Palette> = {
  light: {
    canvas: brand.warmCream,
    surface: brand.white,
    surfaceRaised: brand.softBeige,
    textPrimary: brand.deepCharcoal,
    textSecondary: '#5A534D',
    accentFill: brand.burntOrange,
    onAccentFill: brand.deepCharcoal,
    accentInk: '#A94400',
    accentCalm: '#1B6B6F',
    accentOrbit: '#4A4FB0',
    statusGood: '#1B7048',
    statusCaution: '#8A5A00',
    statusCritical: '#B3261E',
    borderStrong: '#8A7E83',
    hairline: 'rgba(138,126,131,0.28)',
    cyclePeriod: '#B03A62',
    cycleFertile: '#25727A',
    cycleLuteal: '#6B5BB5',
    cycleNeutral: '#6D6267',
    overlay: 'rgba(32,33,36,0.45)',
  },
  dark: {
    canvas: '#17120E',
    surface: '#211A15',
    surfaceRaised: '#2C231C',
    textPrimary: brand.warmCream,
    textSecondary: '#CDBFB2',
    accentFill: brand.burntOrange,
    onAccentFill: brand.deepCharcoal,
    accentInk: '#FF9A52',
    accentCalm: '#6FCBD0',
    accentOrbit: '#A9ADFF',
    statusGood: '#6FD3A0',
    statusCaution: '#F0B955',
    statusCritical: '#FF9A92',
    borderStrong: '#8F8378',
    hairline: 'rgba(143,131,120,0.35)',
    cyclePeriod: '#F27FA3',
    cycleFertile: '#6FC3CA',
    cycleLuteal: '#B7A9FF',
    cycleNeutral: '#A89CA2',
    overlay: 'rgba(0,0,0,0.6)',
  },
};

/** 4-point grid (spec 5.3). */
export const space = { xxs: 4, xs: 8, sm: 12, md: 16, lg: 24, xl: 32, xxl: 48 } as const;
export const screenMargin = 16;
export const radius = { sm: 8, md: 12, lg: 20, pill: 999 } as const;
/** Minimum hit area. 44pt iOS, 48dp Android (spec 5.3, 11). */
export const touchTarget = { ios: 44, android: 48 } as const;

export type TypeRole = 'screenTitle' | 'sectionTitle' | 'rowTitle' | 'body' | 'supporting' | 'caption';
/** Default sizes at the standard text size; they scale with the user's setting (spec 5.2). */
export const typeScale: Record<TypeRole, { ios: number; android: number; weight: '400' | '600' | '700'; lineHeight: number }> = {
  screenTitle: { ios: 34, android: 32, weight: '700', lineHeight: 1.2 },
  sectionTitle: { ios: 22, android: 22, weight: '700', lineHeight: 1.25 },
  rowTitle: { ios: 17, android: 16, weight: '600', lineHeight: 1.3 },
  body: { ios: 17, android: 16, weight: '400', lineHeight: 1.4 },
  supporting: { ios: 15, android: 14, weight: '400', lineHeight: 1.4 },
  caption: { ios: 13, android: 12, weight: '400', lineHeight: 1.35 },
};

/** Motion durations in ms (spec 5.5). */
export const motion = { state: 150, transition: 250, emphasis: 400 } as const;
