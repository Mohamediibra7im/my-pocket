import { Platform } from 'react-native';

/** `app`: not an SMS but a notification a bank's app showed; `from` is then the app's name. */
export type Sms = { from: string | null; body: string | null; date: number; app?: boolean };

type Native = {
  hasPermission(): boolean;
  /** Whether Android wakes the app when a message arrives. Missing in APKs from before 22 December 2026, which can't. */
  hearsNewMessages?(): boolean;
  requestPermission(): Promise<boolean>;
  readSince(sinceMs: number, limit: number): Promise<Sms[]>;
  // Notifications of bank apps. Missing in APKs from before 25 December 2026.
  /** Whether you gave My Pocket notification access in Android's settings. */
  readsApps?(): boolean;
  /** Opens that page in Android's settings: only you can turn it on or off. */
  openAppAccess?(): void;
  /** The apps on the phone that can be opened, by name. */
  launcherApps?(): Promise<{ id: string; label: string }[]>;
  /** The only apps whose notifications are kept; every other app's are dropped before anything reads them. */
  setApps?(ids: string[]): void;
  /** What those apps showed since the last `dropFromApps`, oldest first. */
  waitingFromApps?(): Promise<Sms[]>;
  /** Forgets the oldest `count` of them, once they're saved. */
  dropFromApps?(count: number): void;
};

/**
 * The phone's SMS inbox and its bank apps' notifications (Android only). Null where the native part isn't in the app: on web,
 * and inside Expo Go, which can't load modules of our own.
 */
function load(): Native | null {
  if (Platform.OS !== 'android') return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('expo-modules-core').requireNativeModule('SmsReader');
  } catch {
    return null;
  }
}

export const SmsReader = load();
