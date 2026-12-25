import * as Application from 'expo-application';
import * as BackgroundTask from 'expo-background-task';
import * as Notifications from 'expo-notifications';
import Storage from 'expo-sqlite/kv-store';
import * as TaskManager from 'expo-task-manager';
import * as Updates from 'expo-updates';
import { Platform } from 'react-native';
import { common } from '../i18n/common';
import { defineStrings } from '../i18n/lang';

/** The website: it serves the latest APK and version.json ({ runtimeVersion, versionCode, apk }) describing it. */
export const SITE = 'https://my-pocket-eg.vercel.app';

const s = defineStrings({
  en: {
    channel: 'App updates',
    channelBody: 'When a new version of the app is out.',
    apkTitle: `A new version of ${common.appName} is out`,
    apkBody: 'Tap to download and install it.',
    otaTitle: `${common.appName} has an update`,
    otaBody: 'Tap to get it in Settings → App updates.',
  },
  ar: {
    channel: 'تحديثات التطبيق',
    channelBody: 'عند صدور نسخة جديدة من التطبيق.',
    apkTitle: `صدرت نسخة جديدة من ${common.appName}`,
    apkBody: 'اضغط لتنزيلها وتثبيتها.',
    otaTitle: `يوجد تحديث لـ${common.appName}`,
    otaBody: 'اضغط للحصول عليه من الإعدادات ← تحديثات التطبيق.',
  },
});

/**
 * What's newer than this install. 'apk': native changes, so a new APK from the site (the site's
 * runtime differs from ours, and its version isn't older: Android won't install that). 'ota': a code update EAS can deliver in place.
 */
export type AppUpdate = { kind: 'apk'; apk: string; id: string } | { kind: 'ota'; id: string } | null;

export async function findAppUpdate(): Promise<AppUpdate> {
  if (Platform.OS === 'web' || !Updates.isEnabled) return null;
  const latest = await fetch(`${SITE}/version.json`, { cache: 'no-store' })
    .then((r) => (r.ok ? (r.json() as Promise<{ runtimeVersion?: string; versionCode?: number; apk?: string }>) : null))
    .catch(() => null);
  // A phone can be ahead of the site: a build under test, before its release.
  const older = !!latest?.versionCode && latest.versionCode <= Number(Application.nativeBuildVersion);
  if (latest?.runtimeVersion && Updates.runtimeVersion && latest.runtimeVersion !== Updates.runtimeVersion && !older) {
    return { kind: 'apk', apk: latest.apk ?? `${SITE}/my-pocket.apk`, id: latest.runtimeVersion };
  }
  const result = await Updates.checkForUpdateAsync();
  if (!result.isAvailable) return null;
  const id = (result.manifest as { id?: string } | undefined)?.id ?? 'ota';
  return { kind: 'ota', id };
}

const NOTIFIED = 'update-notified';

/** Notifies once per new version (needs notifications allowed). Tapping opens App updates in Settings. */
export async function notifyAppUpdate() {
  const update = await findAppUpdate().catch(() => null);
  if (!update || (await Storage.getItem(NOTIFIED)) === update.id) return;
  if ((await Notifications.getPermissionsAsync()).status !== 'granted') return;
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('updates', {
      name: s.channel,
      description: s.channelBody,
      // Exported through `export *` from a types file, which eslint-plugin-import can't follow; TypeScript checks it.
      // eslint-disable-next-line import/namespace
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  }
  const apk = update.kind === 'apk';
  await Notifications.scheduleNotificationAsync({
    content: {
      title: apk ? s.apkTitle : s.otaTitle,
      body: apk ? s.apkBody : s.otaBody,
      data: { url: '/settings' },
    },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: 1, channelId: 'updates' },
  });
  await Storage.setItem(NOTIFIED, update.id);
}

const TASK = 'app-update-check';

// Defined at load (index.ts imports this file), so Android can run it while the app is closed.
TaskManager.defineTask(TASK, async () => {
  try {
    await notifyAppUpdate();
    return BackgroundTask.BackgroundTaskResult.Success;
  } catch {
    return BackgroundTask.BackgroundTaskResult.Failed;
  }
});

/** Asks Android to check for updates about twice a day, even when the app is closed. */
export async function registerUpdateCheck() {
  if (Platform.OS === 'web' || !Updates.isEnabled) return;
  try {
    if (!(await TaskManager.isTaskRegisteredAsync(TASK))) {
      await BackgroundTask.registerTaskAsync(TASK, { minimumInterval: 12 * 60 });
    }
  } catch {
    // No background task module (Expo Go): checks still happen when the app opens.
  }
}
