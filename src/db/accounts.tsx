import { useSQLiteContext, type SQLiteDatabase } from 'expo-sqlite';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { AccountKey } from '../core/budget';
import { accountColors as defaultColors } from '../theme';
import { accountNames as defaultNames } from './schema';

type AccountMeta = {
  names: Record<AccountKey, string>;
  colors: Record<AccountKey, string>;
  save: (key: AccountKey, name: string, color: string) => Promise<void>;
  /** Re-read from the database (after a restore). */
  reload: () => Promise<void>;
};

const fallback: AccountMeta = {
  names: defaultNames,
  colors: defaultColors,
  save: async () => {},
  reload: async () => {},
};
const AccountsContext = createContext<AccountMeta>(fallback);

async function readMeta(db: SQLiteDatabase) {
  const rows = await db.getAllAsync<{ key: AccountKey; name: string | null; color: string | null }>(
    'SELECT key, name, color FROM accounts',
  );
  return {
    names: { ...defaultNames, ...Object.fromEntries(rows.filter((r) => r.name).map((r) => [r.key, r.name])) },
    colors: { ...defaultColors, ...Object.fromEntries(rows.filter((r) => r.color).map((r) => [r.key, r.color])) },
  };
}

/** Loads your account names and colours once and shares them with every screen. */
export function AccountsProvider({ children }: { children: ReactNode }) {
  const db = useSQLiteContext();
  const [meta, setMeta] = useState({ names: defaultNames, colors: defaultColors });

  const load = useCallback(() => readMeta(db).then(setMeta), [db]);

  useEffect(() => {
    readMeta(db).then(setMeta);
  }, [db]);

  const save = useCallback(
    async (key: AccountKey, name: string, color: string) => {
      await db.runAsync('UPDATE accounts SET name = ?, color = ? WHERE key = ?', name, color, key);
      await load();
    },
    [db, load],
  );

  return <AccountsContext.Provider value={{ ...meta, save, reload: load }}>{children}</AccountsContext.Provider>;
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
