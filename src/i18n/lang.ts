import { I18nManager, Platform } from 'react-native';

export type Lang = 'ar' | 'en';

const KEY = 'lang';

/**
 * Small settings read before the first frame, synchronously. Phones use the SQLite kv store;
 * the browser preview uses localStorage (the SQLite web worker isn't ready that early).
 * Anywhere neither loads (Jest), reads give null: English and dark.
 */
function kvStore(): typeof import('expo-sqlite/kv-store').default | null {
  try {
    // A lazy require, so Jest (no native SQLite) gets null instead of a crash at import.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('expo-sqlite/kv-store').default;
  } catch {
    return null;
  }
}

export function kvGet(key: string): string | null {
  try {
    return Platform.OS === 'web' ? localStorage.getItem(key) : (kvStore()?.getItemSync(key) ?? null);
  } catch {
    return null;
  }
}

export function kvSet(key: string, value: string | null) {
  try {
    if (Platform.OS === 'web') {
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, value);
    } else if (value === null) kvStore()?.removeItemSync(key);
    else kvStore()?.setItemSync(key, value);
  } catch {
    // Nowhere to keep it (Jest): it lasts until the app closes.
  }
}

function readLang(): Lang {
  try {
    return kvGet(KEY) === 'ar' ? 'ar' : 'en';
  } catch {
    return 'en';
  }
}

/**
 * The app's language, read once at start. Changing it restarts the app (setLang), so every
 * string, the layout direction, notifications and widgets switch together.
 */
export const lang: Lang = readLang();
export const isArabic = lang === 'ar';

/** Has the language ever been chosen? (The setup's first step asks.) */
export const langChosen = () => kvGet(KEY) != null;

/**
 * Picks this language's strings. Arabic must have exactly the shape English has,
 * so a missing or extra string is a type error.
 */
export function defineStrings<T>(d: { en: T; ar: NoInfer<T> }): T {
  return d[lang];
}

/** Saves the language and restarts into it, flipping the layout to right-to-left for Arabic. */
export async function setLang(next: Lang, restart = true) {
  kvSet(KEY, next);
  const rtl = next === 'ar';
  if (Platform.OS !== 'web') {
    I18nManager.allowRTL(rtl);
    I18nManager.forceRTL(rtl);
  }
  if (!restart || (next === lang && I18nManager.isRTL === rtl)) return;
  if (Platform.OS === 'web') return window.location.reload();
  const Updates = await import('expo-updates');
  await Updates.reloadAsync();
}

/** At start: make sure the layout direction matches the saved language (e.g. after a restore). */
export function syncDirection() {
  if (Platform.OS === 'web') {
    document.documentElement.dir = isArabic ? 'rtl' : 'ltr';
    document.documentElement.lang = lang;
    return;
  }
  // One restart at most: where the direction can't be forced (Expo Go) it would loop forever.
  const tried = kvGet('dir-fix') === '1';
  if (I18nManager.isRTL === isArabic) {
    if (tried) kvSet('dir-fix', null);
    return;
  }
  if (tried) return;
  kvSet('dir-fix', '1');
  setLang(lang);
}

/** For arrows and chevrons that point "forward" or "back": mirrored in Arabic. */
export const flipX = isArabic ? { transform: [{ scaleX: -1 as const }] } : undefined;
