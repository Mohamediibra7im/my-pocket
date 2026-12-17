import { useColorScheme } from 'react-native';

export const accountColors = {
  family: '#2E4A6E',
  daily: '#D9663D',
  personal: '#A8739F',
  growth: '#3E8E8A',
  savings: '#5E9B6E',
  buffer: '#E0A526',
} as const;

const light = {
  background: '#F5EDE1',
  card: '#FBF6EE',
  text: '#2A2420',
  muted: '#8A7F72',
  line: '#E6DBCB',
};

const dark: typeof light = {
  background: '#1C1A18',
  card: '#26231F',
  text: '#F3ECE2',
  muted: '#A39889',
  line: '#3A352F',
};

export const fonts = {
  regular: 'Lexend_400Regular',
  medium: 'Lexend_500Medium',
  bold: 'Lexend_700Bold',
};

export function useTheme() {
  return useColorScheme() === 'dark' ? dark : light;
}
