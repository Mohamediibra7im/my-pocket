// All money is in piasters (1 EGP = 100).

export type AccountKey = 'family' | 'daily' | 'personal' | 'growth' | 'savings' | 'buffer';
export type ExtraKey = 'savings' | 'growth' | 'personal';

export type Plan = {
  /** The fixed monthly amount of each account that has no share (0 for share accounts). Paid first. */
  amounts: Record<AccountKey, number>;
  /** Accounts that take a share of what's left after the fixed amounts, in percent. Sums to 100. */
  shares: Partial<Record<AccountKey, number>>;
  /** How extra money (freelance, a bonus) is split. Sums to 100. */
  extraPercents: Record<ExtraKey, number>;
};

export const defaultPlan: Plan = {
  amounts: { family: 600_000, daily: 200_000, personal: 0, growth: 0, savings: 0, buffer: 0 },
  shares: { personal: 40, growth: 0, savings: 40, buffer: 20 },
  extraPercents: { savings: 50, growth: 30, personal: 20 },
};

/** Accounts that start fixed; the others share the rest. */
export const fixedByDefault: AccountKey[] = ['family', 'daily'];

/** When the salary doesn't cover the fixed amounts, cut in this order (family last). */
const cutOrder: AccountKey[] = ['personal', 'buffer', 'savings', 'growth', 'daily', 'family'];

const isShare = (plan: Plan, key: AccountKey) => plan.shares[key] !== undefined;

/** What every salary pays out first. */
export function fixedTotal(plan: Plan): number {
  return (Object.keys(plan.amounts) as AccountKey[])
    .filter((k) => !isShare(plan, k))
    .reduce((sum, k) => sum + plan.amounts[k], 0);
}

/**
 * Fixed amounts first; what's left is shared by percent. A salary below the fixed amounts
 * gives the shares nothing and cuts the fixed accounts, family last.
 */
export function splitSalary(salary: number, plan: Plan): Record<AccountKey, number> {
  const keys = Object.keys(plan.amounts) as AccountKey[];
  const split = Object.fromEntries(keys.map((k) => [k, isShare(plan, k) ? 0 : plan.amounts[k]])) as Record<
    AccountKey,
    number
  >;
  const rest = salary - fixedTotal(plan);

  if (rest >= 0) {
    const shares = plan.shares as Record<AccountKey, number>;
    // No shares to give it to (or all at 0%): the rest goes like extra money, so nothing is lost.
    const parts: Partial<Record<AccountKey, number>> = Object.values(shares).some((p) => p > 0)
      ? splitExtra(rest, shares)
      : splitExtra(rest, plan.extraPercents);
    for (const [k, v] of Object.entries(parts) as [AccountKey, number][]) split[k] += v;
    return split;
  }

  let shortfall = -rest;
  for (const key of cutOrder) {
    const cut = Math.min(split[key], shortfall);
    split[key] -= cut;
    shortfall -= cut;
  }
  return split;
}

/**
 * Shares from an old plan of fixed amounts: each account that isn't fixed keeps its part of
 * what they had together (largest remainder, so the shares add up to exactly 100).
 */
export function sharesFromAmounts(
  amounts: Record<AccountKey, number>,
  fixed: AccountKey[] = fixedByDefault,
): Partial<Record<AccountKey, number>> {
  const keys = (Object.keys(amounts) as AccountKey[]).filter((k) => !fixed.includes(k));
  const total = keys.reduce((sum, k) => sum + amounts[k], 0);
  if (total <= 0) return Object.fromEntries(keys.map((k) => [k, defaultPlan.shares[k] ?? 0]));
  const exact = keys.map((k) => (amounts[k] * 100) / total);
  const shares = exact.map(Math.floor);
  const order = keys.map((_, i) => i).sort((a, b) => exact[b] - shares[b] - (exact[a] - shares[a]));
  for (let i = 0; i < 100 - shares.reduce((a, b) => a + b, 0); i++) shares[order[i]]++;
  return Object.fromEntries(keys.map((k, i) => [k, shares[i]]));
}

/** Splits by percentage; the rounding remainder goes to the biggest share so nothing is lost. */
export function splitExtra<K extends string>(amount: number, percents: Record<K, number>): Record<K, number> {
  const keys = Object.keys(percents) as K[];
  const parts = Object.fromEntries(keys.map((k) => [k, Math.floor((amount * percents[k]) / 100)])) as Record<K, number>;
  const biggest = keys.reduce((a, b) => (percents[b] > percents[a] ? b : a));
  parts[biggest] += amount - keys.reduce((sum, k) => sum + parts[k], 0);
  return parts;
}

/**
 * How much personal money is available this week. Unspent money rolls over,
 * so this is "budget up to and including this week" minus everything spent so far.
 */
export function weeklyAllowance(input: {
  personal: number;
  subscriptionsTarget: number;
  weeks: number;
  /** 0-based week of the cycle. */
  week: number;
  /** Personal spending so far this cycle (subscriptions excluded). */
  spent: number;
}): number {
  // Whole pounds, rounded down, so the week never shows more than there is.
  const perWeek = Math.floor((input.personal - input.subscriptionsTarget) / input.weeks / 100) * 100;
  return perWeek * (input.week + 1) - input.spent;
}

/** Where income goes: all of it to one account, or a salary by the plan and extra money by the extra percentages. */
export function splitIncome(
  kind: 'salary' | 'extra',
  amount: number,
  plan: Plan,
  to: AccountKey | null = null,
): Partial<Record<AccountKey, number>> {
  if (to) return { [to]: amount } as Partial<Record<AccountKey, number>>;
  return kind === 'salary' ? splitSalary(amount, plan) : splitExtra(amount, plan.extraPercents);
}
