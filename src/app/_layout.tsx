import { Lexend_400Regular, Lexend_500Medium, Lexend_700Bold, useFonts } from '@expo-google-fonts/lexend';
import { Stack } from 'expo-router';
import { SQLiteProvider } from 'expo-sqlite';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { Platform } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { AccountsProvider } from '../db/accounts';
import { initializeDatabase } from '../db/schema';
import { useTheme } from '../theme';

/**
 * Browser-preview polish (phones draw their own): a thin scrollbar in the app's colours,
 * and no default yellow/blue focus outline on fields; a focused field gets a soft border instead.
 */
function useWebStyles(thumb: string, focus: string) {
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const style = document.createElement('style');
    style.textContent = `
      * { scrollbar-width: thin; scrollbar-color: ${thumb} transparent; }
      ::-webkit-scrollbar { width: 6px; height: 6px; }
      ::-webkit-scrollbar-track { background: transparent; }
      ::-webkit-scrollbar-thumb { background: ${thumb}; border-radius: 3px; }
      input, textarea { outline: none !important; caret-color: ${focus}; }
      input:focus-visible, textarea:focus-visible { border-color: ${focus} !important; }
      [role="button"]:focus-visible, [role="tab"]:focus-visible { outline: 2px solid ${focus}; outline-offset: 2px; }
    `;
    document.head.appendChild(style);
    return () => style.remove();
  }, [thumb, focus]);
}

// Small screens (add, move money, a movement's details) open as a sheet on phones.
// formSheet is a native presentation; the browser preview gets a plain screen.
const sheetOptions = {
  presentation: Platform.OS === 'web' ? ('card' as const) : ('formSheet' as const),
  // On web there is no native sheet, so the screen rises from the bottom instead of sliding in sideways.
  animation: Platform.OS === 'web' ? ('fade_from_bottom' as const) : undefined,
  sheetAllowedDetents: [0.85],
  sheetGrabberVisible: true,
  sheetCornerRadius: 28,
};

export default function RootLayout() {
  const [loaded] = useFonts({ Lexend_400Regular, Lexend_500Medium, Lexend_700Bold });
  const theme = useTheme();
  useWebStyles(theme.line, theme.muted);
  if (!loaded) return null;
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SQLiteProvider databaseName="mypocket.db" onInit={initializeDatabase}>
        <AccountsProvider>
          <StatusBar style="light" />
          <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: theme.background } }}>
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="welcome" options={{ animation: 'fade' }} />
            {['add', 'income', 'transfer', 'transaction/[id]'].map((name) => (
              <Stack.Screen key={name} name={name} options={sheetOptions} />
            ))}
          </Stack>
        </AccountsProvider>
      </SQLiteProvider>
    </GestureHandlerRootView>
  );
}
