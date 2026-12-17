import type { SQLiteDatabase } from 'expo-sqlite';
import { defaultPlan, type AccountKey } from '../core/budget';

const LATEST = 1;

export const accountNames: Record<AccountKey, string> = {
  family: 'Family',
  daily: 'Daily',
  personal: 'Personal',
  growth: 'Growth',
  savings: 'Savings',
  buffer: 'Buffer',
};

/**
 * Money is stored in piasters. A balance is never stored: it is summed from transactions.
 * - A salary or extra deposit is one row with no account, plus one "allocation" row per account.
 * - Spending is an "out" row on one account.
 */
export async function initializeDatabase(db: SQLiteDatabase) {
  await db.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');

  const version = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  if (version === null) throw new Error('Could not read the database schema version');
  if (version.user_version > LATEST) throw new Error('Database schema is newer than this app supports');
  if (version.user_version === LATEST) return;

  await db.withTransactionAsync(async () => {
    if (version.user_version < 1) {
      await db.execAsync(`
        CREATE TABLE sources (
          id INTEGER PRIMARY KEY NOT NULL,
          name TEXT NOT NULL,
          identifier TEXT NOT NULL,           -- last 4 card digits or wallet number
          kind TEXT NOT NULL CHECK (kind IN ('main', 'savings', 'buffer', 'cash'))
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
        const extra = key in defaultPlan.extraPercents ? defaultPlan.extraPercents[key as keyof typeof defaultPlan.extraPercents] : 0;
        await db.runAsync(
          'INSERT INTO accounts (key, monthly_amount, extra_percent, position) VALUES (?, ?, ?, ?)',
          key,
          defaultPlan.amounts[key],
          extra,
          position,
        );
      }
    }
    await db.execAsync(`PRAGMA user_version = ${LATEST}`);
  });
}
