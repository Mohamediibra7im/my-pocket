// The whole path from the phone's inbox to balances, on a real SQLite database.
import type { SQLiteDatabase } from 'expo-sqlite';
import { todayIso } from '../core/subscriptions';
import { setMainAccount } from './flags';
import {
  addDebt,
  addToDebt,
  addExpected,
  addSource,
  addSubscription,
  addAccount,
  archiveAccount,
  savePlan,
  confirmMoveReview,
  confirmSpendReview,
  deleteTransaction,
  findRecordedIncome,
  findRecordedPayment,
  findSubscriptionPayment,
  getBalances,
  getDebts,
  getExpected,
  getPlan,
  getPlaceRules,
  getPot,
  getRecent,
  getReviewItems,
  getSources,
  getSubscriptions,
  ignoreReview,
  findTypedDebtPayment,
  getDebtPayments,
  linkDebtPayment,
  settleWithDebtPayment,
  unlinkDebtPayment,
  markExpectedReceived,
  markPaid,
  markUnpaid,
  payDebt,
  recordExtra,
  recordSalary,
  recordSpend,
  transfer,
  updateSource,
  updateSpend,
} from './repo';
import { exportBackup, restoreBackup } from './backup';
import { initializeDatabase } from './schema';
import { chooseApps, rereadSms, smsArrived, syncSms, turnOffSms, turnOnSms } from './smsSync';

const mockStore = new Map<string, string>();
jest.mock('expo-sqlite/kv-store', () => ({
  __esModule: true,
  default: {
    getItem: async (k: string) => mockStore.get(k) ?? null,
    getItemSync: (k: string) => mockStore.get(k) ?? null,
    setItem: async (k: string, v: string) => void mockStore.set(k, v),
    removeItem: async (k: string) => void mockStore.delete(k),
  },
}));

/** The phone's apps, and what the chosen ones have shown that we haven't read yet. */
const mockApps = {
  allowed: false,
  installed: [] as { id: string; label: string }[],
  chosen: [] as string[],
  waiting: [] as { from: string; body: string; date: number }[],
};
const mockInbox: { from: string; body: string; date: number }[] = [];
jest.mock('../../modules/sms-reader', () => ({
  SmsReader: {
    hasPermission: () => true,
    requestPermission: async () => true,
    readSince: async (since: number) => mockInbox.filter((m) => m.date > since),
    readsApps: () => mockApps.allowed,
    launcherApps: async () => mockApps.installed,
    setApps: (ids: string[]) => void (mockApps.chosen = ids),
    waitingFromApps: async () => [...mockApps.waiting],
    dropFromApps: (count: number) => void mockApps.waiting.splice(0, count),
  },
}));
// The app's own screens and database driver aren't needed: the test brings its own database.
const mockOpen: { db: unknown } = { db: null };
jest.mock('expo-sqlite', () => ({ openDatabaseAsync: async () => mockOpen.db, useSQLiteContext: () => null }));
jest.mock('expo-router', () => ({ useFocusEffect: () => {} }));
jest.mock('./widgets', () => ({ refreshWidgets: async () => {} }));

const mockShown: string[] = [];
jest.mock('./notifications', () => ({
  askForNotifications: async () => {},
  notifyMessages: async (_db: unknown, r: { recorded: unknown[]; toReview: number }) =>
    void mockShown.push(`${r.recorded.length} recorded, ${r.toReview} to review`),
}));

// Untyped on purpose: the app has no Node types, and only this test uses Node's SQLite.
const { DatabaseSync } = jest.requireActual('node:sqlite');

/** Just enough of expo-sqlite's API over Node's SQLite. */
function openDb() {
  const raw = new DatabaseSync(':memory:');
  const args = (p: unknown[]) => (Array.isArray(p[0]) ? p[0] : p) as (string | number | null)[];
  const db = {
    execAsync: async (sql: string) => raw.exec(sql),
    runAsync: async (sql: string, ...p: unknown[]) => {
      const r = raw.prepare(sql).run(...args(p));
      return { lastInsertRowId: Number(r.lastInsertRowid), changes: Number(r.changes) };
    },
    getAllAsync: async (sql: string, ...p: unknown[]) => raw.prepare(sql).all(...args(p)),
    getFirstAsync: async (sql: string, ...p: unknown[]) => raw.prepare(sql).get(...args(p)) ?? null,
    withTransactionAsync: async (task: () => Promise<void>) => {
      raw.exec('BEGIN');
      try {
        await task();
        raw.exec('COMMIT');
      } catch (e) {
        raw.exec('ROLLBACK');
        throw e;
      }
    },
  };
  return db as unknown as SQLiteDatabase;
}

const paid = (amount: number, place = 'CARREFOUR') => `Your card ending 3906 was debited with EGP ${amount}.00 at ${place}`;
const arrive = (body: string, date = Date.now() + 1000) => void mockInbox.push({ from: 'CIB', body, date });
const left = async (db: SQLiteDatabase, key: string) => (await getBalances(db)).find((b) => b.key === key)!.left;

let db: SQLiteDatabase;
beforeEach(async () => {
  mockStore.clear();
  mockInbox.length = 0;
  Object.assign(mockApps, { allowed: false, installed: [], chosen: [], waiting: [] });
  mockShown.length = 0;
  db = openDb();
  mockOpen.db = db;
  await initializeDatabase(db);
  await addSource(db, { name: 'CIB', identifier: '3906', accounts: [] });
  await turnOnSms(db);
});

test('without a main account every message waits for review', async () => {
  arrive(paid(150));
  await syncSms(db);
  expect(await getReviewItems(db)).toHaveLength(1);
  expect(await getRecent(db)).toHaveLength(0);
});

test('with a main account a clear payment counts at once; money in and unclear ones wait', async () => {
  await setMainAccount('personal');
  arrive(paid(150));
  arrive('Your account 3906 has been credited with EGP 9,500.00', Date.now() + 2000);
  arrive('Card 3906: EGP 70.00 at NOON', Date.now() + 3000);
  await syncSms(db);
  expect(await left(db, 'personal')).toBe(-15000);
  expect((await getReviewItems(db)).map((r) => r.amount)).toEqual([7000, 950000]);
  expect(mockShown).toEqual(['1 recorded, 2 to review']);
});

test('two reads at the same moment record a payment once', async () => {
  await setMainAccount('daily');
  arrive(paid(150));
  await Promise.all([syncSms(db), syncSms(db), rereadSms(db)]);
  expect(await left(db, 'daily')).toBe(-15000);
});

test('messages already in the inbox when the main account is chosen are reviewed, not counted', async () => {
  arrive(paid(150), Date.now() - 60_000);
  await setMainAccount('daily');
  await rereadSms(db);
  expect(await left(db, 'daily')).toBe(0);
  expect(await getReviewItems(db)).toHaveLength(1);
});

test('a payment you already typed in is not counted twice', async () => {
  await setMainAccount('daily');
  await recordSpend(db, { accountKey: 'daily', amount: 15000 });
  arrive(paid(150));
  await syncSms(db);
  expect(await left(db, 'daily')).toBe(-15000);
  expect(await getReviewItems(db)).toHaveLength(1);
});

test('a deleted payment stays deleted when the inbox is read again', async () => {
  await setMainAccount('daily');
  arrive(paid(150));
  await syncSms(db);
  await deleteTransaction(db, (await getRecent(db))[0].id);
  await rereadSms(db);
  expect(await left(db, 'daily')).toBe(0);
  expect(await getReviewItems(db)).toHaveLength(0);
});

test('a card linked to one account pays from it; one linked to several asks once for each new place', async () => {
  await setMainAccount('daily');
  await updateSource(db, 1, { name: 'CIB', identifier: '3906', accounts: ['personal'] });
  arrive(paid(150));
  await syncSms(db);
  expect(await left(db, 'personal')).toBe(-15000);

  await updateSource(db, 1, { name: 'CIB', identifier: '3906', accounts: ['personal', 'growth'] });
  arrive(paid(80, 'NOON'), Date.now() + 5000);
  await syncSms(db);
  const [waiting] = await getReviewItems(db);
  expect(waiting.amount).toBe(8000);
  await confirmSpendReview(db, waiting.id, 'growth', 8000);
  arrive(paid(20, 'NOON'), Date.now() + 9000);
  await syncSms(db);
  expect(await getReviewItems(db)).toHaveLength(0);
  expect(await left(db, 'growth')).toBe(-10000);
});

test('a deleted account lets go of its cards', async () => {
  await updateSource(db, 1, { name: 'CIB', identifier: '3906', accounts: ['growth'] });
  await archiveAccount(db, 'growth', null);
  expect((await getSources(db))[0].accounts).toEqual([]);
});

test('Savings and Buffer cards from before keep their account, on the phone and from an old backup', async () => {
  await db.execAsync("UPDATE sources SET kind = 'savings', accounts = NULL");
  const old = await exportBackup(db);
  old.tables.sources.forEach((row) => delete row.accounts);
  await initializeDatabase(db);
  expect((await getSources(db))[0].accounts).toEqual(['savings']);
  await restoreBackup(db, old);
  expect((await getSources(db))[0].accounts).toEqual(['savings']);
});

test('wallet ads an older version put in Review go away; real messages stay', async () => {
  await addSource(db, { name: 'Vodafone', identifier: '01098765432', accounts: [] });
  const ad = 'مبروك كسبت 60 جنيه دقائق لفودافون او ميجابيتس. فودافون كاش...هدايا متعدهاش.';
  const add = (raw: string, source: number) =>
    db.runAsync("INSERT INTO transactions (created_at, kind, direction, amount, source_id, status, raw_text) VALUES (?, 'spend', 'out', 6000, ?, 'review', ?)", 1, source, raw);
  await add(ad, 2);
  await add('هنرجعلك الرسوم! دلوقتي تقدر تسحب لحد 20,000 من محفظتك وهيرجعلك %100 من الرسوم. للاستمتاع بعرض السحب كلم #111#', 2);
  await add('Card 3906: EGP 60.00 at NOON', 1);
  mockStore.delete('sms-parser');
  await syncSms(db);
  expect((await getReviewItems(db)).map((r) => r.raw_text)).toEqual(['Card 3906: EGP 60.00 at NOON']);
});

test('a message is recorded the moment it arrives, before the inbox has it, and only once', async () => {
  await setMainAccount('daily');
  const message = { from: 'CIB', body: paid(150), date: Date.now() + 1000 };
  // No waiting for the inbox: the phone may freeze the app again a few seconds after waking it.
  await smsArrived(message);
  expect(await left(db, 'daily')).toBe(-15000);
  expect(mockShown).toEqual(['1 recorded, 0 to review']);
  // The phone's SMS app saves it a moment later, at its own time.
  arrive(message.body, message.date + 300);
  await syncSms(db);
  await smsArrived(message);
  expect(await left(db, 'daily')).toBe(-15000);
});

test('an older APK wakes the app without the message: it is read from the inbox a moment later', async () => {
  await setMainAccount('daily');
  arrive(paid(150), Date.now() + 1000);
  await smsArrived();
  expect(await left(db, 'daily')).toBe(-15000);
  expect(mockShown).toEqual(['1 recorded, 0 to review']);
});

// A move between two of your own accounts, as BDC and QNB texted it on 22 December 2026, and the way back.
const bdcSent = 'تم تنفيذ تحويل لحظي من حسابكم 4410 بمبلغ 5.00 جم في 19:56 يوم 12/22/26 رقم المعاملة a1b2c3d4 للمزيد أتصل ب 16990';
const qnbGot = 'IPN transfer received with amount of EGP 5.00 on 6603 on 22/12 at 07:56 PM. Ref# a1b2c3d4. For more details call 16607.';
const qnbSent = 'IPN transfer sent with amount of EGP 4.50 from 6603 on 22/12 at 07:59 PM. Ref# e5f6a7b8. For more details call 16607.';
const bdcGot = 'تم إستقبال تحويل لحظي إلى حسابكم 4410 بمبلغ 4.50 جم من AHMED ALI HASSAN في 19:59 يوم 12/22/26 رقم المعاملة e5f6a7b8 للمزيد أتصل ب 16990';
const twoCards = async (bdc: string[], qnb: string[]) => {
  await addSource(db, { name: 'BDC', identifier: '4410', accounts: bdc as never });
  await addSource(db, { name: 'QNB', identifier: '6603', accounts: qnb as never });
};
// The phone it was found on: each card pays from two accounts, and QNB texts about an account number (6603) nobody added.
const phone = async () => {
  await setMainAccount('daily');
  await addSource(db, { name: 'Telda Card', identifier: '4410', accounts: ['daily', 'personal'] });
  await addSource(db, { name: 'QNB Card', identifier: '9027', accounts: ['family', 'growth'] });
};

test('money moved to an account number you never added is one move to review, not spending', async () => {
  await phone();
  const at = Date.now() + 1000;
  // Until the other bank texts, it's a payment: the 5.00 and InstaPay's 0.50 for sending it.
  await smsArrived({ from: 'BDC', body: bdcSent, date: at });
  expect(await left(db, 'daily')).toBe(-550);
  await smsArrived({ from: 'QNB EGYPT', body: qnbGot, date: at + 600 });
  expect(await left(db, 'daily')).toBe(0);
  expect(await getRecent(db)).toHaveLength(0);
  expect(mockShown.at(-1)).toBe('0 recorded, 1 to review');
  const moves = await getReviewItems(db);
  expect(moves).toHaveLength(1);
  expect(moves[0]).toMatchObject({ kind: 'transfer', amount: 550, to_amount: 500, account_key: 'daily', to_source: null, merchant: 'QNB EGYPT' });
  // You say where it landed: 5.50 left Daily, 5.00 reached Family.
  await confirmMoveReview(db, moves[0].id, 'daily', 'family');
  expect(await left(db, 'daily')).toBe(-550);
  expect(await left(db, 'family')).toBe(500);
  expect((await getRecent(db)).map((r) => [r.kind, r.amount])).toEqual([['transfer', 550]]);
  // The inbox has both by now; reading it, or the whole month again, brings neither back.
  arrive(bdcSent, at + 150);
  mockInbox.push({ from: 'QNB EGYPT', body: qnbGot, date: at + 900 });
  await syncSms(db);
  await rereadSms(db);
  expect(await getReviewItems(db)).toHaveLength(0);
  expect(await left(db, 'daily')).toBe(-550);
});

test('money back from that account is not income, even when its message came first and was passed over', async () => {
  await phone();
  const at = Date.now() + 1000;
  // Nothing says this one is yours yet; the next read of the inbox goes past it.
  await smsArrived({ from: 'QNB EGYPT', body: qnbSent, date: at });
  mockInbox.push({ from: 'QNB EGYPT', body: qnbSent, date: at + 100 });
  await syncSms(db);
  expect(await getReviewItems(db)).toHaveLength(0);
  await smsArrived({ from: 'BDC', body: bdcGot, date: at + 5000 });
  const moves = await getReviewItems(db);
  expect(moves).toHaveLength(1);
  // The sending side paid the fee, whichever account that was.
  expect(moves[0]).toMatchObject({ kind: 'transfer', amount: 500, to_amount: 450, source_id: null, account_key: null, to_key: 'daily' });
  await confirmMoveReview(db, moves[0].id, 'growth', 'daily');
  expect(await left(db, 'growth')).toBe(-500);
  expect(await left(db, 'daily')).toBe(450);
});

test('a move you ignore is gone for good, both sides of it', async () => {
  await phone();
  arrive(bdcSent, Date.now() + 1000);
  mockInbox.push({ from: 'QNB EGYPT', body: qnbGot, date: Date.now() + 1600 });
  await syncSms(db);
  await ignoreReview(db, (await getReviewItems(db))[0].id);
  await rereadSms(db);
  expect(await getReviewItems(db)).toHaveLength(0);
  expect(await getRecent(db)).toHaveLength(0);
  expect(await db.getAllAsync('SELECT id FROM transactions')).toHaveLength(0);
});

test('moves an older version counted as spending are pulled back for you to place', async () => {
  await phone();
  const at = Date.now() - 3_600_000;
  await db.runAsync(
    "INSERT INTO transactions (created_at, kind, direction, amount, account_key, source_id, status, raw_text) VALUES (?, 'spend', 'out', 500, 'daily', 2, 'confirmed', ?)",
    at,
    bdcSent,
  );
  mockInbox.push({ from: 'BDC', body: bdcSent, date: at }, { from: 'QNB EGYPT', body: qnbGot, date: at + 9000 });
  // Both are behind what was read already; a newer parser goes back over the month.
  mockStore.set('sms-read-since', String(Date.now()));
  mockStore.set('sms-parser', '3');
  await syncSms(db);
  expect(await left(db, 'daily')).toBe(0);
  expect((await getReviewItems(db)).map((r) => [r.kind, r.amount, r.to_amount])).toEqual([['transfer', 550, 500]]);
});

test('between two cards on one account nothing moves: only the InstaPay fee is spent', async () => {
  await setMainAccount('daily');
  await twoCards([], []);
  const at = Date.now() + 1000;
  await smsArrived({ from: 'BDC', body: bdcSent, date: at });
  expect(await left(db, 'daily')).toBe(-550);
  await smsArrived({ from: 'QNB EGYPT', body: qnbGot, date: at + 600 });
  expect(await left(db, 'daily')).toBe(-50);
  expect((await getRecent(db)).map((r) => [r.kind, r.amount, r.merchant])).toEqual([['spend', 50, 'InstaPay']]);
  expect(await getReviewItems(db)).toHaveLength(0);
  mockInbox.push({ from: 'BDC', body: bdcSent, date: at + 150 }, { from: 'QNB EGYPT', body: qnbGot, date: at + 900 });
  await syncSms(db);
  await rereadSms(db);
  expect(await left(db, 'daily')).toBe(-50);
  expect(await getReviewItems(db)).toHaveLength(0);
});

test('between cards that each have one account it is saved as a move at once, whichever message comes first', async () => {
  await twoCards(['savings'], ['daily']);
  mockInbox.push({ from: 'QNB EGYPT', body: qnbGot, date: Date.now() + 1000 }, { from: 'BDC', body: bdcSent, date: Date.now() + 1600 });
  await syncSms(db);
  expect(await left(db, 'savings')).toBe(-550);
  expect(await left(db, 'daily')).toBe(500);
  expect((await getRecent(db)).map((r) => r.kind)).toEqual(['transfer']);
  expect(await getReviewItems(db)).toHaveLength(0);
  // Deleted, it stays deleted.
  await deleteTransaction(db, (await getRecent(db))[0].id);
  await rereadSms(db);
  expect(await left(db, 'daily')).toBe(0);
  expect(await left(db, 'savings')).toBe(0);
  expect(await getReviewItems(db)).toHaveLength(0);
});

test('a move from a card with several accounts waits as one item: only you know which account', async () => {
  await setMainAccount('daily');
  await twoCards(['savings', 'buffer'], ['daily']);
  mockInbox.push({ from: 'BDC', body: bdcSent, date: Date.now() + 1000 }, { from: 'QNB EGYPT', body: qnbGot, date: Date.now() + 1600 });
  await syncSms(db);
  expect((await getReviewItems(db)).map((r) => [r.kind, r.source_id, r.to_source, r.to_key])).toEqual([['transfer', 2, 3, 'daily']]);
  expect(await getRecent(db)).toHaveLength(0);
});

test("money sent to someone else is spending, with InstaPay's fee inside the amount", async () => {
  await setMainAccount('daily');
  await twoCards([], []);
  mockInbox.push({ from: 'BDC', body: bdcSent, date: Date.now() + 1000 });
  mockInbox.push({ from: 'QNB EGYPT', body: qnbGot.replace('a1b2c3d4', 'e5f6a7b8'), date: Date.now() + 1600 });
  await syncSms(db);
  expect(await left(db, 'daily')).toBe(-550);
  expect((await getRecent(db)).map((r) => [r.kind, r.amount])).toEqual([['spend', 550]]);
  expect(await getReviewItems(db)).toHaveLength(1);
});

// Cards whose bank shows a notification in its own app, with or without an SMS as well. All texts here are made up.
const spent = (amount: string, place = 'DiDi') => `Payment successful\nYou spent EGP ${amount} at ${place}`;
const notify = async (body: string, date = Date.now() + 1000, from = 'Telda') => {
  mockApps.waiting.push({ from, body, date });
  await smsArrived({ app: true });
};
const teldaPhone = async () => {
  mockApps.allowed = true;
  await setMainAccount('daily');
  await addSource(db, { name: 'Telda Card', identifier: '4410', accounts: ['daily'] });
};

test('a card payment that only the bank app announces is recorded, without the card number in it', async () => {
  await teldaPhone();
  await notify(spent('57.90'));
  expect(await left(db, 'daily')).toBe(-5790);
  expect((await getRecent(db)).map((r) => r.merchant)).toEqual(['DiDi']);
  expect(mockApps.waiting).toHaveLength(0);
});

test('app notifications are read with SMS reading off', async () => {
  await teldaPhone();
  await turnOffSms();
  arrive(paid(150));
  await notify(spent('57.90'));
  expect(await left(db, 'daily')).toBe(-5790);
});

test('nothing is read from apps once access is taken away', async () => {
  await teldaPhone();
  mockApps.allowed = false;
  await notify(spent('57.90'));
  expect(await left(db, 'daily')).toBe(0);
});

test('a bank that sends both an SMS and a notification counts once, whichever comes first', async () => {
  await teldaPhone();
  const at = Date.now() + 1000;
  const sms = (amount: string) => ({ from: 'Telda', body: `Your card 4410 was debited with EGP ${amount} at NOON`, date: at + 4000 });
  await notify(spent('80.00', 'NOON'), at);
  await smsArrived(sms('80.00'));
  await smsArrived(sms('35.00'));
  await notify(spent('35.00', 'NOON'), at + 5000);
  expect(await left(db, 'daily')).toBe(-11500);
  expect(await getReviewItems(db)).toHaveLength(0);
});

test('two equal payments, each with an SMS and a notification, are two', async () => {
  await teldaPhone();
  const at = Date.now() + 1000;
  const sms = (n: number, date: number) => ({ from: 'Telda', body: `Card 4410 debited with EGP 20.00 at METRO. Ref abc12${n}`, date });
  await notify(spent('20.00', 'METRO'), at);
  await smsArrived(sms(1, at + 1000));
  await notify(spent('20.00', 'METRO'), at + 120_000);
  await smsArrived(sms(2, at + 121_000));
  expect(await left(db, 'daily')).toBe(-4000);
});

test('two equal payments that only the app announces: the second asks, it is never dropped', async () => {
  await teldaPhone();
  const at = Date.now() + 1000;
  await notify(spent('20.00', 'METRO'), at);
  await notify(spent('20.00', 'METRO'), at + 5000); // The app showing it again.
  await notify(spent('20.00', 'METRO'), at + 180_000);
  expect(await left(db, 'daily')).toBe(-2000);
  expect(await getReviewItems(db)).toHaveLength(1);
});

test("a transfer's SMS takes over from its notification: its fee and reference count", async () => {
  await phone();
  mockApps.allowed = true;
  const at = Date.now() + 1000;
  await notify('You sent EGP 5.00 to AHMED', at);
  await smsArrived({ from: 'BDC', body: bdcSent, date: at + 4000 });
  expect(await left(db, 'daily')).toBe(-550);
  await smsArrived({ from: 'QNB EGYPT', body: qnbGot, date: at + 5000 });
  expect(await left(db, 'daily')).toBe(0);
  expect(await getReviewItems(db)).toHaveLength(1);
  // Settled as a move by now: a notification that comes last adds nothing.
  await notify('You sent EGP 5.00 to AHMED ALI', at + 6000);
  expect(await left(db, 'daily')).toBe(0);
  expect(await getReviewItems(db)).toHaveLength(1);
});

// The app's notification gives what left the account, the fee inside; the SMS gives the amount without it.
const ipnSms = { from: 'Telda', body: 'IPN transfer sent with amount of EGP 300.00 from 4410 on 12/26 at 05:15 PM. Ref# 0a1b2c3d.' };
const ipnShown = 'You sent an IPN transfer for EGP 300.5';

test("an InstaPay transfer counts once when the notification has the fee inside and the SMS doesn't", async () => {
  await teldaPhone();
  const at = Date.now() + 1000;
  await notify(ipnShown, at);
  expect(await left(db, 'daily')).toBe(-30050);
  await smsArrived({ ...ipnSms, date: at + 4000 });
  expect(await left(db, 'daily')).toBe(-30050);
  await smsArrived({ ...ipnSms, body: ipnSms.body.replace('0a1b2c3d', '4e5f6a7b'), date: at + 700_000 });
  await notify(ipnShown, at + 704_000);
  expect(await left(db, 'daily')).toBe(-60100);
  expect(await getReviewItems(db)).toHaveLength(0);
});

const debt = async (total: number) => {
  await addDebt(db, { name: 'Omar', direction: 'owe', total, dueOn: null, note: null });
  return (await getDebts(db))[0];
};

test('paying a debt with a transfer the bank already announced links it: one payment, from the account you pick', async () => {
  await teldaPhone();
  const at = Date.now() + 1000;
  await smsArrived({ ...ipnSms, date: at });
  const omar = await debt(100000);
  expect(await findRecordedPayment(db, 'owe', 29000, at + 2 * 86_400_000)).toBeNull();
  const found = await findRecordedPayment(db, 'owe', 30000, at);
  expect(found).toMatchObject({ amount: 30050 });
  await linkDebtPayment(db, omar, found!.id, 'personal', 30000);
  expect([await left(db, 'daily'), await left(db, 'personal')]).toEqual([0, -30050]);
  expect(await getRecent(db)).toHaveLength(1);
  // All that left your account comes off the debt, fee included.
  expect((await getDebts(db))[0].paid).toBe(30050);
  expect(await findRecordedPayment(db, 'owe', 30000, at)).toBeNull();
  // The app's notification for it comes last, and adds nothing.
  await notify(ipnShown, at + 5000);
  expect(await getRecent(db)).toHaveLength(1);
});

test('a debt payment is matched with a transfer only the app announced, and with one waiting in Review', async () => {
  await teldaPhone();
  const at = Date.now() + 1000;
  await notify(ipnShown, at);
  expect(await findRecordedPayment(db, 'owe', 30000, at)).toMatchObject({ amount: 30050 });
  await addSource(db, { name: 'Telda second', identifier: '6603', accounts: ['personal'] });
  await notify('You sent an IPN transfer for EGP 200.5', at + 1000);
  const omar = await debt(20000);
  await linkDebtPayment(db, omar, (await findRecordedPayment(db, 'owe', 20000, at))!.id, 'daily', 20000);
  expect(await getReviewItems(db)).toHaveLength(0);
  expect(await left(db, 'daily')).toBe(-50100);
});

test('a debt paid in the app first: the bank message, with its fee, asks instead of counting again', async () => {
  await teldaPhone();
  const omar = await debt(30000);
  await payDebt(db, omar, 30000, 'personal');
  await notify(ipnShown);
  await smsArrived({ ...ipnSms, date: Date.now() + 4000 });
  expect([await left(db, 'daily'), await left(db, 'personal')]).toEqual([0, -30000]);
  expect(await getReviewItems(db)).toHaveLength(1);
});

test('a transfer a little over the debt payment is found: it counts once, and the debt goes down by what left your account', async () => {
  await teldaPhone();
  const at = Date.now() + 1000;
  // An older one, close too: the closest amount wins, not the latest.
  await smsArrived({ ...ipnSms, body: ipnSms.body.replace('300.00', '301.34'), date: at });
  await smsArrived({ from: 'Telda', body: ipnSms.body.replace('300.00', '305.00').replace('0a1b2c3d', '4e5f6a7b'), date: at + 700_000 });
  const omar = await debt(100000);
  const found = await findRecordedPayment(db, 'owe', 30000, at + 700_000);
  expect(found).toMatchObject({ amount: 30184 });
  expect(await findRecordedPayment(db, 'owe', 32000, at + 2 * 86_400_000)).toBeNull();
  await linkDebtPayment(db, omar, found!.id, 'personal', 30000);
  expect(await left(db, 'personal')).toBe(-30184);
  expect((await getDebts(db))[0].paid).toBe(30184);
  // A new amount for it is what the debt goes by.
  await updateSpend(db, found!.id, { accountKey: 'personal', amount: 25000, merchant: null });
  expect((await getDebts(db))[0].paid).toBe(25000);
});

test('a debt paid in the app first: a transfer a little over it asks; other spending near it still counts', async () => {
  await teldaPhone();
  await payDebt(db, await debt(30000), 30000, 'personal');
  await recordSpend(db, { accountKey: 'personal', amount: 50000, merchant: null });
  await smsArrived({ ...ipnSms, body: ipnSms.body.replace('300.00', '301.34'), date: Date.now() + 1000 });
  expect(await getReviewItems(db)).toHaveLength(1);
  // A card payment about what you spent by hand, or far from the debt payment, counts at once.
  await smsArrived({ from: 'Telda', body: 'Your card ending 4410 was debited with EGP 501.34 at CARREFOUR', date: Date.now() + 2000 });
  expect(await getReviewItems(db)).toHaveLength(1);
});

const transferOf = (amount: string, ref: string) => ipnSms.body.replace('300.00', amount).replace('0a1b2c3d', ref);
const owedBy = async (name: string, total: number) => {
  await addDebt(db, { name, direction: 'owed', total, dueOn: null, note: null });
  return (await getDebts(db)).find((d) => d.name === name)!;
};

test('one transfer for a debt and more: the whole transfer counts once, only the debt part comes off the debt', async () => {
  await teldaPhone();
  const at = Date.now() + 1000;
  await smsArrived({ from: 'Telda', body: transferOf('1,000.00', '4e5f6a7b'), date: at });
  const omar = await debt(100000);
  const found = await findRecordedPayment(db, 'owe', 62000, at + 60_000);
  expect(found).toMatchObject({ amount: 100100 });
  await linkDebtPayment(db, omar, found!.id, 'daily', 62000);
  expect(await left(db, 'daily')).toBe(-100100);
  expect((await getDebts(db))[0].paid).toBe(62000);
});

test('a debt paid in two transfers: each takes off what it sent, nothing is added', async () => {
  await teldaPhone();
  const at = Date.now() + 1000;
  await smsArrived({ from: 'Telda', body: transferOf('300.00', '4e5f6a7b'), date: at });
  await smsArrived({ from: 'Telda', body: transferOf('320.00', '5e5f6a7c'), date: at + 700_000 });
  const omar = await debt(62000);
  for (const typed of [62000, 30000]) {
    const found = await findRecordedPayment(db, 'owe', typed, at + 800_000);
    await linkDebtPayment(db, omar, found!.id, 'daily', typed);
  }
  expect((await getDebts(db))[0].paid).toBe(62000);
  expect(await left(db, 'daily')).toBe(-62100);
  expect(await getRecent(db)).toHaveLength(2);
});

test('an old transfer, and spending typed by hand, can be picked for the debt; one already used cannot', async () => {
  await teldaPhone();
  const now = Date.now();
  const day = 86_400_000;
  await recordSpend(db, { accountKey: 'daily', amount: 90000, merchant: 'Omar' }, now - 20 * day);
  await recordSpend(db, { accountKey: 'daily', amount: 62000, merchant: null }, now - 1000);
  await recordSpend(db, { accountKey: 'daily', amount: 1000, merchant: null }, now - 40 * day);
  expect((await getDebtPayments(db, 'owe', now)).map((p) => p.amount)).toEqual([62000, 90000]);
  const typed = await findRecordedPayment(db, 'owe', 62000, now);
  await linkDebtPayment(db, await debt(100000), typed!.id, 'personal', 62000);
  expect((await getDebtPayments(db, 'owe', now)).map((p) => p.amount)).toEqual([90000]);
  // Nothing about 620 is left in the last week.
  expect(await findRecordedPayment(db, 'owe', 62000, now)).toBeNull();
  expect((await getDebts(db))[0].paid).toBe(62000);
});

test('money paid back to you, waiting in Review or already added as income, counts once', async () => {
  await teldaPhone();
  const at = Date.now() + 1000;
  const got = { from: 'Telda', body: 'IPN transfer received with amount of EGP 301.00 on 4410 on 12/26 at 05:15 PM. Ref# 0a1b2c3e.', date: at };
  await smsArrived(got);
  const omar = await owedBy('Omar', 100000);
  const waiting = await findRecordedPayment(db, 'owed', 30000, at);
  expect(waiting).toMatchObject({ amount: 30100 });
  await linkDebtPayment(db, omar, waiting!.id, 'personal', 30000);
  expect(await getReviewItems(db)).toHaveLength(0);
  expect(await left(db, 'personal')).toBe(30100);
  // Added as income first, and split between accounts: it moves whole to the one you pick.
  await recordExtra(db, 20000, null, at);
  await linkDebtPayment(db, omar, (await findRecordedPayment(db, 'owed', 20000, at))!.id, 'personal', 20000);
  expect(await left(db, 'personal')).toBe(50100);
  expect((await getBalances(db)).reduce((sum, b) => sum + b.left, 0)).toBe(50100);
  expect((await getDebts(db))[0].paid).toBe(50100);
  // Reading the inbox again brings nothing back.
  await smsArrived(got);
  expect(await getReviewItems(db)).toHaveLength(0);
});

test('a bank message in Review for a debt payment you already recorded takes its place', async () => {
  await teldaPhone();
  const omar = await debt(100000);
  await payDebt(db, omar, 30000, 'personal');
  await smsArrived({ ...ipnSms, body: ipnSms.body.replace('300.00', '301.34'), date: Date.now() + 1000 });
  const [item] = await getReviewItems(db);
  const typed = await findTypedDebtPayment(db, item);
  expect(typed).toMatchObject({ amount: 30000, account_key: 'personal' });
  await settleWithDebtPayment(db, item.id, typed!);
  expect(await getReviewItems(db)).toHaveLength(0);
  expect(await getRecent(db)).toHaveLength(1);
  expect(await left(db, 'personal')).toBe(-30184);
  expect((await getDebts(db))[0]).toMatchObject({ paid: 30184 });
});

test('part of a debt payment you recorded in one go only leaves Review; money back works the same', async () => {
  await teldaPhone();
  await payDebt(db, await debt(100000), 62000, 'personal');
  await smsArrived({ from: 'Telda', body: transferOf('300.00', '4e5f6a7b'), date: Date.now() + 1000 });
  const [part] = await getReviewItems(db);
  await settleWithDebtPayment(db, part.id, (await findTypedDebtPayment(db, part))!);
  expect(await getReviewItems(db)).toHaveLength(0);
  expect(await left(db, 'personal')).toBe(-62000);
  const sara = await owedBy('Sara', 50000);
  await payDebt(db, sara, 20000, 'personal');
  await smsArrived({ from: 'Telda', body: 'IPN transfer received with amount of EGP 200.00 on 4410 on 12/26 at 05:15 PM. Ref# 0a1b2c3f.', date: Date.now() + 2000 });
  const [back] = await getReviewItems(db);
  await settleWithDebtPayment(db, back.id, (await findTypedDebtPayment(db, back))!);
  expect(await left(db, 'personal')).toBe(-42000);
  expect((await getDebts(db)).find((d) => d.name === 'Sara')).toMatchObject({ paid: 20000 });
});

test('a payment linked to a debt by mistake goes back to being spending or income', async () => {
  await teldaPhone();
  const at = Date.now() + 1000;
  await smsArrived({ ...ipnSms, date: at });
  const omar = await debt(30000);
  const found = await findRecordedPayment(db, 'owe', 30000, at);
  await linkDebtPayment(db, omar, found!.id, 'daily', 30000);
  await unlinkDebtPayment(db, found!.id);
  expect((await getDebts(db))[0].paid).toBe(0);
  expect(await left(db, 'daily')).toBe(-30050);
  expect(await findRecordedPayment(db, 'owe', 30000, at)).toMatchObject({ id: found!.id });
});

test('a linked payment you correct: the debt follows it, or keeps its part when the payment was for more', async () => {
  // Sent so that a round 412 leaves the account: 412 comes off the debt too, with no piasters left behind.
  await teldaPhone();
  const at = Date.now() + 1000;
  await smsArrived({ from: 'Telda', body: transferOf('411.50', '4e5f6a7b'), date: at });
  const omar = await debt(100000);
  const found = await findRecordedPayment(db, 'owe', 41000, at);
  await linkDebtPayment(db, omar, found!.id, 'daily', 41000);
  expect((await getDebts(db))[0].paid).toBe(41200);
  await updateSpend(db, found!.id, { accountKey: 'daily', amount: 41300, merchant: null });
  expect((await getDebts(db))[0].paid).toBe(41300);
  // A payment that finishes the debt never takes off more than was left, also after a correction.
  await recordSpend(db, { accountKey: 'daily', amount: 58729, merchant: null });
  const last = await findRecordedPayment(db, 'owe', 58700);
  await linkDebtPayment(db, omar, last!.id, 'daily', 58700);
  await updateSpend(db, last!.id, { accountKey: 'daily', amount: 58730, merchant: null });
  expect((await getDebts(db))[0].paid).toBe(100000);
  expect(await left(db, 'daily')).toBe(-100030);
});

test('owing the same person again adds to the debt, and opens a paid-off one again', async () => {
  const omar = await debt(30000);
  await payDebt(db, omar, 30000, 'daily');
  await addToDebt(db, omar.id, 12550);
  expect(await getDebts(db)).toMatchObject([{ id: omar.id, total: 42550, paid: 30000 }]);
  // Only paying moves money.
  expect(await left(db, 'daily')).toBe(-30000);
});

test('money moved between accounts is told apart from money given by income', async () => {
  await recordExtra(db, 100000, null, Date.now(), null, 'daily');
  await transfer(db, { from: 'daily', to: 'personal', amount: 40000, note: null });
  const of = async (key: string) => (await getBalances(db)).find((b) => b.key === key);
  expect(await of('daily')).toMatchObject({ allocated: 100000, moved: -40000, left: 60000 });
  expect(await of('personal')).toMatchObject({ allocated: 0, moved: 40000, left: 40000 });
});

test('offers and notifications with no amount: never recorded by themselves', async () => {
  await teldaPhone();
  await notify('Make your first deposit today and start investing');
  expect(await getReviewItems(db)).toHaveLength(0);
  await notify('Get EGP 20 back when you have spent on your next purchase');
  await notify('Your payment of EGP 57.90 at DiDi was declined', Date.now() + 2000);
  expect(await left(db, 'daily')).toBe(0);
  expect((await getReviewItems(db)).map((r) => r.amount)).toEqual([2000]);
});

test('an amount in words we do not know waits for review instead of vanishing', async () => {
  await teldaPhone();
  await notify('DiDi\nEGP 57.90');
  await notify('Try gold funds from less than EGP 100', Date.now() + 2000);
  expect(await left(db, 'daily')).toBe(0);
  expect((await getReviewItems(db)).map((r) => r.amount)).toEqual([5790]);
});

test('two cards at one bank and no number in the notification: you say which', async () => {
  await teldaPhone();
  await addSource(db, { name: 'Telda second', identifier: '6603', accounts: ['personal'] });
  await notify(spent('57.90'));
  expect(await left(db, 'daily')).toBe(0);
  expect(await getReviewItems(db)).toHaveLength(1);
});

test("the phone is told to pass on only your cards' apps", async () => {
  mockApps.installed = [
    { id: 'io.telda.app', label: 'Telda' },
    { id: 'com.whatsapp', label: 'WhatsApp' },
  ];
  await teldaPhone();
  expect(await chooseApps(db)).toEqual(['Telda']);
  expect(mockApps.chosen).toEqual(['io.telda.app']);
});

test('a backup keeps where a payment was read from', async () => {
  await teldaPhone();
  const at = Date.now() + 1000;
  await notify(spent('80.00'), at);
  await restoreBackup(db, await exportBackup(db));
  await smsArrived({ from: 'Telda', body: 'Card 4410 debited with EGP 80.00 at DiDi', date: at + 4000 });
  expect(await left(db, 'daily')).toBe(-8000);
});

test("a payment app and the bank behind it announce one payment: the second asks", async () => {
  await teldaPhone();
  await addSource(db, { name: 'Fawry Card', identifier: '6603', accounts: ['daily'] });
  const at = Date.now() + 1000;
  await notify('You paid EGP 90.00 at NOON', at, 'myFawry');
  await smsArrived({ from: 'CIB', body: paid(90, 'NOON'), date: at + 3000 });
  expect(await left(db, 'daily')).toBe(-9000);
  expect(await getReviewItems(db)).toHaveLength(1);
});

test('an app that announces one payment in several steps records it once', async () => {
  await teldaPhone();
  const at = Date.now() + 1000;
  await notify('You are paying EGP 79.10. Purchase approved', at);
  await notify(spent('79.10'), at + 150_000);
  expect(await left(db, 'daily')).toBe(-7910);
  expect(await getReviewItems(db)).toHaveLength(1);
});

test('expected money already recorded is found, so "Got it" does not split it twice', async () => {
  await addExpected(db, { name: 'Acme', amount: 950000, dueOn: '2027-01-05' });
  await addExpected(db, { name: 'Other client', amount: 950000, dueOn: '2027-02-05' });
  const [acme, other] = await getExpected(db);
  const now = Date.now();
  expect(await findRecordedIncome(db, acme, now)).toBeNull();

  // Too old, a different amount and name, or spending: not it.
  await recordExtra(db, 950000, null, now - 40 * 86_400_000);
  await recordExtra(db, 120000, null, now - 1000, 'Someone');
  await recordSpend(db, { accountKey: 'personal', amount: 950000 }, now - 1000);
  expect(await findRecordedIncome(db, acme, now)).toBeNull();

  // The name is enough when a fee made the amount smaller; the same amount comes first.
  await recordExtra(db, 949000, null, now - 60_000, ' acme ');
  expect(await findRecordedIncome(db, acme, now)).toEqual({ amount: 949000, created_at: now - 60_000 });
  await recordExtra(db, 950000, null, now - 120_000);
  expect(await findRecordedIncome(db, acme, now)).toEqual({ amount: 950000, created_at: now - 120_000 });

  // Once matched, the same income is not offered for the next payment of that amount.
  const before = await getBalances(db);
  await markExpectedReceived(db, acme.id, now - 120_000);
  expect((await getExpected(db)).map((e) => e.id)).toEqual([other.id]);
  expect(await getBalances(db)).toEqual(before);
  expect(await findRecordedIncome(db, other, now)).toBeNull();
});

/** A Netflix subscription renewing `inDays` from today, at 200 EGP. */
const netflix = async (inDays = 0, name = 'Netflix', account = 'personal') => {
  const due = new Date();
  due.setDate(due.getDate() + inDays);
  await addSubscription(db, { name, price: 20000, cycle: 'monthly', renewsOn: todayIso(due), trial: false, icon: null, account });
  return (await getSubscriptions(db)).find((x) => x.name === name)!;
};
const rows = async () => (await getRecent(db)).map((r) => [r.account_key, r.amount]);

test('marking a subscription paid finds the payment the bank already texted: it counts once, from Personal', async () => {
  await setMainAccount('daily');
  arrive(paid(200, 'NETFLIX.COM'));
  await syncSms(db);
  const sub = await netflix();
  const found = await findSubscriptionPayment(db, sub);
  expect(found).toMatchObject({ amount: 20000, merchant: 'NETFLIX.COM' });
  await markPaid(db, sub, found);
  expect(await rows()).toEqual([['personal', 20000]]);
  const pot = await getPot(db);
  expect([pot.paid, pot.payments.get(sub.id)]).toEqual([20000, { amount: 20000, account: 'personal', fromBank: true }]);
  expect((await getSubscriptions(db))[0].renewsOn > sub.renewsOn).toBe(true);
  // Taken: neither another subscription at the same price nor a debt can claim it too.
  expect(await findSubscriptionPayment(db, await netflix(0, 'Gym'))).toBeNull();
  expect(await findRecordedPayment(db, 'owe', 20000)).toBeNull();
});

test('undoing a payment the bank reported keeps the spending; one you only marked is removed', async () => {
  await setMainAccount('daily');
  arrive(paid(200, 'NETFLIX.COM'));
  await syncSms(db);
  const sub = await netflix();
  await markPaid(db, sub, await findSubscriptionPayment(db, sub));
  await markUnpaid(db, sub.id);
  expect(await rows()).toEqual([['personal', 20000]]);
  expect((await getPot(db)).payments.size).toBe(0);
  expect((await getSubscriptions(db))[0].renewsOn).toBe(sub.renewsOn);
  // "Another one": a second payment, and undoing it leaves the bank's alone.
  await markPaid(db, sub);
  expect(await rows()).toHaveLength(2);
  expect((await getPot(db)).payments.get(sub.id)?.fromBank).toBe(false);
  await markUnpaid(db, sub.id);
  expect(await rows()).toEqual([['personal', 20000]]);
  expect(await findSubscriptionPayment(db, sub)).not.toBeNull();
});

test('a subscription payment waiting in Review is found and counts once linked', async () => {
  arrive(paid(200, 'NETFLIX.COM'));
  await syncSms(db);
  const sub = await netflix();
  await markPaid(db, sub, await findSubscriptionPayment(db, sub));
  expect(await getReviewItems(db)).toHaveLength(0);
  expect(await left(db, 'personal')).toBe(-20000);
});

test('a subscription priced in dollars is found by its service; marked late, by the renewal date', async () => {
  await setMainAccount('daily');
  const day = 86_400_000;
  arrive(paid(200, 'CARREFOUR'));
  arrive(paid(215, 'NETFLIX.COM'), Date.now() + 2000);
  await syncSms(db);
  const sub = await netflix();
  expect(await findSubscriptionPayment(db, sub)).toMatchObject({ amount: 21500 });
  // Far from the price: something else from the same company.
  expect(await findSubscriptionPayment(db, { ...sub, price: 90000 })).toBeNull();
  // Three weeks late: the message is as old as the renewal.
  expect(await findSubscriptionPayment(db, await netflix(0, 'Netflix 2'), Date.now() + 20 * day)).toMatchObject({ amount: 21500 });
});

test('a subscription is paid from its own account, marked by you or found in a bank message', async () => {
  await setMainAccount('growth');
  const gym = await netflix(0, 'Gym', 'daily');
  await markPaid(db, gym);
  expect(await rows()).toEqual([['daily', 20000]]);
  expect((await getPot(db)).payments.get(gym.id)).toEqual({ amount: 20000, account: 'daily', fromBank: false });
  await markUnpaid(db, gym.id);
  expect(await rows()).toEqual([]);
  arrive(paid(200, 'GYM'));
  await syncSms(db);
  await markPaid(db, gym, await findSubscriptionPayment(db, gym));
  expect(await rows()).toEqual([['daily', 20000]]);
});

test('subscriptions from before they had an account, on the phone and in an old backup, pay from Personal', async () => {
  await netflix(0, 'Netflix', 'daily');
  const old = await exportBackup(db);
  expect(old.tables.subscriptions[0].account).toBe('daily');
  old.tables.subscriptions.forEach((row) => delete row.account);
  await restoreBackup(db, old);
  expect((await getSubscriptions(db))[0].account).toBe('personal');
  await archiveAccount(db, 'personal', null);
  expect((await getSubscriptions(db))[0].account).toBe('daily');
});

test('extra money can go to any account, also one you added, and merging hands its part over', async () => {
  await addAccount(db, 'Travel', '#123456', 1);
  const plan = await getPlan(db);
  await savePlan(db, { ...plan, extraPercents: { savings: 50, daily: 20, 'acc-1': 30 } });
  expect((await getPlan(db)).extraPercents).toEqual({ savings: 50, daily: 20, 'acc-1': 30 });
  await archiveAccount(db, 'acc-1', { to: 'daily', amount: 0, note: 'merge' });
  expect((await getPlan(db)).extraPercents).toEqual({ savings: 50, daily: 50 });
});

const merge = (from: string, to: string, amount: number) => archiveAccount(db, from, { to, amount, note: 'merge' });

test('Personal merged into Daily: its money, income, subscriptions, cards and places come along', async () => {
  await recordSalary(db, 1_300_000);
  await updateSource(db, 1, { name: 'CIB', identifier: '3906', accounts: ['personal', 'growth'] });
  await recordSpend(db, { accountKey: 'personal', amount: 5000, merchant: 'Cinema' });
  const sub = await netflix();
  await markPaid(db, sub);
  await merge('personal', 'daily', await left(db, 'personal'));

  expect(await left(db, 'daily')).toBe(200_000 + 200_000 - 5000 - 20000);
  const plan = await getPlan(db);
  expect([plan.amounts.daily, plan.shares]).toEqual([400_000, { growth: 0, savings: 67, buffer: 33 }]);
  expect((await getSubscriptions(db))[0].account).toBe('daily');
  expect((await getSources(db))[0].accounts).toEqual(['daily', 'growth']);
  expect((await getPlaceRules(db)).cinema).toBe('daily');
  // What was paid from Personal before still says so, and can still be undone.
  expect((await getPot(db)).payments.get(sub.id)?.account).toBe('personal');
  await markUnpaid(db, sub.id);
  expect((await getSubscriptions(db))[0].renewsOn).toBe(sub.renewsOn);
});

test('an overspent account merged into another takes its debt along', async () => {
  await recordExtra(db, 50000, null, Date.now(), null, 'daily');
  await recordSpend(db, { accountKey: 'personal', amount: 8000 });
  await merge('personal', 'daily', -8000);
  expect(await left(db, 'daily')).toBe(42000);
});

test('an account deleted into Savings leaves its cards, places and subscriptions out of Savings', async () => {
  await updateSource(db, 1, { name: 'CIB', identifier: '3906', accounts: ['growth'] });
  await recordSpend(db, { accountKey: 'growth', amount: 5000, merchant: 'Udemy' });
  await netflix(0, 'Udemy', 'growth');
  await merge('growth', 'savings', 0);
  expect((await getSources(db))[0].accounts).toEqual([]);
  expect(await getPlaceRules(db)).toEqual({});
  expect((await getSubscriptions(db))[0].account).toBe('personal');
});
