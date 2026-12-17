import * as LocalAuthentication from 'expo-local-authentication';
import Storage from 'expo-sqlite/kv-store';
import { Platform } from 'react-native';

const LOCK = 'fingerprint-lock';

export const isLockOn = async () => Platform.OS !== 'web' && (await Storage.getItem(LOCK)) === '1';

/** Why the lock can't be turned on, or null if it can. */
export async function lockUnavailable(): Promise<string | null> {
  if (Platform.OS === 'web') return 'Only on your phone.';
  if (!(await LocalAuthentication.hasHardwareAsync())) return 'This phone has no fingerprint or face unlock.';
  if (!(await LocalAuthentication.isEnrolledAsync())) return 'Add a fingerprint in Android settings first.';
  return null;
}

/** Shows the system fingerprint prompt; true when it's you. */
export async function unlock(promptMessage = 'Unlock My Pocket') {
  const result = await LocalAuthentication.authenticateAsync({
    promptMessage,
    promptSubtitle: 'Your money stays private',
    cancelLabel: 'Not now',
  });
  return result.success;
}

/** Turning it on needs a fingerprint first, so you can't lock yourself out by accident. */
export async function setLock(on: boolean) {
  if (on) {
    if (!(await unlock('Confirm it’s you to turn on the lock'))) return false;
    await Storage.setItem(LOCK, '1');
  } else {
    await Storage.removeItem(LOCK);
  }
  return true;
}
