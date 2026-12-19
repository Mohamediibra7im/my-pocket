import { Appearance, useColorScheme } from 'react-native';
import { isArabic, kvGet, kvSet } from './i18n/lang';

export const accountColors = {
  family: '#7B9BD1',
  daily: '#E8825A',
  personal: '#C795BF',
  growth: '#5DB5AE',
  savings: '#7CBE8E',
  buffer: '#EBB84A',
} as const;

const dark = {
  background: '#151311',
  card: '#201D1A',
  raised: '#2A2622',
  text: '#F3ECE2',
  muted: '#9A8F82',
  line: '#34302B',
  // Status colours: every state uses the colour that describes it, everywhere in the app.
  danger: '#E5735C', // delete, errors, over budget, overdue
  success: '#7CBE8E', // money in, paid, saved, all good
  warning: '#EBB84A', // needs attention soon: low, due today, not assigned yet, trial
  info: '#7B9BD1', // neutral information
};

// Warm paper, not white; status colours darkened so they read on it.
const light: typeof dark = {
  background: '#F5F0E8',
  card: '#FFFCF7',
  raised: '#ECE5DA',
  text: '#221F1C',
  muted: '#6E655B',
  line: '#E2D9CC',
  danger: '#C2533D',
  success: '#3E8A55',
  warning: '#A8771A',
  info: '#4A6DAA',
};

export type Theme = typeof dark & { dark: boolean };

/** For StyleSheet.create, where hooks can't run. Reads on both themes. */
export const statusColors = { danger: '#D8644D', success: dark.success, warning: dark.warning, info: dark.info };

/** Arabic uses Readex Pro: Lexend's Arabic companion, so both languages look alike. */
export const fonts = isArabic
  ? { regular: 'ReadexPro_400Regular', medium: 'ReadexPro_500Medium', bold: 'ReadexPro_700Bold' }
  : { regular: 'Lexend_400Regular', medium: 'Lexend_500Medium', bold: 'Lexend_700Bold' };

export type ThemeChoice = 'system' | 'light' | 'dark';
const KEY = 'theme';


export function getThemeChoice(): ThemeChoice {
  const saved = kvGet(KEY);
  return saved === 'light' || saved === 'dark' ? saved : 'system';
}

/** Applies a choice app-wide: useColorScheme (and so useTheme) follows it at once, no restart. */
export function setThemeChoice(choice: ThemeChoice, save = true) {
  if (save) kvSet(KEY, choice);
  try {
    Appearance.setColorScheme(choice === 'system' ? 'unspecified' : choice);
  } catch {
    // The browser preview has no override; it follows the system.
  }
}

const themes = { light: { ...light, dark: false }, dark: { ...dark, dark: true } } satisfies Record<string, Theme>;

export function useTheme(): Theme {
  return useColorScheme() === 'light' ? themes.light : themes.dark;
}

/** Outside React (widgets, the PDF): the theme as it is right now. */
export const currentTheme = (): Theme => (Appearance.getColorScheme() === 'light' ? themes.light : themes.dark);
