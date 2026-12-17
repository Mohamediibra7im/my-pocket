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
  danger: '#E5735C',
};

export const fonts = {
  regular: 'Lexend_400Regular',
  medium: 'Lexend_500Medium',
  bold: 'Lexend_700Bold',
};

export function useTheme() {
  return theme;
}
