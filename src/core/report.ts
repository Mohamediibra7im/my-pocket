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
