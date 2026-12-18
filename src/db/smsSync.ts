import type { SQLiteDatabase } from 'expo-sqlite';
import Storage from 'expo-sqlite/kv-store';
import { SmsReader } from '../../modules/sms-reader';
import { smsToItems } from '../core/smsImport';
import { addReviewItems, getCycleStart, getPlaceRules, getSources } from './repo';

const ON = 'sms-on';
const SINCE = 'sms-read-since';
const MONTH = 31 * 86_400_000;

/** False in Expo Go and on the web, where the SMS reader isn't part of the app. */
export const smsSupported = () => SmsReader !== null;

export async function isSmsOn() {
  return SmsReader !== null && SmsReader.hasPermission() && (await Storage.getItem(ON)) === '1';
}

/**
 * Asks Android for SMS permission, then reads messages from the start of this month
 * (or the last 31 days if there's no salary yet). True when it's on.
 */
export async function turnOnSms(db: SQLiteDatabase) {
  if (!SmsReader || !(await SmsReader.requestPermission())) return false;
  await Storage.setItem(ON, '1');
  if (!(await Storage.getItem(SINCE))) {
    const start = await getCycleStart(db);
    await Storage.setItem(SINCE, String(start ?? Date.now() - MONTH));
  }
  await syncSms(db);
  return true;
}

export const turnOffSms = () => Storage.removeItem(ON);

/** Reads new messages and adds the ones about your cards and wallets to review. Returns how many. */
export async function syncSms(db: SQLiteDatabase): Promise<number> {
  if (!(await isSmsOn())) return 0;
  const since = Number((await Storage.getItem(SINCE)) ?? 0);
  const messages = await SmsReader!.readSince(since, 300);
  if (messages.length === 0) return 0;
  const [sources, rules] = await Promise.all([getSources(db), getPlaceRules(db)]);
  const added = await addReviewItems(db, smsToItems(messages, sources, rules));
  await Storage.setItem(SINCE, String(Math.max(...messages.map((m) => m.date))));
  return added;
}

/** Reads this month again, after a card or wallet is added or changed. Handled messages stay handled. */
export async function rereadSms(db: SQLiteDatabase) {
  if (!(await isSmsOn())) return 0;
  const start = await getCycleStart(db);
  await Storage.setItem(SINCE, String(start ?? Date.now() - MONTH));
  return syncSms(db);
}
