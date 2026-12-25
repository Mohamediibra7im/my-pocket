import { Lexend_400Regular, Lexend_500Medium, Lexend_700Bold, useFonts } from '@expo-google-fonts/lexend';
import { ReadexPro_400Regular, ReadexPro_500Medium, ReadexPro_700Bold } from '@expo-google-fonts/readex-pro';
import * as Notifications from 'expo-notifications';
import { router, Stack } from 'expo-router';
import { SQLiteProvider, useSQLiteContext } from 'expo-sqlite';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { AppState, Platform, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { AccountsProvider, useAccounts } from '../db/accounts';
import { LockGate } from '../components/LockGate';
import { configureNotifications, rescheduleNotifications } from '../db/notifications';
import { chooseApps, hearNewSms, readsApps, syncSms } from '../db/smsSync';
import { refreshWidgets } from '../db/widgets';
import { notifyAppUpdate, registerUpdateCheck } from '../db/appUpdate';
import { DATABASE, initializeDatabase } from '../db/schema';
import { getThemeChoice, setThemeChoice, useTheme } from '../theme';
import { isArabic, syncDirection } from '../i18n/lang';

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
// Adding money, moving it and editing a movement get the whole screen, rising from the bottom.
const sheetOptions = {
  presentation: Platform.OS === 'web' ? ('card' as const) : ('fullScreenModal' as const),
  animation: Platform.OS === 'web' ? ('fade_from_bottom' as const) : ('slide_from_bottom' as const),
};

configureNotifications();
// Before the first frame: the saved theme and the language's text direction.
setThemeChoice(getThemeChoice(), false);
syncDirection();

/** A tapped notification opens its page. */
function openFrom(response: Notifications.NotificationResponse | null) {
  const url = response?.notification.request.content.data?.url;
  if (typeof url !== 'string') return;
  Notifications.clearLastNotificationResponse();
  router.push(url as never);
}

/**
 * Keeps scheduled notifications in step with your data: on start and whenever the app goes
 * to the background, so any change you made (a renewal paid, a day moved) is picked up.
 */
function NotificationBridge() {
  const db = useSQLiteContext();
  const { names, colors } = useAccounts();
  useEffect(() => {
    if (Platform.OS === 'web') return;
    rescheduleNotifications(db, names);
    syncSms(db);
    // A bank's app may have been installed since.
    if (readsApps()) chooseApps(db).catch(() => {});
    refreshWidgets(db, names, colors);
    registerUpdateCheck();
    notifyAppUpdate().catch(() => {});
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background') {
        rescheduleNotifications(db, names);
        refreshWidgets(db, names, colors);
      }
      // Back in the app: read any new bank messages.
      if (state === 'active') syncSms(db);
    });
    return () => sub.remove();
  }, [db, names, colors]);
  useEffect(() => {
    if (Platform.OS === 'web') return;
    hearNewSms().catch(() => {});
    openFrom(Notifications.getLastNotificationResponse());
    const sub = Notifications.addNotificationResponseReceivedListener(openFrom);
    return () => sub.remove();
  }, []);
  return null;
}

export default function RootLayout() {
  // Only the font the language uses (see fonts in theme.ts).
  const [loaded] = useFonts(
    isArabic
      ? { ReadexPro_400Regular, ReadexPro_500Medium, ReadexPro_700Bold }
      : { Lexend_400Regular, Lexend_500Medium, Lexend_700Bold },
  );
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  useWebStyles(theme.line, theme.muted);
  if (!loaded) return null;
  return (
    // Tablets and wide windows: the app stays a phone-width column in the middle, not stretched.
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: theme.background }}>
      <View style={styles.column}>
      <SQLiteProvider databaseName={DATABASE} onInit={initializeDatabase}>
        <AccountsProvider>
          <NotificationBridge />
          <StatusBar style={theme.dark ? 'light' : 'dark'} />
          <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: theme.background } }}>
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="welcome" options={{ animation: 'fade' }} />
            {['add', 'income', 'transfer', 'transaction/[id]'].map((name) => (
              <Stack.Screen key={name} name={name} options={sheetOptions} />
            ))}
          </Stack>
          <LockGate />
          {/* Android draws apps under the status bar: keep scrolled content from showing behind the clock. */}
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              height: insets.top,
              backgroundColor: theme.background,
            }}
          />
        </AccountsProvider>
      </SQLiteProvider>
      </View>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  column: { flex: 1, width: '100%', maxWidth: 560, alignSelf: 'center' },
});
