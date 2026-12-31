import type { SQLiteDatabase } from 'expo-sqlite';
import Storage from 'expo-sqlite/kv-store';
import { isSpending, removeFromPlan, splitIncome, type AccountKey, type Plan } from '../core/budget';
import { likelyPayments, looksLikePayment, NOTICE_WINDOW, paidBy, type Debt, type DebtDirection, type Movement } from '../core/debts';
import type { IncomeType } from '../core/incomeTypes';
import { matchBank } from '../core/banks';
import { canBePayment, feeInside, isWalletAd, messageRef, nearPayment } from '../core/parser';
import { ownTransfers, type ImportItem, type Leg, type Stray } from '../core/smsImport';
import { matchService } from '../core/services';
import { nextRenewal, usualPayer, type Cycle, type Subscription } from '../core/subscriptions';
import { defineStrings } from '../i18n/lang';
import type { ScheduleKey } from './schema';

/** Labels saved with a row (in the language in use when it was saved). */
const labels = defineStrings({
  en: {
    sameAccount: 'Pick two different accounts',
    youPaidBack: (name: string) => `Paid back ${name}`,
    theyPaidBack: (name: string) => `${name} paid you back`,
  },
  ar: {
    sameAccount: 'اختر حسابين مختلفين',
    youPaidBack: (name: string) => `سداد لـ ${name}`,
    theyPaidBack: (name: string) => `${name} سدّد لك`,
  },
});

export type AccountRow = {
  key: AccountKey;
  monthly_amount: number;
  extra_percent: number;
  position: number;
  /** Percent of what's left after the fixed amounts; null for a fixed account. */
  share: number | null;
};

export type AccountBalance = {
  key: AccountKey;
  /** Money given to this account in the current cycle. */
  allocated: number;
  /** Money you moved into it from other accounts this cycle, minus what you moved out. */
  moved: number;
  /** Money left: allocated and moved, minus what was spent. */
  left: number;
};

export async function getPlan(db: SQLiteDatabase): Promise<Plan> {
  const rows = await db.getAllAsync<AccountRow>('SELECT * FROM accounts WHERE archived_at IS NULL ORDER BY position');
  const amounts = Object.fromEntries(rows.map((r) => [r.key, r.share === null ? r.monthly_amount : 0])) as Plan['amounts'];
  const shares = Object.fromEntries(rows.filter((r) => r.share !== null).map((r) => [r.key, r.share])) as Plan['shares'];
  const extraPercents = Object.fromEntries(
    rows.filter((r) => r.extra_percent > 0).map((r) => [r.key, r.extra_percent]),
  ) as Plan['extraPercents'];
  return { amounts, shares, extraPercents };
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
            COALESCE(SUM(CASE WHEN t.kind != 'transfer' THEN 0 WHEN t.direction = 'in' THEN t.amount ELSE -t.amount END), 0) AS moved,
            COALESCE(SUM(CASE WHEN t.direction = 'in' THEN t.amount WHEN t.direction = 'out' THEN -t.amount END), 0) AS left
       FROM accounts a
       LEFT JOIN transactions t
         ON t.account_key = a.key AND t.status = 'confirmed' AND t.created_at >= ?
      WHERE a.archived_at IS NULL
      GROUP BY a.key
      ORDER BY a.position`,
    since,
  );
}

async function allocate(db: SQLiteDatabase, parentId: number, parts: Partial<Record<AccountKey, number>>, at: number) {
  for (const [key, amount] of Object.entries(parts)) {
    if (!amount) continue;
    await db.runAsync(
      "INSERT INTO transactions (created_at, kind, direction, amount, account_key, parent_id) VALUES (?, 'allocation', 'in', ?, ?, ?)",
      at,
      amount,
      key,
      parentId,
    );
  }
}

/** Money in: one row with no account, then one allocation per account it goes to. */
async function recordIncome(
  db: SQLiteDatabase,
  kind: 'salary' | 'extra',
  amount: number,
  sourceId: number | null,
  at: number,
  note: string | null,
  to: AccountKey | null,
  type: IncomeType | null = null,
) {
  const plan = await getPlan(db);
  await db.withTransactionAsync(async () => {
    const { lastInsertRowId } = await db.runAsync(
      "INSERT INTO transactions (created_at, kind, direction, amount, source_id, merchant, to_account, income_type) VALUES (?, ?, 'in', ?, ?, ?, ?, ?)",
      at,
      kind,
      amount,
      sourceId,
      note,
      to,
      type,
    );
    await allocate(db, lastInsertRowId, splitIncome(kind, amount, plan, to), at);
  });
}

/** A salary starts a new cycle and is split across the accounts, or goes to one account (`to`). */
export async function recordSalary(
  db: SQLiteDatabase,
  amount: number,
  sourceId: number | null = null,
  at = Date.now(),
  note: string | null = null,
  to: AccountKey | null = null,
) {
  await recordIncome(db, 'salary', amount, sourceId, at, note, to);
}

/** Raises and freelance money are split by the extra percentages, or go to one account (`to`). */
export async function recordExtra(
  db: SQLiteDatabase,
  amount: number,
  sourceId: number | null = null,
  at = Date.now(),
  note: string | null = null,
  to: AccountKey | null = null,
  type: IncomeType | null = null,
) {
  await recordIncome(db, 'extra', amount, sourceId, at, note, to, type);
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
  if (spend.merchant) await rememberPlace(db, spend.merchant, spend.accountKey);
}

/** The account you last used at a place, so the next spend there picks it for you. */
async function rememberPlace(db: SQLiteDatabase, merchant: string, accountKey: AccountKey) {
  await db.runAsync(
    'INSERT INTO place_rules (merchant, account_key) VALUES (?, ?) ON CONFLICT (merchant) DO UPDATE SET account_key = excluded.account_key',
    placeKey(merchant),
    accountKey,
  );
}

/** Places match ignoring case and extra spaces: "Koshary  el tahrir" is "Koshary El Tahrir". */
export const placeKey = (merchant: string) => merchant.trim().replace(/\s+/g, ' ').toLowerCase();

export async function getPlaceRules(db: SQLiteDatabase): Promise<Record<string, AccountKey>> {
  // A place whose account was deleted has no usual account anymore.
  const rows = await db.getAllAsync<{ merchant: string; account_key: AccountKey }>(
    'SELECT merchant, account_key FROM place_rules WHERE account_key IN (SELECT key FROM accounts WHERE archived_at IS NULL)',
  );
  return Object.fromEntries(rows.map((r) => [r.merchant, r.account_key]));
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
  /** Salary and extra money only: what kind of money came in (core/incomeTypes). */
  income_type?: string | null;
  /** The debt this pays, if any. */
  debt_id?: number | null;
  /** Income that went whole to one account. */
  to_account?: string | null;
};

/** Latest money movements, without the internal allocation rows. */
export async function getRecent(db: SQLiteDatabase, limit = 10): Promise<RecentTransaction[]> {
  return db.getAllAsync<RecentTransaction>(
    `SELECT id, created_at, kind, direction, amount, account_key, merchant, status, income_type, debt_id, to_account
       FROM transactions WHERE parent_id IS NULL AND kind != 'allocation' AND status = 'confirmed'
      ORDER BY created_at DESC, id DESC LIMIT ?`,
    limit,
  );
}

/** `accounts`: the ones this card or wallet pays from; none means any (see cardAccount). */
export type Source = { id: number; name: string; identifier: string; accounts: AccountKey[] };

export async function getSources(db: SQLiteDatabase): Promise<Source[]> {
  const rows = await db.getAllAsync<{ id: number; name: string; identifier: string; accounts: string }>(
    'SELECT id, name, identifier, accounts FROM sources ORDER BY id',
  );
  // A deleted account no longer pays for anything.
  const inUse = await db.getAllAsync<{ key: AccountKey }>('SELECT key FROM accounts WHERE archived_at IS NULL');
  return rows.map((r) => {
    const linked = r.accounts.split(',');
    return { ...r, accounts: inUse.map((a) => a.key).filter((key) => linked.includes(key)) };
  });
}

export async function addSource(db: SQLiteDatabase, source: Omit<Source, 'id'>) {
  await db.runAsync(
    "INSERT INTO sources (name, identifier, kind, accounts) VALUES (?, ?, 'main', ?)",
    source.name,
    source.identifier,
    source.accounts.join(','),
  );
}

export async function updateSource(db: SQLiteDatabase, id: number, source: Omit<Source, 'id'>) {
  await db.runAsync(
    'UPDATE sources SET name = ?, identifier = ?, accounts = ? WHERE id = ?',
    source.name,
    source.identifier,
    source.accounts.join(','),
    id,
  );
}

/** Past transactions keep their amounts; they just lose the link to the removed source. */
export async function removeSource(db: SQLiteDatabase, id: number) {
  await db.withTransactionAsync(async () => {
    await db.runAsync('UPDATE transactions SET source_id = NULL WHERE source_id = ?', id);
    await db.runAsync('DELETE FROM sources WHERE id = ?', id);
  });
}

/**
 * Saves the split: each account is fixed (its amount) or a share (its percent of the rest),
 * plus the extra-money percentages. Applies from the next salary.
 */
export async function savePlan(db: SQLiteDatabase, plan: Plan) {
  await db.withTransactionAsync(() => writePlan(db, plan));
}

async function writePlan(db: SQLiteDatabase, plan: Plan) {
  for (const [key, amount] of Object.entries(plan.amounts)) {
    const share = plan.shares[key];
    // A share account keeps its old amount, so the app's older code still has something to go by.
    await db.runAsync(
      'UPDATE accounts SET monthly_amount = CASE WHEN ? IS NULL THEN ? ELSE monthly_amount END, share = ?, extra_percent = ? WHERE key = ?',
      share ?? null,
      amount,
      share ?? null,
      plan.extraPercents[key] ?? 0,
      key,
    );
  }
}

/** A new account: last in the list, and out of the split (fixed at 0 EGP) until you add it in Monthly split. */
export async function addAccount(db: SQLiteDatabase, name: string, color: string, at = Date.now()) {
  const row = await db.getFirstAsync<{ next: number }>('SELECT COALESCE(MAX(position), -1) + 1 AS next FROM accounts');
  await db.runAsync(
    'INSERT INTO accounts (key, monthly_amount, extra_percent, position, share, name, color) VALUES (?, 0, 0, ?, NULL, ?, ?)',
    `acc-${at}`,
    row?.next ?? 0,
    name,
    color,
  );
}

/** What the latest salary gave each account. */
export async function getLastSplit(db: SQLiteDatabase): Promise<Record<AccountKey, number>> {
  const rows = await db.getAllAsync<{ account_key: AccountKey; amount: number }>(
    `SELECT account_key, amount FROM transactions WHERE kind = 'allocation' AND parent_id =
       (SELECT id FROM transactions WHERE kind = 'salary' AND status = 'confirmed' ORDER BY created_at DESC, id DESC LIMIT 1)`,
  );
  return Object.fromEntries(rows.map((r) => [r.account_key, r.amount]));
}

/**
 * Deletes an account into another (`move.to`), all or nothing. What's left in it this month moves
 * there as a normal transfer (overspent, with `amount` below 0: the other account covers it), and so
 * does its share of the salary (see removeFromPlan). An account you spend from also takes over its
 * cards, places and subscriptions. The row stays, marked archived, so past movements keep its name.
 */
export async function archiveAccount(
  db: SQLiteDatabase,
  key: AccountKey,
  move: { to: AccountKey; amount: number; note: string } | null,
  at = Date.now(),
) {
  const into = move && move.to !== key ? { key: move.to, amount: (await getLastSplit(db))[key] ?? 0 } : undefined;
  const plan = removeFromPlan(await getPlan(db), key, into);
  await db.withTransactionAsync(async () => {
    if (into && move && move.amount !== 0) {
      const [from, to] = move.amount > 0 ? [key, into.key] : [into.key, key];
      const { lastInsertRowId } = await db.runAsync(
        "INSERT INTO transactions (created_at, kind, direction, amount, account_key, merchant) VALUES (?, 'transfer', 'out', ?, ?, ?)",
        at,
        Math.abs(move.amount),
        from,
        move.note,
      );
      await db.runAsync(
        "INSERT INTO transactions (created_at, kind, direction, amount, account_key, parent_id) VALUES (?, 'transfer', 'in', ?, ?, ?)",
        at,
        Math.abs(move.amount),
        to,
        lastInsertRowId,
      );
    }
    if (into && isSpending(into.key)) {
      await db.runAsync('UPDATE place_rules SET account_key = ? WHERE account_key = ?', into.key, key);
      for (const source of await getSources(db)) {
        if (!source.accounts.includes(key)) continue;
        const accounts = [...new Set(source.accounts.map((k) => (k === key ? into.key : k)))];
        await db.runAsync('UPDATE sources SET accounts = ? WHERE id = ?', accounts.join(','), source.id);
      }
      for (const sub of await getSubscriptions(db)) {
        if (sub.account === key) await db.runAsync('UPDATE subscriptions SET account = ? WHERE id = ?', into.key, sub.id);
      }
    }
    await writePlan(db, plan);
    await db.runAsync(
      'UPDATE accounts SET archived_at = ?, share = NULL, extra_percent = 0, monthly_amount = 0 WHERE key = ?',
      at,
      key,
    );
    // Bank messages waiting for review stop pointing at it; you pick an account when you add them.
    await db.runAsync("UPDATE transactions SET account_key = NULL WHERE status = 'review' AND account_key = ?", key);
  });
}

/** A reminder: day of the month and time of day (minutes since midnight). */
export type Schedule = { day: number; minute: number };

export async function getSchedules(db: SQLiteDatabase): Promise<Record<ScheduleKey, Schedule>> {
  const rows = await db.getAllAsync<{ key: ScheduleKey; day: number; minute: number }>(
    // The old month-end reminder keeps its row (older versions and backups read it) but is no longer used.
    "SELECT key, day, minute FROM schedules WHERE key != 'sweep'",
  );
  return Object.fromEntries(rows.map((r) => [r.key, { day: r.day, minute: r.minute }])) as Record<
    ScheduleKey,
    Schedule
  >;
}

export async function saveSchedules(db: SQLiteDatabase, schedules: Record<ScheduleKey, Schedule>) {
  await db.withTransactionAsync(async () => {
    for (const [key, { day, minute }] of Object.entries(schedules)) {
      await db.runAsync('UPDATE schedules SET day = ?, minute = ? WHERE key = ?', day, minute, key);
    }
  });
}

type SubscriptionRow = {
  id: number;
  name: string;
  price: number;
  cycle: Cycle;
  renews_on: string;
  trial: number;
  cancelled: number;
  icon: string | null;
  account: AccountKey | null;
};

export async function getSubscriptions(db: SQLiteDatabase): Promise<Subscription[]> {
  const rows = await db.getAllAsync<SubscriptionRow>(
    'SELECT * FROM subscriptions WHERE cancelled = 0 ORDER BY renews_on, name',
  );
  const inUse = (await db.getAllAsync<{ key: AccountKey }>('SELECT key FROM accounts WHERE archived_at IS NULL')).map((a) => a.key);
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    price: r.price,
    cycle: r.cycle,
    renewsOn: r.renews_on,
    trial: r.trial === 1,
    cancelled: r.cancelled === 1,
    icon: r.icon ?? null,
    account: r.account && inUse.includes(r.account) ? r.account : usualPayer(inUse),
  }));
}

export async function addSubscription(db: SQLiteDatabase, s: Omit<Subscription, 'id' | 'cancelled'>) {
  await db.runAsync(
    'INSERT INTO subscriptions (name, price, cycle, renews_on, trial, icon, account) VALUES (?, ?, ?, ?, ?, ?, ?)',
    s.name,
    s.price,
    s.cycle,
    s.renewsOn,
    s.trial ? 1 : 0,
    s.icon,
    s.account,
  );
}

/** Kept for history; it just stops counting toward the pot. */
export async function cancelSubscription(db: SQLiteDatabase, id: number) {
  await db.runAsync('UPDATE subscriptions SET cancelled = 1 WHERE id = ?', id);
}

/** A subscription's payment. `account`: null when its spending was changed since. `fromBank`: a bank message reported it. */
export type SubscriptionPaid = { amount: number; account: AccountKey | null; fromBank: boolean };

/** Saved and paid amounts of the pot in the current cycle, and the latest payment of each subscription paid. */
export async function getPot(db: SQLiteDatabase) {
  const since = (await getCycleStart(db)) ?? 0;
  const row = await db.getFirstAsync<{ saved: number; paid: number }>(
    `SELECT COALESCE(SUM(CASE WHEN amount > 0 THEN amount END), 0) AS saved,
            COALESCE(SUM(CASE WHEN amount < 0 THEN -amount END), 0) AS paid
       FROM pot_moves WHERE created_at >= ?`,
    since,
  );
  const paid = await db.getAllAsync<{ subscription_id: number; amount: number; account_key: AccountKey | null; from_bank: number }>(
    `SELECT p.subscription_id, -p.amount AS amount, t.account_key, t.raw_text IS NOT NULL AS from_bank
       FROM pot_moves p
       LEFT JOIN transactions t ON t.kind = 'spend' AND t.created_at = p.created_at AND t.amount = -p.amount
      WHERE p.amount < 0 AND p.created_at >= ? ORDER BY p.created_at, p.id`,
    since,
  );
  return {
    saved: row?.saved ?? 0,
    paid: row?.paid ?? 0,
    payments: new Map<number, SubscriptionPaid>(
      paid.map((p) => [p.subscription_id, { amount: p.amount, account: p.account_key, fromBank: p.from_bank === 1 }]),
    ),
  };
}

export async function addToPot(db: SQLiteDatabase, amount: number, at = Date.now()) {
  await db.runAsync('INSERT INTO pot_moves (created_at, amount) VALUES (?, ?)', at, amount);
}

/** A spend that already pays a subscription: its pot entry has the same time and amount. */
const PAYS_SUBSCRIPTION =
  'EXISTS (SELECT 1 FROM pot_moves p WHERE p.created_at = transactions.created_at AND p.amount = -transactions.amount)';

/**
 * The bank message, counted already or waiting in Review, that looks like this subscription's payment:
 * the same amount, or the same service for about the price (one priced in dollars changes every month).
 * Looks from a week before the renewal, however late you mark it paid; the closest to the renewal wins.
 */
export async function findSubscriptionPayment(
  db: SQLiteDatabase,
  s: Subscription,
  now = Date.now(),
): Promise<(RecordedPayment & { merchant: string | null }) | null> {
  const [y, m, d] = s.renewsOn.split('-').map(Number);
  const due = new Date(y, m - 1, d).getTime();
  const rows = await db.getAllAsync<RecordedPayment & { merchant: string | null; raw_text: string }>(
    `SELECT id, amount, created_at, merchant, raw_text FROM transactions
      WHERE kind = 'spend' AND raw_text IS NOT NULL AND amount IS NOT NULL AND debt_id IS NULL AND parent_id IS NULL
        AND created_at >= ? AND NOT ${PAYS_SUBSCRIPTION}
      ORDER BY ABS(created_at - ?), id DESC`,
    Math.min(due, now) - NOTICE_WINDOW,
    due,
  );
  const service = s.icon ?? matchService(s.name);
  const sameAmount = (r: (typeof rows)[number]) => canBePayment(r.raw_text, r.amount, s.price);
  const sameService = (r: (typeof rows)[number]) =>
    service !== null && matchService(r.merchant ?? '') === service && Math.abs(r.amount - s.price) <= s.price / 4;
  return rows.find((r) => sameAmount(r) && sameService(r)) ?? rows.find(sameService) ?? rows.find(sameAmount) ?? null;
}

/**
 * Paying spends from the subscription's account, takes it out of the pot, and moves the renewal date forward.
 * `payment`: a bank message already says it was paid, so that spend becomes the payment and nothing is added.
 */
export async function markPaid(db: SQLiteDatabase, s: Subscription, payment: RecordedPayment | null = null, now = Date.now()) {
  // The pot entry and its spend find each other by time and amount.
  const at = payment?.created_at ?? now;
  const amount = payment?.amount ?? s.price;
  await db.withTransactionAsync(async () => {
    if (payment) {
      await db.runAsync(
        "UPDATE transactions SET account_key = ?, merchant = ?, status = 'confirmed' WHERE id = ?",
        s.account,
        s.name,
        payment.id,
      );
    } else await recordSpend(db, { accountKey: s.account, amount, merchant: s.name }, at);
    await db.runAsync(
      'INSERT INTO pot_moves (created_at, amount, subscription_id, prev_renews_on, prev_trial) VALUES (?, ?, ?, ?, ?)',
      at,
      -amount,
      s.id,
      s.renewsOn,
      s.trial ? 1 : 0,
    );
    await db.runAsync(
      'UPDATE subscriptions SET renews_on = ?, trial = 0 WHERE id = ?',
      nextRenewal(s.renewsOn, s.cycle),
      s.id,
    );
  });
}

/**
 * Undoes this cycle's payment of a subscription (tapped by mistake): the money goes back to the
 * account that paid, the pot gets the money back, and the renewal date and trial return to what they were.
 * A payment read from a bank message really happened, so its spending stays.
 */
export async function markUnpaid(db: SQLiteDatabase, subscriptionId: number) {
  const since = (await getCycleStart(db)) ?? 0;
  const move = await db.getFirstAsync<{ created_at: number; amount: number }>(
    'SELECT created_at, amount FROM pot_moves WHERE subscription_id = ? AND amount < 0 AND created_at >= ? ORDER BY created_at DESC, id DESC LIMIT 1',
    subscriptionId,
    since,
  );
  if (!move) return;
  const spend = await db.getFirstAsync<{ id: number; raw_text: string | null }>(
    "SELECT id, raw_text FROM transactions WHERE kind = 'spend' AND created_at = ? AND amount = ? LIMIT 1",
    move.created_at,
    -move.amount,
  );
  if (spend?.raw_text) await db.withTransactionAsync(() => undoPotPayment(db, move.created_at, -move.amount));
  else if (spend) await deleteTransaction(db, spend.id);
}

/** Takes a subscription payment out of the pot and puts the renewal date back. Nothing if the spend isn't one. */
async function undoPotPayment(db: SQLiteDatabase, at: number, amount: number) {
  const move = await db.getFirstAsync<{
    id: number;
    subscription_id: number | null;
    prev_renews_on: string | null;
    prev_trial: number | null;
  }>(
    'SELECT id, subscription_id, prev_renews_on, prev_trial FROM pot_moves WHERE created_at = ? AND amount = ? LIMIT 1',
    at,
    -amount,
  );
  if (!move) return;
  if (move.subscription_id !== null && move.prev_renews_on !== null) {
    await db.runAsync(
      'UPDATE subscriptions SET renews_on = ?, trial = ? WHERE id = ?',
      move.prev_renews_on,
      move.prev_trial ?? 0,
      move.subscription_id,
    );
  }
  await db.runAsync('DELETE FROM pot_moves WHERE id = ?', move.id);
}

export type TransactionDetail = RecentTransaction & {
  /** The debt this movement pays, if any. */
  debt_id: number | null;
  /** What it took off that debt, when it was linked to it (see linkDebtPayment). */
  debt_paid: number | null;
  /** Income that went whole into one account (sent there, or paid back on a debt); null when split. */
  one_account: AccountKey | null;
  /** For a salary or extra money: how it was split. For a transfer: the receiving account (with its card and bank message, if any). */
  children: { account_key: AccountKey; amount: number; source_name?: string | null; raw_text?: string | null }[];
  /** The bank message it was read from, if any. */
  raw_text: string | null;
  /** The card or wallet that message was about. */
  source_name: string | null;
};

export async function getTransaction(db: SQLiteDatabase, id: number): Promise<TransactionDetail | null> {
  const row = await db.getFirstAsync<
    RecentTransaction & {
      debt_id: number | null;
      debt_paid: number | null;
      to_account: AccountKey | null;
      raw_text: string | null;
      source_name: string | null;
    }
  >(
    `SELECT id, created_at, kind, direction, amount, account_key, merchant, status, debt_id, debt_paid, to_account, income_type, raw_text,
            (SELECT name FROM sources WHERE sources.id = transactions.source_id) AS source_name
       FROM transactions WHERE id = ?`,
    id,
  );
  if (!row) return null;
  const children = await db.getAllAsync<TransactionDetail['children'][number]>(
    `SELECT account_key, amount, raw_text, (SELECT name FROM sources WHERE sources.id = transactions.source_id) AS source_name
       FROM transactions WHERE parent_id = ? ORDER BY id`,
    id,
  );
  const { to_account, ...rest } = row;
  // Money paid back to you went into one account too.
  const one_account = to_account ?? (row.debt_id !== null ? (children[0]?.account_key ?? null) : null);
  return { ...rest, one_account, children };
}

/**
 * Sets an amount: the first value bound. What a linked payment takes off its debt follows it, unless
 * that was only a part of the payment and this is a small correction, like its fee.
 */
const NEW_AMOUNT = `debt_paid = CASE WHEN debt_paid IS NULL THEN NULL
  WHEN debt_paid != amount AND ABS(amount - ?1) <= MAX(200, amount / 50) THEN debt_paid ELSE ?1 END, amount = ?1`;

/**
 * Changes the amount of a salary or extra money and splits it again with today's rules.
 * Its date and note stay; spending already recorded is untouched.
 */
export async function updateIncome(db: SQLiteDatabase, id: number, amount: number) {
  const row = await getTransaction(db, id);
  if (!row || (row.kind !== 'salary' && row.kind !== 'extra')) return;
  const plan = await getPlan(db);
  // Income sent to one account (or paid back on a debt) stays in that account.
  const parts = splitIncome(row.kind, amount, plan, row.one_account);
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `UPDATE transactions SET ${NEW_AMOUNT} WHERE id = ?`,
      amount,
      id,
    );
    await db.runAsync('DELETE FROM transactions WHERE parent_id = ?', id);
    await allocate(db, id, parts, row.created_at);
  });
}

/** Changes a spend. Salaries and extra money change with updateIncome; transfers are deleted and re-entered. */
export async function updateSpend(
  db: SQLiteDatabase,
  id: number,
  spend: { accountKey: AccountKey; amount: number; merchant: string | null },
) {
  await db.runAsync(
    `UPDATE transactions SET ${NEW_AMOUNT}, account_key = ?, merchant = ?
      WHERE id = ? AND kind = 'spend'`,
    spend.amount,
    spend.accountKey,
    spend.merchant,
    id,
  );
  // Moving a spend to another account is a correction: remember it for next time.
  if (spend.merchant) await rememberPlace(db, spend.merchant, spend.accountKey);
}

/**
 * Deletes a movement and everything that belongs to it: a salary's split, a transfer's other side,
 * and, for a subscription payment, its entry in the pot and the renewal date it moved forward
 * (payments made before that date was remembered leave the date as it is).
 */
export async function deleteTransaction(db: SQLiteDatabase, id: number) {
  await db.withTransactionAsync(async () => {
    const row = await db.getFirstAsync<{
      created_at: number;
      amount: number | null;
      kind: string;
      raw_text: string | null;
    }>('SELECT created_at, amount, kind, raw_text FROM transactions WHERE id = ?', id);
    if (!row) return;
    // From a bank message: reading the inbox again must not bring it back.
    if (row.raw_text) await markHandled(row.created_at, row.raw_text);
    if (row.kind === 'spend' && row.amount !== null) await undoPotPayment(db, row.created_at, row.amount);
    await db.runAsync('DELETE FROM transactions WHERE parent_id = ?', id);
    await db.runAsync('DELETE FROM transactions WHERE id = ?', id);
  });
}

/** Moves money from one account to another: an "out" row with an "in" row that belongs to it. */
export async function transfer(
  db: SQLiteDatabase,
  move: { from: AccountKey; to: AccountKey; amount: number; note: string | null },
  at = Date.now(),
) {
  if (move.from === move.to) throw new Error(labels.sameAccount);
  await db.withTransactionAsync(async () => {
    const { lastInsertRowId } = await db.runAsync(
      "INSERT INTO transactions (created_at, kind, direction, amount, account_key, merchant) VALUES (?, 'transfer', 'out', ?, ?, ?)",
      at,
      move.amount,
      move.from,
      move.note,
    );
    await db.runAsync(
      "INSERT INTO transactions (created_at, kind, direction, amount, account_key, parent_id) VALUES (?, 'transfer', 'in', ?, ?, ?)",
      at,
      move.amount,
      move.to,
      lastInsertRowId,
    );
  });
}

export async function updateSubscription(db: SQLiteDatabase, id: number, s: Omit<Subscription, 'id' | 'cancelled'>) {
  await db.runAsync(
    'UPDATE subscriptions SET name = ?, price = ?, cycle = ?, renews_on = ?, trial = ?, icon = ?, account = ? WHERE id = ?',
    s.name,
    s.price,
    s.cycle,
    s.renewsOn,
    s.trial ? 1 : 0,
    s.icon,
    s.account,
    id,
  );
}

/** Removes a subscription for good. Past payments stay in Activity; they just lose the link. */
export async function deleteSubscription(db: SQLiteDatabase, id: number) {
  await db.withTransactionAsync(async () => {
    await db.runAsync('UPDATE pot_moves SET subscription_id = NULL WHERE subscription_id = ?', id);
    await db.runAsync('DELETE FROM subscriptions WHERE id = ?', id);
  });
}

/** When each salary arrived, newest first. Each one starts a month. */
export async function getSalaryStarts(db: SQLiteDatabase): Promise<number[]> {
  const rows = await db.getAllAsync<{ created_at: number }>(
    "SELECT created_at FROM transactions WHERE kind = 'salary' AND status = 'confirmed' ORDER BY created_at DESC",
  );
  return rows.map((r) => r.created_at);
}

/** Money movements in [from, to), without salary splits or the receiving side of transfers. */
export async function getMovementsBetween(db: SQLiteDatabase, from: number, to: number) {
  return db.getAllAsync<{
    kind: 'salary' | 'extra' | 'spend' | 'transfer';
    amount: number | null;
    account_key: AccountKey | null;
    merchant: string | null;
    created_at: number;
    income_type: string | null;
  }>(
    `SELECT kind, amount, account_key, merchant, created_at, income_type FROM transactions
      WHERE parent_id IS NULL AND kind != 'allocation' AND status = 'confirmed'
        AND created_at >= ? AND created_at < ?`,
    from,
    to,
  );
}

export type Expected = { id: number; name: string; amount: number; dueOn: string };

/** Money still to come, soonest first. */
export async function getExpected(db: SQLiteDatabase): Promise<Expected[]> {
  return db.getAllAsync<Expected>(
    'SELECT id, name, amount, due_on AS dueOn FROM expected WHERE received_at IS NULL ORDER BY due_on, id',
  );
}

export async function addExpected(db: SQLiteDatabase, e: Omit<Expected, 'id'>) {
  await db.runAsync('INSERT INTO expected (name, amount, due_on) VALUES (?, ?, ?)', e.name, e.amount, e.dueOn);
}

export async function updateExpected(db: SQLiteDatabase, id: number, e: Omit<Expected, 'id'>) {
  await db.runAsync('UPDATE expected SET name = ?, amount = ?, due_on = ? WHERE id = ?', e.name, e.amount, e.dueOn, id);
}

export async function deleteExpected(db: SQLiteDatabase, id: number) {
  await db.runAsync('DELETE FROM expected WHERE id = ?', id);
}

export async function markExpectedReceived(db: SQLiteDatabase, id: number, at = Date.now()) {
  await db.runAsync('UPDATE expected SET received_at = ? WHERE id = ?', at, id);
}

/** How far back money you recorded can be the payment you're now marking as received. */
const RECORDED_WINDOW = 30 * 24 * 3_600_000;

/**
 * Money in from the last month that looks like this expected payment (same amount, or same name) and
 * wasn't already matched with another one. An expected payment's received_at is the created_at of its
 * income; older versions saved it a moment later, hence the few seconds.
 */
export function findRecordedIncome(db: SQLiteDatabase, e: Pick<Expected, 'name' | 'amount'>, now = Date.now()) {
  return db.getFirstAsync<{ amount: number; created_at: number }>(
    `SELECT t.amount, t.created_at FROM transactions t
      WHERE t.kind IN ('salary', 'extra') AND t.status = 'confirmed' AND t.parent_id IS NULL AND t.created_at >= ?
        AND (t.amount = ? OR lower(trim(t.merchant)) = lower(trim(?)))
        AND NOT EXISTS (SELECT 1 FROM expected x WHERE ABS(x.received_at - t.created_at) < 5000)
      ORDER BY t.amount = ? DESC, t.created_at DESC LIMIT 1`,
    now - RECORDED_WINDOW,
    e.amount,
    e.name,
    e.amount,
  );
}

/** Everything in Savings, across all months. */
export async function getSavingsTotal(db: SQLiteDatabase): Promise<number> {
  const row = await db.getFirstAsync<{ total: number }>(
    `SELECT COALESCE(SUM(CASE WHEN direction = 'in' THEN amount WHEN direction = 'out' THEN -amount END), 0) AS total
       FROM transactions WHERE account_key = 'savings' AND status = 'confirmed'`,
  );
  return row?.total ?? 0;
}

export type Goal = { id: number; name: string; target: number; saved: number };

export async function getGoals(db: SQLiteDatabase): Promise<Goal[]> {
  return db.getAllAsync<Goal>('SELECT id, name, target, saved FROM goals ORDER BY id');
}

export async function addGoal(db: SQLiteDatabase, name: string, target: number) {
  await db.runAsync('INSERT INTO goals (name, target) VALUES (?, ?)', name, target);
}

export async function addToGoal(db: SQLiteDatabase, id: number, amount: number) {
  await db.runAsync('UPDATE goals SET saved = saved + ? WHERE id = ?', amount, id);
}

export async function deleteGoal(db: SQLiteDatabase, id: number) {
  await db.runAsync('DELETE FROM goals WHERE id = ?', id);
}

// Month-end leftovers used to move to Savings; those past transfers still show their name.
const SWEEP_NOTE = 'Month-end sweep';
const sweepLabel = defineStrings({ en: 'Month-end sweep', ar: 'نقل المتبقي آخر الشهر' });
/** A note as it should read: the sweep's stored English note in the app's language. */
export const shownNote = (note: string | null) => (note === SWEEP_NOTE ? sweepLabel : note);

export type ReviewItem = {
  id: number;
  created_at: number;
  /** `transfer`: a move between two accounts of your own (see settleOwnTransfers). */
  kind: 'spend' | 'extra' | 'transfer';
  amount: number | null;
  account_key: AccountKey | null;
  merchant: string | null;
  raw_text: string | null;
  source_id: number | null;
  /** A move's receiving side: the account guessed, its card, and what arrived (the amount without the sender's fee). */
  to_key: AccountKey | null;
  to_source: number | null;
  to_amount: number | null;
};

/** Bank messages waiting for you to confirm or ignore, newest first. */
export function getReviewItems(db: SQLiteDatabase): Promise<ReviewItem[]> {
  return db.getAllAsync<ReviewItem>(
    `SELECT t.id, t.created_at, t.kind, t.amount, t.account_key, t.merchant, COALESCE(t.raw_text, c.raw_text) AS raw_text,
            t.source_id, c.account_key AS to_key, c.source_id AS to_source, c.amount AS to_amount
       FROM transactions t LEFT JOIN transactions c ON c.parent_id = t.id
      WHERE t.status = 'review' AND t.parent_id IS NULL ORDER BY t.created_at DESC, t.id DESC`,
  );
}

export async function countReviewItems(db: SQLiteDatabase): Promise<number> {
  const row = await db.getFirstAsync<{ n: number }>("SELECT COUNT(*) AS n FROM transactions WHERE status = 'review' AND parent_id IS NULL");
  return row?.n ?? 0;
}

/** Adds a bank message's spending for real, from the account you chose, and remembers the place. */
export async function confirmSpendReview(db: SQLiteDatabase, id: number, accountKey: AccountKey, amount: number) {
  await db.runAsync(
    "UPDATE transactions SET status = 'confirmed', account_key = ?, amount = ? WHERE id = ? AND status = 'review'",
    accountKey,
    amount,
    id,
  );
  const row = await db.getFirstAsync<{ merchant: string | null }>('SELECT merchant FROM transactions WHERE id = ?', id);
  if (row?.merchant) await rememberPlace(db, row.merchant, accountKey);
}

/**
 * Saves a move between your own accounts that was waiting in Review. Between an account and itself
 * nothing moved: only the sender's fee, if any, was spent.
 */
export async function confirmMoveReview(db: SQLiteDatabase, id: number, from: AccountKey, to: AccountKey) {
  await db.withTransactionAsync(async () => {
    const move = await db.getFirstAsync<{ fee: number }>(
      `SELECT t.amount - c.amount AS fee FROM transactions t JOIN transactions c ON c.parent_id = t.id
        WHERE t.id = ? AND t.kind = 'transfer' AND t.status = 'review'`,
      id,
    );
    if (!move) return;
    if (from !== to) {
      await db.runAsync(
        "UPDATE transactions SET status = 'confirmed', account_key = CASE WHEN id = ? THEN ? ELSE ? END WHERE id = ? OR parent_id = ?",
        id,
        from,
        to,
        id,
        id,
      );
      return;
    }
    await db.runAsync('DELETE FROM transactions WHERE parent_id = ?', id);
    if (move.fee > 0) {
      await db.runAsync(
        "UPDATE transactions SET kind = 'spend', status = 'confirmed', amount = ?, account_key = ?, merchant = 'InstaPay' WHERE id = ?",
        move.fee,
        from,
        id,
      );
    } else await db.runAsync('DELETE FROM transactions WHERE id = ?', id);
  });
}

/** The same message text within this many ms is one message sent twice. */
const SAME_MESSAGE_WINDOW = 10 * 60_000;

/** Drops review items that repeat an earlier SMS (same text, sent again within minutes). An app's are told apart when added. */
export async function removeDuplicateReviews(db: SQLiteDatabase) {
  await db.runAsync(
    `DELETE FROM transactions WHERE status = 'review' AND raw_text IS NOT NULL AND from_app = 0 AND EXISTS (
       SELECT 1 FROM transactions t2
        WHERE t2.raw_text = transactions.raw_text AND t2.id < transactions.id
          AND ABS(t2.created_at - transactions.created_at) < ?)`,
    SAME_MESSAGE_WINDOW,
  );
}

/** Drops wallet ads that an older parser put in Review. Returns how many. */
export async function removeAdReviews(db: SQLiteDatabase) {
  let removed = 0;
  const rows = await db.getAllAsync<{ id: number; raw_text: string; identifier: string }>(
    `SELECT t.id, t.raw_text, s.identifier FROM transactions t JOIN sources s ON s.id = t.source_id
      WHERE t.status = 'review' AND t.raw_text IS NOT NULL`,
  );
  for (const row of rows) {
    if (!isWalletAd(row.raw_text, row.identifier)) continue;
    await db.runAsync('DELETE FROM transactions WHERE id = ?', row.id);
    removed++;
  }
  return removed;
}

/** Bank messages you ignored or recorded as income, so reading them again never brings them back. */
const HANDLED = 'sms-handled';
const messageKey = (createdAt: number, raw: string) => `${createdAt}:${raw.length}`;
const handledMessages = async () => new Set<string>(JSON.parse((await Storage.getItem(HANDLED)) ?? '[]'));
const refKey = (ref: string) => `ref:${ref}`;
/** Handled before, a repeat (same length, within minutes) of one handled before, or about an operation settled before. */
function wasHandled(handled: Set<string>, createdAt: number, raw: string) {
  const ref = messageRef(raw);
  if (handled.has(messageKey(createdAt, raw)) || (ref !== null && handled.has(refKey(ref)))) return true;
  for (const key of handled) {
    const [at, length] = key.split(':').map(Number);
    if (length === raw.length && Math.abs(at - createdAt) < SAME_MESSAGE_WINDOW) return true;
  }
  return false;
}

async function remember(key: string) {
  await Storage.setItem(HANDLED, JSON.stringify([...(await handledMessages()), key].slice(-500)));
}
const markHandled = (createdAt: number, raw: string) => remember(messageKey(createdAt, raw));

/** Drops a bank message you don't want counted (it was never in your balances). */
export async function ignoreReview(db: SQLiteDatabase, id: number) {
  const row = await db.getFirstAsync<{ created_at: number; raw_text: string | null; kind: string }>(
    "SELECT created_at, raw_text, kind FROM transactions WHERE id = ? AND status = 'review'",
    id,
  );
  // A move's reference is remembered already (settleOwnTransfers), and its other side goes with it.
  if (row?.raw_text && row.kind !== 'transfer') await markHandled(row.created_at, row.raw_text);
  await db.runAsync("DELETE FROM transactions WHERE (id = ? OR parent_id = ?) AND status = 'review'", id, id);
}

const spaced = (text: string) => text.replace(/\s+/g, ' ').trim();
const sameText = (a: string, b: string) => spaced(a) === spaced(b);

/** Spending typed in by hand within this many ms of a message for the same amount is likely the same one. */
const HAND_ENTERED_WINDOW = 2 * 3_600_000;

/** An app's notification with the same text within this many ms is the same one shown again. */
const SHOWN_AGAIN_WINDOW = 60_000;

/**
 * The same payment, already read from the other channel: a bank can send an SMS and show a
 * notification in its app for one payment. Same bank, amount and direction, within minutes; the
 * amounts are compared with InstaPay's fee and without it, as only one of the two may count it. A payment settled
 * as a move between your accounts still counts as read.
 */
async function otherChannel(db: SQLiteDatabase, it: ImportItem) {
  if (it.amount === null) return null;
  const rows = await db.getAllAsync<{
    id: number;
    kind: string;
    status: string;
    amount: number;
    raw_text: string;
    source_id: number;
    name: string;
    own: string;
    split: number;
  }>(
    `SELECT t.id, t.kind, t.status, t.amount, t.raw_text, t.source_id, s.name,
            (SELECT name FROM sources WHERE id = ?) AS own,
            EXISTS (SELECT 1 FROM transactions c WHERE c.parent_id = t.id) AS split
       FROM transactions t JOIN sources s ON s.id = t.source_id
      WHERE t.raw_text IS NOT NULL AND t.amount IS NOT NULL AND t.from_app = ? AND t.direction = ? AND ABS(t.created_at - ?) < ?
      ORDER BY ABS(t.created_at - ?)`,
    it.sourceId,
    it.app ? 0 : 1,
    it.kind === 'spend' ? 'out' : 'in',
    it.createdAt,
    SAME_MESSAGE_WINDOW,
    it.createdAt,
  );
  const moved = it.amount - feeInside(it.raw, it.amount);
  return (
    rows.find((row) => {
      const bank = matchBank(row.name);
      const sameBank = row.source_id === it.sourceId || (bank !== null && bank === matchBank(row.own));
      return sameBank && (row.amount === it.amount || row.amount - feeInside(row.raw_text, row.amount) === moved);
    }) ?? null
  );
}

export type AutoRecorded = { id: number; amount: number; merchant: string | null; account: AccountKey };

/**
 * Adds bank-message items, skipping any already added (same text at the same time). Items marked
 * `auto` count right away; the rest wait for review.
 */
export async function addMessageItems(db: SQLiteDatabase, items: (ImportItem & { auto: boolean })[]) {
  const recorded: AutoRecorded[] = [];
  let toReview = 0;
  const handled = await handledMessages();
  for (const it of items) {
    // A notification keeps its exact time, so only that one is a repeat; two can well have the same length.
    if (it.app ? handled.has(messageKey(it.createdAt, it.raw)) : wasHandled(handled, it.createdAt, it.raw)) continue;
    // Banks and wallets sometimes send the same message twice, seconds apart: one transaction. So is
    // a message read as it arrived and again from the inbox, where its spaces and time can differ a little.
    const near = await db.getAllAsync<{ id: number; raw_text: string; created_at: number; amount: number | null; from_app: number }>(
      'SELECT id, raw_text, created_at, amount, from_app FROM transactions WHERE raw_text IS NOT NULL AND ABS(created_at - ?) < ?',
      it.createdAt,
      SAME_MESSAGE_WINDOW,
    );
    const window = it.app ? SHOWN_AGAIN_WINDOW : SAME_MESSAGE_WINDOW;
    if (near.some((row) => sameText(row.raw_text, it.raw) && Math.abs(row.created_at - it.createdAt) < window)) continue;
    const twin = await otherChannel(db, it);
    if (twin && it.app) continue;
    if (twin && twin.status === 'review' && twin.kind !== 'transfer') {
      // The SMS says more (the card, the reference): it takes the notification's place in Review.
      await db.runAsync('DELETE FROM transactions WHERE id = ?', twin.id);
    } else if (twin) {
      await db.runAsync(
        'UPDATE transactions SET raw_text = ?, from_app = 0, source_id = ?, amount = ? WHERE id = ?',
        it.raw,
        it.sourceId,
        // With InstaPay's fee, if the SMS shows there was one. A payment split between accounts keeps its sum.
        twin.kind === 'transfer' || twin.split ? twin.amount : it.amount,
        twin.id,
      );
      continue;
    }
    // You may have added it yourself already: ask instead of counting it twice.
    const typed =
      it.auto &&
      (
        await db.getAllAsync<{ amount: number; debt_id: number | null; created_at: number }>(
          "SELECT amount, debt_id, created_at FROM transactions WHERE raw_text IS NULL AND kind = 'spend' AND ABS(created_at - ?) <= ?",
          it.createdAt,
          NOTICE_WINDOW,
        )
      ).some((row) =>
        row.debt_id !== null
          ? looksLikePayment({ amount: it.amount!, created_at: it.createdAt, raw_text: it.raw }, row.amount, row.created_at)
          : canBePayment(it.raw, it.amount!, row.amount) && Math.abs(row.created_at - it.createdAt) < HAND_ENTERED_WINDOW,
      );
    // An app can announce one payment in steps, and a payment app's can be about another bank's card, which
    // texts too. The same amount minutes apart is that, or a second payment: only you know.
    const maybeAgain = near.some((row) => row.id !== twin?.id && row.amount === it.amount && (it.app || row.from_app));
    const auto = it.auto && !typed && !maybeAgain;
    const { lastInsertRowId } = await db.runAsync(
      `INSERT INTO transactions (created_at, kind, direction, amount, account_key, source_id, merchant, status, raw_text, from_app)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      it.createdAt,
      it.kind,
      it.kind === 'spend' ? 'out' : 'in',
      it.amount,
      it.account,
      it.sourceId,
      it.merchant,
      auto ? 'confirmed' : 'review',
      it.raw,
      it.app ? 1 : 0,
    );
    if (auto) recorded.push({ id: lastInsertRowId, amount: it.amount!, merchant: it.merchant, account: it.account! });
    else toReview++;
  }
  return { recorded, toReview };
}

/**
 * Settles moves between your own accounts (see ownTransfers) among bank messages newer than `since`.
 * Each becomes one move: an "out" row with the "in" row that belongs to it, the same shape as a
 * transfer you enter yourself, with the sender's fee inside the "out" amount. It waits in Review for
 * you to say which accounts, unless both cards already say (`cardOf` is sure): then it's saved right
 * away, except when a message is older than `autoFrom` (you may have typed that move in).
 * `strays`: sides that name no card of yours. Returns the rows that stopped being spending or income,
 * and how many moves now wait for you.
 */
export async function settleOwnTransfers(
  db: SQLiteDatabase,
  cardOf: (sourceId: number) => { account: AccountKey; sure: boolean },
  autoFrom: number,
  since: number,
  strays: Stray[] = [],
) {
  const rows = await db.getAllAsync<Leg>(
    `SELECT id, source_id AS sourceId, created_at AS createdAt, raw_text AS raw FROM transactions
      WHERE raw_text IS NOT NULL AND source_id IS NOT NULL AND parent_id IS NULL
        AND kind IN ('spend', 'extra') AND created_at > ?`,
    since,
  );
  const settled: number[] = [];
  let toReview = 0;
  for (const { ref, amount, fee, out, into, other } of ownTransfers(rows, strays)) {
    const from = out && cardOf(out.sourceId);
    const to = into && cardOf(into.sourceId);
    const at = (out ?? into)!.createdAt;
    let id = out?.id ?? 0;
    await db.withTransactionAsync(async () => {
      if (out) {
        await db.runAsync(
          "UPDATE transactions SET kind = 'transfer', direction = 'out', status = 'review', amount = ?, account_key = ?, merchant = ? WHERE id = ?",
          amount + fee,
          from!.account,
          other,
          id,
        );
      } else {
        // The side with no card of yours has no message to keep: a row of its own stands in for it.
        const added = await db.runAsync(
          "INSERT INTO transactions (created_at, kind, direction, amount, merchant, status) VALUES (?, 'transfer', 'out', ?, ?, 'review')",
          at,
          amount + fee,
          other,
        );
        id = added.lastInsertRowId;
      }
      if (into) {
        await db.runAsync(
          "UPDATE transactions SET kind = 'transfer', direction = 'in', status = 'review', amount = ?, account_key = ?, merchant = NULL, parent_id = ?, created_at = ? WHERE id = ?",
          amount,
          to!.account,
          id,
          at,
          into.id,
        );
      } else {
        await db.runAsync(
          "INSERT INTO transactions (created_at, kind, direction, amount, parent_id, status) VALUES (?, 'transfer', 'in', ?, ?, 'review')",
          at,
          amount,
          id,
        );
      }
    });
    // Either message read again (from the inbox, or the whole month) is this same move: it never comes back.
    await remember(refKey(ref));
    if (out) settled.push(out.id);
    if (into) settled.push(into.id);
    const old = Math.min(out?.createdAt ?? at, into?.createdAt ?? at) < autoFrom;
    // One account on both sides with no fee changes nothing, whenever it happened.
    if (from?.sure && to?.sure && (!old || (from.account === to.account && fee === 0))) {
      await confirmMoveReview(db, id, from.account, to.account);
    } else toReview++;
  }
  return { settled, toReview };
}

// Debts

type DebtRow = {
  id: number;
  name: string;
  direction: DebtDirection;
  total: number;
  due_on: string | null;
  note: string | null;
};

/** Every debt with what's been paid so far (summed from its movements), open ones first. */
export async function getDebts(db: SQLiteDatabase): Promise<Debt[]> {
  const rows = await db.getAllAsync<DebtRow>(
    'SELECT id, name, direction, total, due_on, note FROM debts ORDER BY created_at, id',
  );
  const payments = await db.getAllAsync<{ debt_id: number; amount: number; raw_text: string | null; debt_paid: number | null }>(
    `SELECT debt_id, amount, raw_text, debt_paid FROM transactions
      WHERE debt_id IS NOT NULL AND amount IS NOT NULL AND parent_id IS NULL AND status = 'confirmed'`,
  );
  // InstaPay's fee, inside a payment linked from the bank's message, pays nothing back.
  const paid = (id: number) =>
    payments.reduce((sum, t) => (t.debt_id === id ? sum + (t.debt_paid ?? t.amount - feeInside(t.raw_text, t.amount)) : sum), 0);
  const debts = rows.map((r) => ({
    id: r.id,
    name: r.name,
    direction: r.direction,
    total: r.total,
    dueOn: r.due_on,
    note: r.note,
    paid: paid(r.id),
  }));
  return [...debts.filter((d) => d.paid < d.total), ...debts.filter((d) => d.paid >= d.total)];
}

export type DebtInput = Pick<Debt, 'name' | 'direction' | 'total' | 'dueOn' | 'note'>;

/** Adding a debt moves no money: only paying it does. */
export async function addDebt(db: SQLiteDatabase, d: DebtInput, at = Date.now()) {
  await db.runAsync(
    'INSERT INTO debts (name, direction, total, due_on, note, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    d.name,
    d.direction,
    d.total,
    d.dueOn,
    d.note,
    at,
  );
}

export async function updateDebt(db: SQLiteDatabase, id: number, d: DebtInput) {
  await db.runAsync(
    'UPDATE debts SET name = ?, direction = ?, total = ?, due_on = ?, note = ? WHERE id = ?',
    d.name,
    d.direction,
    d.total,
    d.dueOn,
    d.note,
    id,
  );
}

/** You owe them (or they owe you) again: the debt grows. Like adding one, it moves no money. */
export async function addToDebt(db: SQLiteDatabase, id: number, amount: number) {
  await db.runAsync('UPDATE debts SET total = total + ? WHERE id = ?', amount, id);
}

/** Removes a debt. Its payments moved real money, so they stay in Activity, no longer linked. */
export async function deleteDebt(db: SQLiteDatabase, id: number) {
  await db.withTransactionAsync(async () => {
    await db.runAsync('UPDATE transactions SET debt_id = NULL, debt_paid = NULL WHERE debt_id = ?', id);
    await db.runAsync('DELETE FROM debts WHERE id = ?', id);
  });
}

export type RecordedPayment = { id: number; amount: number; created_at: number };

/**
 * Money that moved in the last month and could be a payment of a debt, newest first: read from a bank
 * message (counted, or waiting in Review) or typed in by hand. Not what already pays a debt or a subscription.
 */
export function getDebtPayments(db: SQLiteDatabase, direction: DebtDirection, now = Date.now()): Promise<Movement[]> {
  return db.getAllAsync<Movement>(
    `SELECT id, amount, created_at, merchant, raw_text FROM transactions
      WHERE kind = ? AND amount IS NOT NULL AND debt_id IS NULL AND parent_id IS NULL AND created_at >= ?
        AND COALESCE(income_type, '') NOT IN ('payback', 'borrowed') AND NOT (kind = 'spend' AND ${PAYS_SUBSCRIPTION})
      ORDER BY created_at DESC, id DESC`,
    direction === 'owe' ? 'spend' : 'extra',
    now - RECORDED_WINDOW,
  );
}

/** The movement that looks most like the debt payment you're adding, so it isn't counted twice. */
export async function findRecordedPayment(
  db: SQLiteDatabase,
  direction: DebtDirection,
  amount: number,
  now = Date.now(),
): Promise<Movement | null> {
  return likelyPayments(await getDebtPayments(db, direction, now), amount, now)[0] ?? null;
}

/**
 * Makes money that already moved the payment of a debt, in the account you pick. Nothing is added.
 * `amount`: what you typed as paid (see paidBy for what comes off the debt).
 */
export async function linkDebtPayment(
  db: SQLiteDatabase,
  debt: Pick<Debt, 'id' | 'name' | 'direction'>,
  id: number,
  accountKey: AccountKey,
  amount: number,
) {
  await db.withTransactionAsync(() => linkPayment(db, debt, id, accountKey, amount));
}

async function linkPayment(
  db: SQLiteDatabase,
  debt: Pick<Debt, 'id' | 'name' | 'direction'>,
  id: number,
  accountKey: AccountKey,
  amount: number,
) {
  const row = await db.getFirstAsync<{ amount: number; created_at: number }>(
    'SELECT amount, created_at FROM transactions WHERE id = ? AND amount IS NOT NULL AND debt_id IS NULL',
    id,
  );
  const now = (await getDebts(db)).find((d) => d.id === debt.id);
  if (!row || !now) return;
  const owe = debt.direction === 'owe';
  await db.runAsync(
    `UPDATE transactions SET debt_id = ?, debt_paid = ?, merchant = ?, status = 'confirmed',
            account_key = ?, to_account = ?, income_type = ? WHERE id = ?`,
    debt.id,
    paidBy(row, amount, now),
    owe ? labels.youPaidBack(debt.name) : labels.theyPaidBack(debt.name),
    owe ? accountKey : null,
    owe ? null : accountKey,
    owe ? null : 'payback',
    id,
  );
  if (owe) return;
  // Money in is one row, and one part per account: all of it goes to the one you picked.
  await db.runAsync('DELETE FROM transactions WHERE parent_id = ?', id);
  await allocate(db, id, { [accountKey]: row.amount }, row.created_at);
}

/** Linked by mistake: the money still moved, so it stays in its account, no longer paying the debt. */
export async function unlinkDebtPayment(db: SQLiteDatabase, id: number) {
  await db.runAsync(
    `UPDATE transactions SET debt_id = NULL, debt_paid = NULL, merchant = NULL,
            income_type = CASE WHEN income_type = 'payback' THEN NULL ELSE income_type END WHERE id = ?`,
    id,
  );
}

/** A debt payment you recorded by hand. */
export type TypedDebtPayment = RecordedPayment & { debt_id: number; name: string; direction: DebtDirection; account_key: AccountKey };

/** The debt payment you already recorded that this bank message, waiting in Review, looks like. */
export async function findTypedDebtPayment(
  db: SQLiteDatabase,
  item: Pick<ReviewItem, 'kind' | 'amount' | 'created_at' | 'raw_text'>,
): Promise<TypedDebtPayment | null> {
  if (item.amount === null || item.kind === 'transfer') return null;
  const rows = await db.getAllAsync<TypedDebtPayment>(
    `SELECT t.id, t.amount, t.created_at, t.debt_id, d.name, d.direction,
            COALESCE(t.account_key, (SELECT c.account_key FROM transactions c WHERE c.parent_id = t.id LIMIT 1)) AS account_key
       FROM transactions t JOIN debts d ON d.id = t.debt_id
      WHERE t.kind = ? AND t.raw_text IS NULL AND t.parent_id IS NULL AND t.amount IS NOT NULL AND t.status = 'confirmed'
        AND ABS(t.created_at - ?) <= ?
      ORDER BY ABS(t.amount - ?), ABS(t.created_at - ?)`,
    item.kind,
    item.created_at,
    NOTICE_WINDOW,
    item.amount,
    item.created_at,
  );
  const message = { amount: item.amount, created_at: item.created_at, raw_text: item.raw_text };
  return rows.find((row) => looksLikePayment(message, row.amount, row.created_at)) ?? null;
}

/**
 * A message in Review is about a debt payment you already recorded: it counts once. The message takes
 * its place, as it knows what really moved. One for less is only a part of what you recorded, so it just goes.
 */
export async function settleWithDebtPayment(db: SQLiteDatabase, reviewId: number, typed: TypedDebtPayment) {
  const item = await db.getFirstAsync<{ amount: number }>(
    "SELECT amount FROM transactions WHERE id = ? AND status = 'review' AND amount IS NOT NULL",
    reviewId,
  );
  if (!item) return;
  if (item.amount < typed.amount && !nearPayment(item.amount, typed.amount)) return ignoreReview(db, reviewId);
  await db.withTransactionAsync(async () => {
    // First, so what it paid is left on the debt again.
    await db.runAsync('DELETE FROM transactions WHERE parent_id = ?', typed.id);
    await db.runAsync('DELETE FROM transactions WHERE id = ?', typed.id);
    await linkPayment(db, { id: typed.debt_id, name: typed.name, direction: typed.direction }, reviewId, typed.account_key, typed.amount);
  });
}

/**
 * Records a payment on a debt. You paying: spending from the account you pick.
 * Paid back to you: money in, all of it into the account you pick.
 */
export async function payDebt(
  db: SQLiteDatabase,
  debt: Pick<Debt, 'id' | 'name' | 'direction'>,
  amount: number,
  accountKey: AccountKey,
  at = Date.now(),
) {
  await db.withTransactionAsync(async () => {
    if (debt.direction === 'owe') {
      await db.runAsync(
        "INSERT INTO transactions (created_at, kind, direction, amount, account_key, merchant, debt_id) VALUES (?, 'spend', 'out', ?, ?, ?, ?)",
        at,
        amount,
        accountKey,
        labels.youPaidBack(debt.name),
        debt.id,
      );
    } else {
      const { lastInsertRowId } = await db.runAsync(
        "INSERT INTO transactions (created_at, kind, direction, amount, merchant, debt_id, income_type, to_account) VALUES (?, 'extra', 'in', ?, ?, ?, 'payback', ?)",
        at,
        amount,
        labels.theyPaidBack(debt.name),
        debt.id,
        accountKey,
      );
      await allocate(db, lastInsertRowId, { [accountKey]: amount }, at);
    }
  });
}

