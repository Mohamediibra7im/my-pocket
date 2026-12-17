// All money is in piasters (1 EGP = 100).

export type AccountKey = 'family' | 'daily' | 'personal' | 'growth' | 'savings' | 'buffer';
export type ExtraKey = 'savings' | 'growth' | 'personal';

export type Plan = {
  /** The fixed monthly amount of each account. Their sum is the base salary. */
  amounts: Record<AccountKey, number>;
  /** How money above the base salary (raises, freelance) is split. Sums to 100. */
  extraPercents: Record<ExtraKey, number>;
};

export const defaultPlan: Plan = {
  amounts: { family: 600_000, daily: 200_000, personal: 200_000, growth: 0, savings: 200_000, buffer: 100_000 },
  extraPercents: { savings: 50, growth: 30, personal: 20 },
};

/** When the salary is short, cut accounts in this order (family and daily last). */
const cutOrder: AccountKey[] = ['personal', 'buffer', 'savings', 'daily', 'family'];

export function baseSalary(plan: Plan): number {
  return Object.values(plan.amounts).reduce((a, b) => a + b, 0);
}

export function splitSalary(salary: number, plan: Plan): Record<AccountKey, number> {
  const split = { ...plan.amounts };
  const difference = salary - baseSalary(plan);

  if (difference >= 0) {
    const extra = splitExtra(difference, plan.extraPercents);
    for (const key of Object.keys(extra) as ExtraKey[]) split[key] += extra[key];
    return split;
  }

  let shortfall = -difference;
  for (const key of cutOrder) {
    const cut = Math.min(split[key], shortfall);
    split[key] -= cut;
    shortfall -= cut;
  }
  return split;
}

/** Splits by percentage; the rounding remainder goes to the first key so nothing is lost. */
export function splitExtra(amount: number, percents: Record<ExtraKey, number>): Record<ExtraKey, number> {
  const keys = Object.keys(percents) as ExtraKey[];
  const parts = Object.fromEntries(keys.map((k) => [k, Math.floor((amount * percents[k]) / 100)])) as Record<
    ExtraKey,
    number
  >;
  parts[keys[0]] += amount - keys.reduce((sum, k) => sum + parts[k], 0);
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

/** At the end of the cycle, leftovers in these accounts move to savings. Growth keeps its money. */
export function leftoverToSweep(
  balances: Pick<Record<AccountKey, number>, 'daily' | 'personal' | 'buffer' | 'growth'>,
): number {
  return [balances.daily, balances.personal, balances.buffer].reduce((sum, b) => sum + Math.max(0, b), 0);
}

/**
 * Resizes a split to a new base salary, keeping each account's share.
 * Amounts are whole pounds; rounding leftovers go to the biggest account so the total is exact.
 */
export function scaleSplit(amounts: Record<AccountKey, number>, newBase: number): Record<AccountKey, number> {
  const oldBase = Object.values(amounts).reduce((a, b) => a + b, 0);
  const keys = Object.keys(amounts) as AccountKey[];
  const scaled = Object.fromEntries(
    keys.map((k) => [k, oldBase ? Math.round((amounts[k] * newBase) / oldBase / 100) * 100 : 0]),
  ) as Record<AccountKey, number>;
  const biggest = keys.reduce((a, b) => (scaled[b] > scaled[a] ? b : a));
  scaled[biggest] += newBase - keys.reduce((sum, k) => sum + scaled[k], 0);
  return scaled;
}
