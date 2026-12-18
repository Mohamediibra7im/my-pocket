// The backup file: every table, as rows, with a header to recognise it.

export const BACKUP_TABLES = [
  'accounts',
  'sources',
  'schedules',
  'subscriptions',
  'transactions',
  'pot_moves',
  'place_rules',
  'expected',
  'goals',
  'debts',
] as const;
export type BackupTable = (typeof BACKUP_TABLES)[number];

export type Backup = {
  app: 'my-pocket';
  schemaVersion: number;
  exportedAt: string;
  tables: Record<BackupTable, Record<string, unknown>[]>;
};

/** Checks a file before restoring it, so a wrong or newer file never replaces your data. */
export function checkBackup(
  data: unknown,
  currentSchema: number,
): { ok: true; backup: Backup } | { ok: false; error: string } {
  if (typeof data !== 'object' || data === null) return { ok: false, error: 'This file is not a My Pocket backup' };
  const b = data as Partial<Backup>;
  if (b.app !== 'my-pocket' || typeof b.schemaVersion !== 'number' || typeof b.tables !== 'object' || !b.tables) {
    return { ok: false, error: 'This file is not a My Pocket backup' };
  }
  if (b.schemaVersion > currentSchema) {
    return { ok: false, error: 'This backup comes from a newer version of the app. Update the app first.' };
  }
  // Backups made before expected money existed simply have none.
  b.tables.expected ??= [];
  b.tables.goals ??= [];
  b.tables.debts ??= [];
  for (const t of BACKUP_TABLES) {
    if (!Array.isArray(b.tables[t])) return { ok: false, error: `The backup is missing its ${t.replace('_', ' ')}` };
  }
  return { ok: true, backup: b as Backup };
}

/** "my-pocket-backup-2026-12-17.json" */
export const backupFileName = (date = new Date()) =>
  `my-pocket-backup-${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}.json`;
