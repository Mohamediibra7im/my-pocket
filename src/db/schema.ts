import type { SQLiteDatabase } from 'expo-sqlite';
import { defaultPlan, sharesFromAmounts, type AccountKey, type BuiltInKey } from '../core/budget';
import { defineStrings } from '../i18n/lang';

export const DATABASE = 'mypocket.db';
export const SCHEMA_VERSION = 10;
const LATEST = SCHEMA_VERSION;

export type ScheduleKey = 'salary' | 'family' | 'savings' | 'buffer';

export const scheduleNames: Record<ScheduleKey, string> = defineStrings({
  en: {
    salary: 'Salary arrives',
    family: 'Send to family',
    savings: 'Move to savings',
    buffer: 'Move to buffer',
  },
  ar: {
    salary: 'وصول الراتب',
    family: 'الإرسال للعائلة',
    savings: 'النقل للادخار',
    buffer: 'النقل للاحتياطي',
  },
});

// 'sweep' is no longer used, but older versions of the app expect its row.
const defaultScheduleDays: Record<ScheduleKey | 'sweep', number> = { salary: 20, family: 1, savings: 20, buffer: 20, sweep: 19 };

// Built-in accounts keep a null name in the database, so they always show in the current language.
export const accountNames: Record<BuiltInKey, string> = defineStrings({
  en: { family: 'Family', daily: 'Daily', personal: 'Personal', growth: 'Growth', savings: 'Savings', buffer: 'Buffer' },
  ar: {
    family: 'العائلة',
    daily: 'اليومي',
    personal: 'الشخصي',
    growth: 'التطوير',
    savings: 'الادخار',
    buffer: 'الاحتياطي',
  },
});

/**
 * Money is stored in piasters. A balance is never stored: it is summed from transactions.
 * - A salary or extra deposit is one row with no account, plus one "allocation" row per account.
 * - Spending is an "out" row on one account.
 */
export function initializeDatabase(db: SQLiteDatabase): Promise<void> {
  // The app opening while a new SMS is being read: one upgrade at a time, the second finds it done.
  const run = setup.then(() => prepare(db));
  setup = run.catch(() => {});
  return run;
}
let setup: Promise<unknown> = Promise.resolve();

async function prepare(db: SQLiteDatabase) {
  await db.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');

  const version = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  if (version === null) throw new Error('Could not read the database schema version');
  if (version.user_version > LATEST) throw new Error('Database schema is newer than this app supports');
  if (version.user_version < LATEST) await migrate(db, version.user_version);
  await ensureColumns(db);
}

/**
 * Accounts that take a share of what's left after the fixed amounts (null: fixed). Added by checking
 * the column rather than the schema version, so the APK's own older code keeps opening the database.
 */
export async function ensureColumns(db: SQLiteDatabase) {
  // A subscription payment remembers the renewal date and trial it replaced, so it can be undone.
  const potColumns = (await db.getAllAsync<{ name: string }>('PRAGMA table_info(pot_moves)')).map((c) => c.name);
  if (!potColumns.includes('prev_renews_on')) {
    await db.execAsync('ALTER TABLE pot_moves ADD COLUMN prev_renews_on TEXT; ALTER TABLE pot_moves ADD COLUMN prev_trial INTEGER;');
  }
  // The account that pays a subscription (null: from before you could choose, see usualPayer).
  const subColumns = (await db.getAllAsync<{ name: string }>('PRAGMA table_info(subscriptions)')).map((c) => c.name);
  if (!subColumns.includes('account')) await db.execAsync('ALTER TABLE subscriptions ADD COLUMN account TEXT');
  // Debts, and the movements that pay them (null: not a debt payment).
  await db.execAsync(`
    CREATE TABLE IF NOT EXISTS debts (
      id INTEGER PRIMARY KEY NOT NULL,
      name TEXT NOT NULL,
      direction TEXT NOT NULL CHECK (direction IN ('owe', 'owed')),
      total INTEGER NOT NULL CHECK (total > 0),     -- piasters
      due_on TEXT,                                   -- "2027-01-05", optional
      note TEXT,
      created_at INTEGER NOT NULL
    );
  `);
  const debtColumns = (await db.getAllAsync<{ name: string }>('PRAGMA table_info(debts)')).map((c) => c.name);
  if (!debtColumns.includes('due_on')) await db.execAsync('ALTER TABLE debts ADD COLUMN due_on TEXT');
  if (!debtColumns.includes('note')) await db.execAsync('ALTER TABLE debts ADD COLUMN note TEXT');
  const txColumns = (await db.getAllAsync<{ name: string }>('PRAGMA table_info(transactions)')).map((c) => c.name);
  if (!txColumns.includes('debt_id')) await db.execAsync('ALTER TABLE transactions ADD COLUMN debt_id INTEGER');
  // What a bank message's payment took off the debt, when you linked it (null: its amount without InstaPay's fee).
  if (!txColumns.includes('debt_paid')) await db.execAsync('ALTER TABLE transactions ADD COLUMN debt_paid INTEGER');
  // Income you sent to one account instead of splitting it (null: split).
  if (!txColumns.includes('to_account')) await db.execAsync('ALTER TABLE transactions ADD COLUMN to_account TEXT');
  // What kind of money came in (core/incomeTypes); null on rows from before types existed.
  if (!txColumns.includes('income_type')) await db.execAsync('ALTER TABLE transactions ADD COLUMN income_type TEXT');
  // 1: read from a notification of the bank's app, so an SMS about the same payment can take its place.
  if (!txColumns.includes('from_app')) {
    await db.execAsync('ALTER TABLE transactions ADD COLUMN from_app INTEGER NOT NULL DEFAULT 0');
  }
  // The accounts each card or wallet pays from, as "daily,acc-1" (empty: any).
  const sourceColumns = (await db.getAllAsync<{ name: string }>('PRAGMA table_info(sources)')).map((c) => c.name);
  if (!sourceColumns.includes('accounts')) await db.execAsync('ALTER TABLE sources ADD COLUMN accounts TEXT');
  await fillCardAccounts(db);
  const columns = await db.getAllAsync<{ name: string }>('PRAGMA table_info(accounts)');
  // When you deleted an account (null: in use). Its past movements keep showing its name.
  if (!columns.some((c) => c.name === 'archived_at')) await db.execAsync('ALTER TABLE accounts ADD COLUMN archived_at INTEGER');
  if (columns.some((c) => c.name === 'share')) return;
  await db.execAsync('ALTER TABLE accounts ADD COLUMN share INTEGER');
  await convertToShares(db);
}

/** Cards from before they had accounts (this phone's, or an old backup's): Savings and Buffer cards keep theirs. */
export async function fillCardAccounts(db: SQLiteDatabase) {
  await db.execAsync(
    "UPDATE sources SET accounts = CASE WHEN kind IN ('savings', 'buffer') THEN kind ELSE '' END WHERE accounts IS NULL",
  );
}

/**
 * Turns an old split of fixed amounts into fixed needs and shares. Only for data from before shares
 * existed (a new column, an old backup): all-fixed can also be a choice you made.
 */
export async function convertToShares(db: SQLiteDatabase) {
  const rows = await db.getAllAsync<{ key: AccountKey; monthly_amount: number }>(
    'SELECT key, monthly_amount FROM accounts',
  );
  if (rows.length === 0) return;
  const shares = sharesFromAmounts(
    Object.fromEntries(rows.map((r) => [r.key, r.monthly_amount])) as Record<AccountKey, number>,
  );
  await db.withTransactionAsync(async () => {
    for (const [key, share] of Object.entries(shares)) {
      await db.runAsync('UPDATE accounts SET share = ? WHERE key = ?', share ?? 0, key);
    }
  });
}

async function migrate(db: SQLiteDatabase, from: number) {
  const version = { user_version: from };
  await db.withTransactionAsync(async () => {
    if (version.user_version < 1) {
      await db.execAsync(`
        CREATE TABLE sources (
          id INTEGER PRIMARY KEY NOT NULL,
          name TEXT NOT NULL,
          identifier TEXT NOT NULL,           -- last 4 card digits or wallet number
          kind TEXT NOT NULL CHECK (kind IN ('main', 'savings', 'buffer', 'cash'))  -- replaced by accounts
        );
        CREATE TABLE accounts (
          key TEXT PRIMARY KEY NOT NULL,
          monthly_amount INTEGER NOT NULL,
          extra_percent INTEGER NOT NULL DEFAULT 0,
          position INTEGER NOT NULL
        );
        CREATE TABLE transactions (
          id INTEGER PRIMARY KEY NOT NULL,
          created_at INTEGER NOT NULL,        -- unix ms
          kind TEXT NOT NULL CHECK (kind IN ('salary', 'extra', 'allocation', 'spend', 'transfer')),
          direction TEXT CHECK (direction IN ('in', 'out')),
          amount INTEGER,                     -- piasters; null when a message had no readable amount
          account_key TEXT REFERENCES accounts(key),
          source_id INTEGER REFERENCES sources(id),
          merchant TEXT,
          status TEXT NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed', 'review')),
          raw_text TEXT
        );
        CREATE INDEX transactions_created_at ON transactions (created_at);
        CREATE TABLE place_rules (
          merchant TEXT PRIMARY KEY NOT NULL,
          account_key TEXT NOT NULL REFERENCES accounts(key)
        );
      `);
      const keys = Object.keys(defaultPlan.amounts) as AccountKey[];
      for (const [position, key] of keys.entries()) {
        const extra =
          key in defaultPlan.extraPercents
            ? defaultPlan.extraPercents[key as keyof typeof defaultPlan.extraPercents]
            : 0;
        await db.runAsync(
          'INSERT INTO accounts (key, monthly_amount, extra_percent, position) VALUES (?, ?, ?, ?)',
          key,
          defaultPlan.amounts[key],
          extra,
          position,
        );
      }
    }
    if (version.user_version < 2) {
      // Day of the month for each reminder; the user can change any of them.
      await db.execAsync(`
        CREATE TABLE schedules (
          key TEXT PRIMARY KEY NOT NULL,
          day INTEGER NOT NULL CHECK (day BETWEEN 1 AND 31)
        );
      `);
      for (const [key, day] of Object.entries(defaultScheduleDays)) {
        await db.runAsync('INSERT INTO schedules (key, day) VALUES (?, ?)', key, day);
      }
    }
    if (version.user_version < 3) {
      // The subscriptions pot only earmarks money: pot_moves never change a balance.
      // Paying a subscription is also a real 'spend' row on the account that pays it.
      await db.execAsync(`
        CREATE TABLE subscriptions (
          id INTEGER PRIMARY KEY NOT NULL,
          name TEXT NOT NULL,
          price INTEGER NOT NULL,
          cycle TEXT NOT NULL CHECK (cycle IN ('monthly', 'yearly')),
          renews_on TEXT NOT NULL,            -- YYYY-MM-DD
          trial INTEGER NOT NULL DEFAULT 0,
          cancelled INTEGER NOT NULL DEFAULT 0
        );
        CREATE TABLE pot_moves (
          id INTEGER PRIMARY KEY NOT NULL,
          created_at INTEGER NOT NULL,
          amount INTEGER NOT NULL,            -- positive: saved into the pot; negative: paid out
          subscription_id INTEGER REFERENCES subscriptions(id)
        );
      `);
    }
    if (version.user_version < 4) {
      // Each reminder also has a time of day, in minutes since midnight (default 9:00 AM).
      await db.execAsync(
        'ALTER TABLE schedules ADD COLUMN minute INTEGER NOT NULL DEFAULT 540 CHECK (minute BETWEEN 0 AND 1439)',
      );
    }
    if (version.user_version < 5) {
      // Rows that belong to another row: a salary's split, or the receiving side of a transfer.
      // Deleting the parent deletes them too.
      await db.execAsync(`
        ALTER TABLE transactions ADD COLUMN parent_id INTEGER REFERENCES transactions(id);
        UPDATE transactions SET parent_id = (
          SELECT p.id FROM transactions p
           WHERE p.kind IN ('salary', 'extra') AND p.created_at = transactions.created_at
           ORDER BY p.id LIMIT 1
        ) WHERE kind = 'allocation';
      `);
    }
    if (version.user_version < 6) {
      // Your own name and colour for each account; empty means the default.
      await db.execAsync(`
        ALTER TABLE accounts ADD COLUMN name TEXT;
        ALTER TABLE accounts ADD COLUMN color TEXT;
      `);
    }
    if (version.user_version < 7) {
      // Money you know is coming (a freelance payment, say). received_at is set once it arrives.
      await db.execAsync(`
        CREATE TABLE expected (
          id INTEGER PRIMARY KEY NOT NULL,
          name TEXT NOT NULL,
          amount INTEGER NOT NULL CHECK (amount > 0),  -- piasters
          due_on TEXT NOT NULL,                        -- yyyy-mm-dd
          received_at INTEGER
        );
      `);
    }
    if (version.user_version < 8) {
      // A goal sets aside part of what's in Savings; no money moves.
      await db.execAsync(`
        CREATE TABLE goals (
          id INTEGER PRIMARY KEY NOT NULL,
          name TEXT NOT NULL,
          target INTEGER NOT NULL CHECK (target > 0),  -- piasters
          saved INTEGER NOT NULL DEFAULT 0 CHECK (saved >= 0)
        );
      `);
    }
    if (version.user_version < 9) {
      // Learn each place's account from spending saved before places were remembered (latest wins).
      await db.execAsync(`
        INSERT OR REPLACE INTO place_rules (merchant, account_key)
          SELECT lower(trim(merchant)), account_key FROM transactions
           WHERE kind = 'spend' AND merchant IS NOT NULL AND trim(merchant) != '' AND account_key IS NOT NULL
           ORDER BY created_at, id;
      `);
    }
    if (version.user_version < 10) {
      // The logo or icon you picked for a subscription (a key from core/services); empty means its initial.
      await db.execAsync('ALTER TABLE subscriptions ADD COLUMN icon TEXT');
    }
    await db.execAsync(`PRAGMA user_version = ${LATEST}`);
  });
}
