import { useSQLiteContext, type SQLiteDatabase } from 'expo-sqlite';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { isSpending, type AccountKey } from '../core/budget';
import { accountColors } from '../theme';
import { getMainAccount, setMainAccount } from './flags';
import { addAccount, archiveAccount } from './repo';
import { accountNames } from './schema';
import { isArabic } from '../i18n/lang';

const defaultNames: Record<AccountKey, string> = accountNames;
// Older versions stored the English default name when an account was only recoloured: treat it as unset.
const oldDefaults: Record<string, string> = {
  family: 'Family',
  daily: 'Daily',
  personal: 'Personal',
  growth: 'Growth',
  savings: 'Savings',
  buffer: 'Buffer',
};
const ownName = (key: AccountKey, name: string | null) => (name && name !== oldDefaults[key] ? name : null);
const defaultColors: Record<AccountKey, string> = accountColors;
const defaultKeys = Object.keys(defaultNames);
// Most spending comes from these, so they come first in "From" chips; accounts you added follow.
const spendOrder = ['daily', 'personal', 'growth', 'family', 'buffer', 'savings'];
const bySpendOrder = (keys: AccountKey[]) => [
  ...spendOrder.filter((k) => keys.includes(k)),
  ...keys.filter((k) => !spendOrder.includes(k)),
];

type AccountMeta = {
  /** Every account's name and colour, deleted ones too, so past movements still show them. */
  names: Record<AccountKey, string>;
  colors: Record<AccountKey, string>;
  /** The accounts in use, in their order. Lists, chips and the split use these. */
  keys: AccountKey[];
  /** The same accounts, the ones you spend from most first. */
  spendKeys: AccountKey[];
  /** The account clear bank messages are recorded on by themselves; null until you choose one. */
  main: AccountKey | null;
  setMain: (key: AccountKey | null) => Promise<void>;
  save: (key: AccountKey, name: string, color: string) => Promise<void>;
  add: (name: string, color: string) => Promise<void>;
  /** Deletes an account into another (see archiveAccount). */
  remove: (key: AccountKey, move: { to: AccountKey; amount: number; note: string } | null) => Promise<void>;
  /** Re-read from the database (after a restore). */
  reload: () => Promise<void>;
};

const fallback: AccountMeta = {
  names: defaultNames,
  colors: defaultColors,
  keys: defaultKeys,
  spendKeys: bySpendOrder(defaultKeys),
  main: null,
  setMain: async () => {},
  save: async () => {},
  add: async () => {},
  remove: async () => {},
  reload: async () => {},
};
const AccountsContext = createContext<AccountMeta>(fallback);

/** Account names, colours and order, for screens and for work done with no screen open. */
export async function readMeta(db: SQLiteDatabase) {
  const stored = await getMainAccount();
  const rows = await db.getAllAsync<{ key: AccountKey; name: string | null; color: string | null; archived_at: number | null }>(
    'SELECT key, name, color, archived_at FROM accounts ORDER BY position',
  );
  const keys = rows.filter((r) => r.archived_at === null).map((r) => r.key);
  return {
    names: {
      ...defaultNames,
      ...Object.fromEntries(rows.map((r) => [r.key, ownName(r.key, r.name) || defaultNames[r.key] || (isArabic ? 'حساب' : 'Account')])),
    },
    colors: {
      ...defaultColors,
      ...Object.fromEntries(rows.map((r) => [r.key, r.color || defaultColors[r.key] || palette[palette.length - 1]])),
    },
    keys,
    spendKeys: bySpendOrder(keys),
    // A deleted account is no longer the main one.
    main: stored && keys.includes(stored) ? stored : null,
  };
}

/** Loads your account names and colours once and shares them with every screen. */
export function AccountsProvider({ children }: { children: ReactNode }) {
  const db = useSQLiteContext();
  const [meta, setMeta] = useState({
    names: fallback.names,
    colors: fallback.colors,
    keys: fallback.keys,
    spendKeys: fallback.spendKeys,
    main: fallback.main,
  });

  const load = useCallback(() => readMeta(db).then(setMeta), [db]);

  useEffect(() => {
    readMeta(db).then(setMeta);
  }, [db]);

  const save = useCallback(
    async (key: AccountKey, name: string, color: string) => {
      // A built-in account keeps its default name as null, so it follows the language.
      const stored = name === defaultNames[key] ? null : name;
      await db.runAsync('UPDATE accounts SET name = ?, color = ? WHERE key = ?', stored, color, key);
      await load();
    },
    [db, load],
  );

  const setMain = useCallback(
    async (key: AccountKey | null) => {
      await setMainAccount(key);
      await load();
    },
    [load],
  );

  const add = useCallback(
    async (name: string, color: string) => {
      await addAccount(db, name, color);
      await load();
    },
    [db, load],
  );

  const remove = useCallback(
    async (key: AccountKey, move: { to: AccountKey; amount: number; note: string } | null) => {
      await archiveAccount(db, key, move);
      // Merged into another account you spend from: clear bank messages keep recording themselves, there.
      if (move && isSpending(move.to) && (await getMainAccount()) === key) await setMainAccount(move.to);
      await load();
    },
    [db, load],
  );

  return (
    <AccountsContext.Provider value={{ ...meta, setMain, save, add, remove, reload: load }}>{children}</AccountsContext.Provider>
  );
}

export const useAccounts = () => useContext(AccountsContext);

/** Colours to choose from for an account. */
export const palette = [
  '#7B9BD1',
  '#E8825A',
  '#C795BF',
  '#5DB5AE',
  '#7CBE8E',
  '#EBB84A',
  '#E57A9E',
  '#9C8CE0',
  '#5FB0D6',
  '#D9A066',
  '#A3C46A',
  '#B0A79A',
];
