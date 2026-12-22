import { Platform } from 'react-native';

export type Sms = { from: string | null; body: string | null; date: number };

type Native = {
  hasPermission(): boolean;
  /** Whether Android wakes the app when a message arrives. Missing in APKs from before 22 December 2026, which can't. */
  hearsNewMessages?(): boolean;
  requestPermission(): Promise<boolean>;
  readSince(sinceMs: number, limit: number): Promise<Sms[]>;
};

/**
 * The phone's SMS inbox (Android only). Null where the native part isn't in the app: on web,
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
