import { BACKUP_TABLES, backupFileName, checkBackup } from './backup';

const good = {
  app: 'my-pocket',
  schemaVersion: 6,
  exportedAt: '2026-12-17T10:00:00.000Z',
  tables: Object.fromEntries(BACKUP_TABLES.map((t) => [t, []])),
};

test('accepts a backup from this version or an older one', () => {
  expect(checkBackup(good, 6).ok).toBe(true);
  expect(checkBackup({ ...good, schemaVersion: 3 }, 6).ok).toBe(true);
});

test('refuses anything that is not a My Pocket backup', () => {
  expect(checkBackup(null, 6)).toEqual({ ok: false, error: 'This file is not a My Pocket backup' });
  expect(checkBackup({ hello: 1 }, 6)).toEqual({ ok: false, error: 'This file is not a My Pocket backup' });
});

test('refuses a backup from a newer app', () => {
  expect(checkBackup({ ...good, schemaVersion: 7 }, 6)).toEqual({
    ok: false,
    error: 'This backup comes from a newer version of the app. Update the app first.',
  });
});

test('refuses a backup with a table missing', () => {
  const { transactions: _, ...rest } = good.tables;
  expect(checkBackup({ ...good, tables: rest }, 6)).toEqual({
    ok: false,
    error: 'The backup is missing its transactions',
  });
});

test('names the file by date', () => {
  expect(backupFileName(new Date(2026, 11, 17))).toBe('my-pocket-backup-2026-12-17.json');
});

test('a backup from before expected money still restores', () => {
  const old = {
    app: 'my-pocket',
    schemaVersion: 6,
    exportedAt: '',
    tables: {
      accounts: [],
      sources: [],
      schedules: [],
      subscriptions: [],
      transactions: [],
      pot_moves: [],
      place_rules: [],
    },
  };
  const result = checkBackup(old, 7);
  expect(result.ok && result.backup.tables.expected).toEqual([]);
  expect(result.ok && result.backup.tables.goals).toEqual([]);
});
