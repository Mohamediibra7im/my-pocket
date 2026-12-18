import type { SQLiteDatabase } from 'expo-sqlite';
import Storage from 'expo-sqlite/kv-store';
import { Platform } from 'react-native';
import type { AccountKey } from '../core/budget';
import { widgetSummary } from '../core/widgetSummary';
import { getHomeData } from './useBalances';

/**
 * Saves what the home screen widgets show and asks Android to redraw them. Called when the app
 * starts and when it goes to the background, so the widgets match what you just did.
 * Does nothing where the widget module isn't in the app (web, Expo Go).
 */
export async function refreshWidgets(
  db: SQLiteDatabase,
  names: Record<AccountKey, string>,
  colors: Record<AccountKey, string>,
) {
  if (Platform.OS !== 'android') return;
  try {
    const summary = widgetSummary(await getHomeData(db), names, colors);
    const { SUMMARY_KEY, WIDGETS, renderPocketWidget } = await import('../widgets/taskHandler');
    await Storage.setItem(SUMMARY_KEY, JSON.stringify(summary));
    const { requestWidgetUpdate } = await import('react-native-android-widget');
    for (const name of Object.values(WIDGETS)) {
      await requestWidgetUpdate({
        widgetName: name,
        renderWidget: (info) => renderPocketWidget(name, summary, info.width),
        widgetNotFound: () => {},
      });
    }
  } catch {
    // No widget module (Expo Go) or no widget placed: nothing to update.
  }
}
