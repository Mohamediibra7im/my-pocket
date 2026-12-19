// The backup file: every table, as rows, with a header to recognise it.
import { defineStrings } from '../i18n/lang';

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

const s = defineStrings({
  en: {
    notBackup: 'This file is not a My Pocket backup',
    newer: 'This backup comes from a newer version of the app. Update the app first.',
    missing: (table: string) => `The backup is missing its ${table}`,
    tables: {} as Partial<Record<BackupTable, string>>,
  },
  ar: {
    notBackup: 'هذا الملف ليس نسخة احتياطية من محفظتي',
    newer: 'هذه النسخة من إصدار أحدث من التطبيق. حدّث التطبيق أولًا.',
    missing: (table: string) => `ينقص النسخة الاحتياطية جزء: ${table}`,
    tables: {
      accounts: 'الحسابات',
      sources: 'البطاقات والمحافظ',
      schedules: 'التذكيرات',
      subscriptions: 'الاشتراكات',
      transactions: 'الحركات',
      pot_moves: 'حركات الاشتراكات',
      place_rules: 'قواعد الأماكن',
      expected: 'الأموال المتوقعة',
      goals: 'الأهداف',
      debts: 'الديون',
    },
  },
});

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
  if (typeof data !== 'object' || data === null) return { ok: false, error: s.notBackup };
  const b = data as Partial<Backup>;
  if (b.app !== 'my-pocket' || typeof b.schemaVersion !== 'number' || typeof b.tables !== 'object' || !b.tables) {
    return { ok: false, error: s.notBackup };
  }
  if (b.schemaVersion > currentSchema) {
    return { ok: false, error: s.newer };
  }
  // Backups made before expected money existed simply have none.
  b.tables.expected ??= [];
  b.tables.goals ??= [];
  b.tables.debts ??= [];
  for (const t of BACKUP_TABLES) {
    if (!Array.isArray(b.tables[t])) return { ok: false, error: s.missing(s.tables[t] ?? t.replace('_', ' ')) };
  }
  return { ok: true, backup: b as Backup };
}

/** "my-pocket-backup-2026-12-17.json" */
export const backupFileName = (date = new Date()) =>
  `my-pocket-backup-${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}.json`;
