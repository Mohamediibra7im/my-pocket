// The app is dark only.

export const accountColors = {
  family: '#7B9BD1',
  daily: '#E8825A',
  personal: '#C795BF',
  growth: '#5DB5AE',
  savings: '#7CBE8E',
  buffer: '#EBB84A',
} as const;

const theme = {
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

/** For StyleSheet.create, where hooks can't run. Same values as the theme. */
export const statusColors = { danger: theme.danger, success: theme.success, warning: theme.warning, info: theme.info };

export const fonts = {
  regular: 'Lexend_400Regular',
  medium: 'Lexend_500Medium',
  bold: 'Lexend_700Bold',
};

export function useTheme() {
  return theme;
}
