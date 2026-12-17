import type { AccountKey } from './budget';

export type ReportRow = {
  kind: 'salary' | 'extra' | 'spend' | 'transfer';
  amount: number | null;
  account_key: AccountKey | null;
  merchant: string | null;
};

export type Report = {
  spent: number;
  income: number;
  byAccount: { key: AccountKey; spent: number }[];
  topPlaces: { name: string; spent: number; count: number }[];
};

/** Sums one month: spending per account and per place (biggest first), and money in. Transfers don't count. */
export function summarize(rows: ReportRow[], topN = 5): Report {
  const byAccount = new Map<AccountKey, number>();
  const places = new Map<string, { name: string; spent: number; count: number }>();
  let spent = 0;
  let income = 0;
  for (const r of rows) {
    const amount = r.amount ?? 0;
    if (r.kind === 'salary' || r.kind === 'extra') income += amount;
    if (r.kind !== 'spend') continue;
    spent += amount;
    if (r.account_key) byAccount.set(r.account_key, (byAccount.get(r.account_key) ?? 0) + amount);
    const name = r.merchant?.trim();
    if (name) {
      // Same place written in different case counts once, shown as first written.
      const id = name.toLowerCase();
      const p = places.get(id) ?? { name, spent: 0, count: 0 };
      p.spent += amount;
      p.count += 1;
      places.set(id, p);
    }
  }
  return {
    spent,
    income,
    byAccount: [...byAccount].map(([key, s]) => ({ key, spent: s })).sort((a, b) => b.spent - a.spent),
    topPlaces: [...places.values()].sort((a, b) => b.spent - a.spent).slice(0, topN),
  };
}

/** Change from last month as a whole percent; null when there's nothing to compare with. */
export function change(now: number, before: number): number | null {
  return before === 0 ? null : Math.round(((now - before) / before) * 100);
}

export type PeriodChoice =
  { kind: 'this-month' } | { kind: 'last-month' } | { kind: 'today' } | { kind: 'custom'; from: string; to: string };

export type Period = { from: number; to: number; previous: { from: number; to: number } | null };

const DAY = 86_400_000;
const startOfDay = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).getTime();
};

/**
 * The time window [from, to) a report covers, and the one before it to compare with.
 * Months run salary to salary; today and picked dates run whole days and compare with the
 * same number of days just before. Null when there's no salary yet for a month report.
 */
export function periodRange(choice: PeriodChoice, salaryStarts: number[], now: number): Period | null {
  if (choice.kind === 'this-month' || choice.kind === 'last-month') {
    const i = choice.kind === 'this-month' ? 0 : 1;
    const from = salaryStarts[i];
    if (from === undefined) return null;
    const to = i === 0 ? now + 1 : salaryStarts[0];
    const before = salaryStarts[i + 1];
    return { from, to, previous: before === undefined ? null : { from: before, to: from } };
  }
  const today = new Date(now);
  const todayIso = `${today.getFullYear()}-${today.getMonth() + 1}-${today.getDate()}`;
  const [a, b] =
    choice.kind === 'today'
      ? [todayIso, todayIso]
      : [choice.from, choice.to].sort((x, y) => startOfDay(x) - startOfDay(y));
  const from = startOfDay(a);
  const to = startOfDay(b) + DAY;
  return { from, to, previous: { from: from - (to - from), to: from } };
}
