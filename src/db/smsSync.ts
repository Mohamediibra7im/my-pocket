import type { SQLiteDatabase } from 'expo-sqlite';
import Storage from 'expo-sqlite/kv-store';
import { SmsReader } from '../../modules/sms-reader';
import { smsToItems } from '../core/smsImport';
import { addReviewItems, getCycleStart, getPlaceRules, getSources, removeDuplicateReviews } from './repo';

const ON = 'sms-on';
const SINCE = 'sms-read-since';
const MONTH = 31 * 86_400_000;
const PARSER = 'sms-parser';
/** Raise when the parser learns new formats: messages already passed over are read once more. */
const PARSER_VERSION = '2';
const BATCH = 300;

/** Where reading starts: this cycle's start, but never less than the last 31 days. */
async function readFrom(db: SQLiteDatabase) {
  const start = await getCycleStart(db);
  return Math.min(start ?? Date.now(), Date.now() - MONTH);
}

/** False in Expo Go and on the web, where the SMS reader isn't part of the app. */
export const smsSupported = () => SmsReader !== null;

export async function isSmsOn() {
  return SmsReader !== null && SmsReader.hasPermission() && (await Storage.getItem(ON)) === '1';
}

/** Asks Android for SMS permission, then reads this month's messages (at least 31 days). True when it's on. */
export async function turnOnSms(db: SQLiteDatabase) {
  if (!SmsReader || !(await SmsReader.requestPermission())) return false;
  await Storage.setItem(ON, '1');
  if (!(await Storage.getItem(SINCE))) await Storage.setItem(SINCE, String(await readFrom(db)));
  await syncSms(db);
  return true;
}

export const turnOffSms = () => Storage.removeItem(ON);

/** Reads new messages and adds the ones about your cards and wallets to review. Returns how many. */
export async function syncSms(db: SQLiteDatabase): Promise<number> {
  if (!(await isSmsOn())) return 0;
  // A newer parser reads the month again; messages already handled or added don't come back.
  if ((await Storage.getItem(PARSER)) !== PARSER_VERSION) {
    await Storage.setItem(SINCE, String(await readFrom(db)));
    await Storage.setItem(PARSER, PARSER_VERSION);
  }
  const [sources, rules] = await Promise.all([getSources(db), getPlaceRules(db)]);
  let added = 0;
  // Oldest first, a batch at a time, until the inbox is caught up.
  for (let round = 0; round < 10; round++) {
    const since = Number((await Storage.getItem(SINCE)) ?? 0);
    const messages = await SmsReader!.readSince(since, BATCH);
    if (messages.length === 0) break;
    added += await addReviewItems(db, smsToItems(messages, sources, rules));
    await Storage.setItem(SINCE, String(Math.max(...messages.map((m) => m.date))));
    if (messages.length < BATCH) break;
  }
  // Copies added before duplicates were caught.
  await removeDuplicateReviews(db);
  return added;
}

/** Reads this month again, after a card or wallet is added or changed. Handled messages stay handled. */
export async function rereadSms(db: SQLiteDatabase) {
  if (!(await isSmsOn())) return 0;
  await Storage.setItem(SINCE, String(await readFrom(db)));
  return syncSms(db);
}
