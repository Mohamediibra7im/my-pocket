import { openDatabaseAsync, type SQLiteDatabase } from 'expo-sqlite';
import Storage from 'expo-sqlite/kv-store';
import { SmsReader, type Sms } from '../../modules/sms-reader';
import { appsForCards } from '../core/bankApps';
import { canAutoRecord, cardAccount, smsToItems, strayLegs, type Stray } from '../core/smsImport';
import { readMeta } from './accounts';
import { dataChanged } from './changes';
import { getAutoFrom, waitForReview } from './flags';
import { askForNotifications, notifyMessages } from './notifications';
import {
  addMessageItems,
  countReviewItems,
  getCycleStart,
  getPlaceRules,
  getSources,
  removeAdReviews,
  removeDuplicateReviews,
  settleOwnTransfers,
  type AutoRecorded,
} from './repo';
import { DATABASE, initializeDatabase } from './schema';
import { refreshWidgets } from './widgets';

const ON = 'sms-on';
const SINCE = 'sms-read-since';
const MONTH = 31 * 86_400_000;
const PARSER = 'sms-parser';
/** Raise when the parser learns new formats: messages already passed over are read once more. */
const PARSER_VERSION = '5';
const BATCH = 300;
/** Sides of transfers that name no card of yours, kept until the other side shows they were (the last 50; never the text). */
const STRAYS = 'sms-strays';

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

/** Whether this APK can read bank apps' notifications, and whether you allowed it in Android's settings. */
export const appsSupported = () => SmsReader?.readsApps !== undefined;
export const readsApps = () => SmsReader?.readsApps?.() ?? false;

/** Tells the phone which apps to read: those of the banks your cards are named after. Returns their names. */
export async function chooseApps(db: SQLiteDatabase): Promise<string[]> {
  if (!SmsReader?.launcherApps || !SmsReader.setApps) return [];
  const apps = appsForCards(await SmsReader.launcherApps(), await getSources(db));
  SmsReader.setApps(apps.map((app) => app.id));
  return apps.map((app) => app.label);
}

/** Opens Android's page where you turn notification access on or off. */
export async function openAppAccess(db: SQLiteDatabase) {
  await chooseApps(db);
  // What's already on the lock screen may be typed in by hand: review it.
  if (!readsApps()) await waitForReview();
  SmsReader?.openAppAccess?.();
}

type Sync = { recorded: AutoRecorded[]; toReview: number };

// One read of the inbox at a time: two at once would record the same message twice.
let queue: Promise<unknown> = Promise.resolve();

/**
 * Reads new messages about your cards and wallets. With a main account, clear spending is recorded
 * right away; the rest waits for review. Then the open screen reloads and a notification says what
 * happened. `again`: go back over the month first (those messages only ever go to review).
 * `arrived`: a message that just came in and may not be in the inbox yet.
 */
export function syncSms(db: SQLiteDatabase, again = false, arrived?: Sms): Promise<Sync> {
  const run = queue.then(() => readInbox(db, again, arrived));
  queue = run.catch(() => {});
  return run;
}

async function readInbox(db: SQLiteDatabase, again: boolean, arrived?: Sms): Promise<Sync> {
  const done: Sync = { recorded: [], toReview: 0 };
  const sms = await isSmsOn();
  if (!sms && !readsApps()) return done;
  // A newer parser reads the month again; messages already handled or added don't come back.
  if (sms && (again || (await Storage.getItem(PARSER)) !== PARSER_VERSION)) {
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
  const remembered: Stray[] = JSON.parse((await Storage.getItem(STRAYS)) ?? '[]');
  const strays = [...remembered];
  const add = async (messages: Sms[]) => {
    for (const stray of strayLegs(messages, sources)) {
      if (!strays.some((s) => s.ref === stray.ref && s.direction === stray.direction)) strays.push(stray);
    }
    const items = smsToItems(messages, sources, rules, main).map((it) => ({
      ...it,
      auto: canAutoRecord(it, { main: meta.main, autoFrom }),
    }));
    const added = await addMessageItems(db, items);
    done.recorded.push(...added.recorded);
    done.toReview += added.toReview;
  };
  // Oldest first, a batch at a time, until the inbox is caught up.
  for (let round = 0; sms && round < 10; round++) {
    const since = Number((await Storage.getItem(SINCE)) ?? 0);
    const messages = await SmsReader!.readSince(since, BATCH);
    if (messages.length === 0) break;
    await add(messages);
    await Storage.setItem(SINCE, String(Math.max(...messages.map((m) => m.date))));
    if (messages.length < BATCH) break;
  }
  // Not in the inbox yet, or already read from it: then it's skipped as a copy.
  if (sms && arrived) await add([arrived]);
  const shown = readsApps() ? await SmsReader!.waitingFromApps!() : [];
  if (shown.length) {
    await add(shown.map((m) => ({ ...m, app: true })));
    SmsReader!.dropFromApps!(shown.length);
  }
  // Copies added before duplicates were caught.
  await removeDuplicateReviews(db);
  if (strays.length > remembered.length) await Storage.setItem(STRAYS, JSON.stringify(strays.slice(-50)));
  // A move between your own accounts isn't spending or income. The card's own account counts here, not a place's usual one.
  const moves = await settleOwnTransfers(
    db,
    (id) => cardAccount(sources.find((src) => src.id === id)?.accounts ?? [], null, main),
    autoFrom,
    Date.now() - MONTH,
    strays,
  );
  const { settled } = moves;
  if (settled.length) {
    done.recorded = done.recorded.filter((t) => !settled.includes(t.id));
    done.toReview = Math.min(done.toReview + moves.toReview, await countReviewItems(db));
  }
  if (done.recorded.length || done.toReview || settled.length) {
    dataChanged();
    await notifyMessages(db, done, meta.names, settled).catch(() => {});
    if (done.recorded.length || settled.length) await refreshWidgets(db, meta.names, meta.colors);
  }
  return done;
}

/**
 * Runs when an SMS arrives or a bank's app shows a notification (registered in index.ts), usually with
 * the app closed. Notifications wait in a list of their own (`app`: look there). An SMS comes with the
 * call: the phone's SMS app saves it to the inbox a moment later, and there is no time to wait.
 * Samsung phones freeze the app again about 6 seconds after waking it (seen on a Galaxy A15, 23 December 2026).
 * The logs say how far it got (`adb logcat -s SmsReader ReactNativeJS`); they never hold a message.
 */
export async function smsArrived(message?: Partial<Sms>) {
  console.log('SmsArrived: started');
  if (!(message?.app ? readsApps() : await isSmsOn())) return;
  const db = await openDatabaseAsync(DATABASE);
  await initializeDatabase(db);
  if (message?.app) {
    const done = await syncSms(db);
    console.log(`SmsArrived: ${done.recorded.length} recorded, ${done.toReview} to review, from an app`);
    return;
  }
  const arrived = message?.body ? { from: message.from ?? null, body: message.body, date: message.date ?? Date.now() } : undefined;
  // An APK from before 23 December 2026 wakes the app without the message. The phone's SMS app saves it
  // at about the same moment, so look again a few times until it's there.
  for (const wait of arrived ? [0] : [1000, 2000, 4000, 8000]) {
    if (wait) await new Promise((later) => setTimeout(later, wait));
    const done = await syncSms(db, false, arrived);
    console.log(`SmsArrived: ${done.recorded.length} recorded, ${done.toReview} to review`);
    if (done.recorded.length || done.toReview) return;
  }
}

/** Reads this month again, after a card or wallet is added or changed. Handled messages stay handled. */
export async function rereadSms(db: SQLiteDatabase) {
  await chooseApps(db).catch(() => {});
  return syncSms(db, true);
}
