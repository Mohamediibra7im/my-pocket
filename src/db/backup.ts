import type { SQLiteDatabase } from 'expo-sqlite';
import { BACKUP_TABLES, type Backup, type BackupTable } from '../core/backup';
import { convertToShares, fillCardAccounts, SCHEMA_VERSION } from './schema';

export async function exportBackup(db: SQLiteDatabase): Promise<Backup> {
  const tables = {} as Backup['tables'];
  for (const t of BACKUP_TABLES) {
    // Table names come from a fixed list, never from the user.
    tables[t] = await db.getAllAsync<Record<string, unknown>>(`SELECT * FROM ${t} ORDER BY rowid`);
  }
  return { app: 'my-pocket', schemaVersion: SCHEMA_VERSION, exportedAt: new Date().toISOString(), tables };
}

// Children are deleted before their parents and inserted after them.
const deleteOrder: BackupTable[] = [
  'goals',
  'debts',
  'expected',
  'pot_moves',
  'place_rules',
  'transactions',
  'subscriptions',
  'sources',
  'schedules',
  'accounts',
];
const insertOrder: BackupTable[] = [
  'accounts',
  'debts',
  'schedules',
  'sources',
  'subscriptions',
  'transactions',
  'pot_moves',
  'place_rules',
  'expected',
  'goals',
];

/**
 * Replaces everything with the backup, in one transaction: if anything fails, nothing changes.
 * Older backups may lack newer columns; those get their defaults.
 */
export async function restoreBackup(db: SQLiteDatabase, backup: Backup) {
  await db.withTransactionAsync(async () => {
    await db.execAsync('PRAGMA defer_foreign_keys = ON');
    for (const t of deleteOrder) await db.execAsync(`DELETE FROM ${t}`);
    for (const t of insertOrder) {
      const known = new Set((await db.getAllAsync<{ name: string }>(`PRAGMA table_info(${t})`)).map((c) => c.name));
      for (const row of backup.tables[t]) {
        const cols = Object.keys(row).filter((c) => known.has(c));
        if (!cols.length) continue;
        await db.runAsync(
          `INSERT INTO ${t} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`,
          cols.map((c) => row[c] as string | number | null),
        );
      }
    }
  });
  await fillCardAccounts(db);
  // A backup from before shares existed has only fixed amounts: split them the new way.
  if (backup.tables.accounts.length > 0 && !backup.tables.accounts.some((r) => 'share' in r)) {
    await convertToShares(db);
  }
}
