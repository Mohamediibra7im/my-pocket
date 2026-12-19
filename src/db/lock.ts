import * as LocalAuthentication from 'expo-local-authentication';
import Storage from 'expo-sqlite/kv-store';
import { Platform } from 'react-native';
import { defineStrings } from '../i18n/lang';

const s = defineStrings({
  en: {
    webOnly: 'Only on your phone.',
    noHardware: 'This phone has no fingerprint or face unlock.',
    notEnrolled: 'Add a fingerprint in Android settings first.',
    unlock: 'Unlock My Pocket',
    private: 'Your money stays private',
    notNow: 'Not now',
    confirm: 'Confirm it’s you to turn on the lock',
  },
  ar: {
    webOnly: 'على هاتفك فقط.',
    noHardware: 'هذا الهاتف لا يدعم البصمة أو فتح الوجه.',
    notEnrolled: 'أضف بصمة من إعدادات أندرويد أولًا.',
    unlock: 'افتح محفظتي',
    private: 'أموالك تبقى خاصة بك',
    notNow: 'ليس الآن',
    confirm: 'أكّد هويتك لتفعيل القفل',
  },
});

const LOCK = 'fingerprint-lock';

export const isLockOn = async () => Platform.OS !== 'web' && (await Storage.getItem(LOCK)) === '1';

/** Why the lock can't be turned on, or null if it can. */
export async function lockUnavailable(): Promise<string | null> {
  if (Platform.OS === 'web') return s.webOnly;
  if (!(await LocalAuthentication.hasHardwareAsync())) return s.noHardware;
  if (!(await LocalAuthentication.isEnrolledAsync())) return s.notEnrolled;
  return null;
}

/** Shows the system fingerprint prompt; true when it's you. */
export async function unlock(promptMessage = s.unlock) {
  const result = await LocalAuthentication.authenticateAsync({
    promptMessage,
    promptSubtitle: s.private,
    cancelLabel: s.notNow,
  });
  return result.success;
}

/** Turning it on needs a fingerprint first, so you can't lock yourself out by accident. */
export async function setLock(on: boolean) {
  if (on) {
    if (!(await unlock(s.confirm))) return false;
    await Storage.setItem(LOCK, '1');
  } else {
    await Storage.removeItem(LOCK);
  }
  return true;
}
