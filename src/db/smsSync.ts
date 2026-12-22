import { openDatabaseAsync, type SQLiteDatabase } from 'expo-sqlite';
import Storage from 'expo-sqlite/kv-store';
import { SmsReader } from '../../modules/sms-reader';
import { canAutoRecord, smsToItems } from '../core/smsImport';
import { readMeta } from './accounts';
import { dataChanged } from './changes';
import { getAutoFrom, waitForReview } from './flags';
import { askForNotifications, notifyMessages } from './notifications';
import {
  addMessageItems,
  getCycleStart,
  getPlaceRules,
  getSources,
  removeAdReviews,
  removeDuplicateReviews,
  type AutoRecorded,
} from './repo';
import { DATABASE, initializeDatabase } from './schema';
import { refreshWidgets } from './widgets';

const ON = 'sms-on';
const SINCE = 'sms-read-since';
const MONTH = 31 * 86_400_000;
const PARSER = 'sms-parser';
/** Raise when the parser learns new formats: messages already passed over are read once more. */
const PARSER_VERSION = '3';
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
  // What arrived while this was off may already be typed in: review it.
  await waitForReview();
  await askForNotifications(db, (await readMeta(db)).names).catch(() => {});
  await syncSms(db);
  return true;
}

/** Installs from before new messages were announced: ask for that too (same group, so usually no prompt). */
export async function hearNewSms() {
  if ((await isSmsOn()) && SmsReader!.hearsNewMessages?.() === false) await SmsReader!.requestPermission();
}

/** Whether messages are read as they arrive. If not, they're read when the app opens. */
export const hearsNewSms = () => SmsReader?.hearsNewMessages?.() ?? false;

export const turnOffSms = () => Storage.removeItem(ON);

type Sync = { read: number; recorded: AutoRecorded[]; toReview: number };

// One read of the inbox at a time: two at once would record the same message twice.
let queue: Promise<unknown> = Promise.resolve();

/**
 * Reads new messages about your cards and wallets. With a main account, clear spending is recorded
 * right away; the rest waits for review. Then the open screen reloads and a notification says what
 * happened. `again`: go back over the month first (those messages only ever go to review).
 */
export function syncSms(db: SQLiteDatabase, again = false): Promise<Sync> {
  const run = queue.then(() => readInbox(db, again));
  queue = run.catch(() => {});
  return run;
}

async function readInbox(db: SQLiteDatabase, again: boolean): Promise<Sync> {
  const done: Sync = { read: 0, recorded: [], toReview: 0 };
  if (!(await isSmsOn())) return done;
  // A newer parser reads the month again; messages already handled or added don't come back.
  if (again || (await Storage.getItem(PARSER)) !== PARSER_VERSION) {
    await waitForReview();
    await Storage.setItem(SINCE, String(await readFrom(db)));
    // The open screen may be counting them.
    if (await removeAdReviews(db)) dataChanged();
    await Storage.setItem(PARSER, PARSER_VERSION);
  }
  const [sources, rules, meta, autoFrom] = await Promise.all([
    getSources(db),
    getPlaceRules(db),
    readMeta(db),
    getAutoFrom(),
  ]);
  const main = meta.main ?? 'daily';
  // Oldest first, a batch at a time, until the inbox is caught up.
  for (let round = 0; round < 10; round++) {
    const since = Number((await Storage.getItem(SINCE)) ?? 0);
    const messages = await SmsReader!.readSince(since, BATCH);
    if (messages.length === 0) break;
    done.read += messages.length;
    const items = smsToItems(messages, sources, rules, main).map((it) => ({
      ...it,
      auto: canAutoRecord(it, { main: meta.main, autoFrom }),
    }));
    const added = await addMessageItems(db, items);
    done.recorded.push(...added.recorded);
    done.toReview += added.toReview;
    await Storage.setItem(SINCE, String(Math.max(...messages.map((m) => m.date))));
    if (messages.length < BATCH) break;
  }
  // Copies added before duplicates were caught.
  await removeDuplicateReviews(db);
  if (done.recorded.length || done.toReview) {
    dataChanged();
    await notifyMessages(db, done, meta.names).catch(() => {});
    if (done.recorded.length) await refreshWidgets(db, meta.names, meta.colors);
  }
  return done;
}

/**
 * Runs when an SMS arrives (registered in index.ts), usually with the app closed. The phone's SMS app
 * saves the message at about the same moment, so look again a few times until it's there.
 */
export async function smsArrived() {
  if (!(await isSmsOn())) return;
  const db = await openDatabaseAsync(DATABASE);
  await initializeDatabase(db);
  for (const wait of [1000, 2000, 4000, 8000]) {
    await new Promise((done) => setTimeout(done, wait));
    if ((await syncSms(db)).read > 0) return;
  }
}

/** Reads this month again, after a card or wallet is added or changed. Handled messages stay handled. */
export const rereadSms = (db: SQLiteDatabase) => syncSms(db, true);
