import { Lexend_400Regular, Lexend_500Medium, Lexend_700Bold, useFonts } from '@expo-google-fonts/lexend';
import { Stack } from 'expo-router';
import { SQLiteProvider } from 'expo-sqlite';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { initializeDatabase } from '../db/schema';
import { useTheme } from '../theme';

export default function RootLayout() {
  const [loaded] = useFonts({ Lexend_400Regular, Lexend_500Medium, Lexend_700Bold });
  const theme = useTheme();
  if (!loaded) return null;
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SQLiteProvider databaseName="mypocket.db" onInit={initializeDatabase}>
        <StatusBar style="auto" />
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: theme.background } }} />
      </SQLiteProvider>
    </GestureHandlerRootView>
  );
}
