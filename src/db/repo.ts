import type { SQLiteDatabase } from 'expo-sqlite';
import { splitExtra, splitSalary, type AccountKey, type ExtraKey, type Plan } from '../core/budget';
import type { ScheduleKey } from './schema';

export type AccountRow = { key: AccountKey; monthly_amount: number; extra_percent: number; position: number };

export type AccountBalance = {
  key: AccountKey;
  /** Money given to this account in the current cycle. */
  allocated: number;
  /** Money left: allocated minus what was spent. */
  left: number;
};

export async function getPlan(db: SQLiteDatabase): Promise<Plan> {
  const rows = await db.getAllAsync<AccountRow>('SELECT * FROM accounts ORDER BY position');
  const amounts = Object.fromEntries(rows.map((r) => [r.key, r.monthly_amount])) as Plan['amounts'];
  const extraPercents = Object.fromEntries(
    rows.filter((r) => r.extra_percent > 0).map((r) => [r.key, r.extra_percent]),
  ) as Plan['extraPercents'];
  return { amounts, extraPercents };
}

/** The current cycle starts at the latest salary. Null before the first salary. */
export async function getCycleStart(db: SQLiteDatabase): Promise<number | null> {
  const row = await db.getFirstAsync<{ at: number | null }>(
    "SELECT MAX(created_at) AS at FROM transactions WHERE kind = 'salary' AND status = 'confirmed'",
  );
  return row?.at ?? null;
}

export async function getBalances(db: SQLiteDatabase): Promise<AccountBalance[]> {
  const since = (await getCycleStart(db)) ?? 0;
  return db.getAllAsync<AccountBalance>(
    `SELECT a.key AS key,
            COALESCE(SUM(CASE WHEN t.kind = 'allocation' THEN t.amount END), 0) AS allocated,
            COALESCE(SUM(CASE WHEN t.direction = 'in' THEN t.amount WHEN t.direction = 'out' THEN -t.amount END), 0) AS left
       FROM accounts a
       LEFT JOIN transactions t
         ON t.account_key = a.key AND t.status = 'confirmed' AND t.created_at >= ?
      GROUP BY a.key
      ORDER BY a.position`,
    since,
  );
}

async function allocate(db: SQLiteDatabase, parts: Partial<Record<AccountKey, number>>, at: number) {
  for (const [key, amount] of Object.entries(parts)) {
    if (!amount) continue;
    await db.runAsync(
      "INSERT INTO transactions (created_at, kind, direction, amount, account_key) VALUES (?, 'allocation', 'in', ?, ?)",
      at,
      amount,
      key,
    );
  }
}

/** A salary starts a new cycle and is split across the accounts. */
export async function recordSalary(
  db: SQLiteDatabase,
  amount: number,
  sourceId: number | null = null,
  at = Date.now(),
) {
  const plan = await getPlan(db);
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      "INSERT INTO transactions (created_at, kind, direction, amount, source_id) VALUES (?, 'salary', 'in', ?, ?)",
      at,
      amount,
      sourceId,
    );
    await allocate(db, splitSalary(amount, plan), at);
  });
}

/** Raises and freelance money are split by the extra percentages. */
export async function recordExtra(db: SQLiteDatabase, amount: number, sourceId: number | null = null, at = Date.now()) {
  const plan = await getPlan(db);
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      "INSERT INTO transactions (created_at, kind, direction, amount, source_id) VALUES (?, 'extra', 'in', ?, ?)",
      at,
      amount,
      sourceId,
    );
    await allocate(db, splitExtra(amount, plan.extraPercents as Record<ExtraKey, number>), at);
  });
}

export async function recordSpend(
  db: SQLiteDatabase,
  spend: { accountKey: AccountKey; amount: number; merchant?: string | null; sourceId?: number | null },
  at = Date.now(),
) {
  await db.runAsync(
    "INSERT INTO transactions (created_at, kind, direction, amount, account_key, merchant, source_id) VALUES (?, 'spend', 'out', ?, ?, ?, ?)",
    at,
    spend.amount,
    spend.accountKey,
    spend.merchant ?? null,
    spend.sourceId ?? null,
  );
}

export type RecentTransaction = {
  id: number;
  created_at: number;
  kind: 'salary' | 'extra' | 'spend' | 'transfer';
  direction: 'in' | 'out' | null;
  amount: number | null;
  account_key: AccountKey | null;
  merchant: string | null;
  status: 'confirmed' | 'review';
};

/** Latest money movements, without the internal allocation rows. */
export async function getRecent(db: SQLiteDatabase, limit = 10): Promise<RecentTransaction[]> {
  return db.getAllAsync<RecentTransaction>(
    `SELECT id, created_at, kind, direction, amount, account_key, merchant, status
       FROM transactions WHERE kind != 'allocation'
      ORDER BY created_at DESC, id DESC LIMIT ?`,
    limit,
  );
}

export type Source = { id: number; name: string; identifier: string; kind: 'main' | 'savings' | 'buffer' | 'cash' };

export function getSources(db: SQLiteDatabase): Promise<Source[]> {
  return db.getAllAsync<Source>('SELECT * FROM sources ORDER BY id');
}

export async function addSource(db: SQLiteDatabase, source: Omit<Source, 'id'>) {
  await db.runAsync(
    'INSERT INTO sources (name, identifier, kind) VALUES (?, ?, ?)',
    source.name,
    source.identifier,
    source.kind,
  );
}

/** Past transactions keep their amounts; they just lose the link to the removed source. */
export async function removeSource(db: SQLiteDatabase, id: number) {
  await db.withTransactionAsync(async () => {
    await db.runAsync('UPDATE transactions SET source_id = NULL WHERE source_id = ?', id);
    await db.runAsync('DELETE FROM sources WHERE id = ?', id);
  });
}

/** Saves the fixed amounts and extra percentages. Applies from the next salary. */
export async function savePlan(db: SQLiteDatabase, plan: Plan) {
  await db.withTransactionAsync(async () => {
    for (const [key, amount] of Object.entries(plan.amounts)) {
      const percent = plan.extraPercents[key as ExtraKey] ?? 0;
      await db.runAsync(
        'UPDATE accounts SET monthly_amount = ?, extra_percent = ? WHERE key = ?',
        amount,
        percent,
        key,
      );
    }
  });
}

export async function getSchedules(db: SQLiteDatabase): Promise<Record<ScheduleKey, number>> {
  const rows = await db.getAllAsync<{ key: ScheduleKey; day: number }>('SELECT key, day FROM schedules');
  return Object.fromEntries(rows.map((r) => [r.key, r.day])) as Record<ScheduleKey, number>;
}

export async function saveSchedules(db: SQLiteDatabase, days: Record<ScheduleKey, number>) {
  await db.withTransactionAsync(async () => {
    for (const [key, day] of Object.entries(days)) {
      await db.runAsync('UPDATE schedules SET day = ? WHERE key = ?', day, key);
    }
  });
}
