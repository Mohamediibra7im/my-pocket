import { Lexend_400Regular, Lexend_500Medium, Lexend_700Bold, useFonts } from '@expo-google-fonts/lexend';
import { Stack } from 'expo-router';
import { SQLiteProvider } from 'expo-sqlite';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { Platform } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { initializeDatabase } from '../db/schema';
import { useTheme } from '../theme';

/** A thin scrollbar in the app's colours for the browser preview (phones draw their own). */
function useWebScrollbar(thumb: string) {
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const style = document.createElement('style');
    style.textContent = `
      * { scrollbar-width: thin; scrollbar-color: ${thumb} transparent; }
      ::-webkit-scrollbar { width: 6px; height: 6px; }
      ::-webkit-scrollbar-track { background: transparent; }
      ::-webkit-scrollbar-thumb { background: ${thumb}; border-radius: 3px; }
    `;
    document.head.appendChild(style);
    return () => style.remove();
  }, [thumb]);
}

export default function RootLayout() {
  const [loaded] = useFonts({ Lexend_400Regular, Lexend_500Medium, Lexend_700Bold });
  const theme = useTheme();
  useWebScrollbar(theme.line);
  if (!loaded) return null;
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SQLiteProvider databaseName="mypocket.db" onInit={initializeDatabase}>
        <StatusBar style="light" />
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: theme.background } }}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="welcome" options={{ animation: 'fade' }} />
          <Stack.Screen
            name="add"
            options={{
              // formSheet is a native presentation; the browser preview gets a plain screen.
              presentation: Platform.OS === 'web' ? 'card' : 'formSheet',
              sheetAllowedDetents: [0.75],
              sheetGrabberVisible: true,
              sheetCornerRadius: 28,
            }}
          />
        </Stack>
      </SQLiteProvider>
    </GestureHandlerRootView>
  );
}
