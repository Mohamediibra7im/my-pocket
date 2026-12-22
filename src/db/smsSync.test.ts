// The whole path from the phone's inbox to balances, on a real SQLite database.
import type { SQLiteDatabase } from 'expo-sqlite';
import { setMainAccount } from './flags';
import {
  addSource,
  archiveAccount,
  confirmSpendReview,
  deleteTransaction,
  getBalances,
  getRecent,
  getReviewItems,
  getSources,
  recordSpend,
  updateSource,
} from './repo';
import { exportBackup, restoreBackup } from './backup';
import { initializeDatabase } from './schema';
import { rereadSms, syncSms, turnOnSms } from './smsSync';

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

const mockInbox: { from: string; body: string; date: number }[] = [];
jest.mock('../../modules/sms-reader', () => ({
  SmsReader: {
    hasPermission: () => true,
    requestPermission: async () => true,
    readSince: async (since: number) => mockInbox.filter((m) => m.date > since),
  },
}));
// The app's own screens and database driver aren't needed: the test brings its own database.
jest.mock('expo-sqlite', () => ({ openDatabaseAsync: async () => null, useSQLiteContext: () => null }));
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
  mockShown.length = 0;
  db = openDb();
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
  await add('Card 3906: EGP 60.00 at NOON', 1);
  mockStore.delete('sms-parser');
  await syncSms(db);
  expect((await getReviewItems(db)).map((r) => r.raw_text)).toEqual(['Card 3906: EGP 60.00 at NOON']);
});
