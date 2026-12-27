// All money is in piasters (1 EGP = 100).

/** The six accounts every install starts with; some have jobs (Daily spends, Personal's subscriptions pot, Savings). */
export type BuiltInKey = 'family' | 'daily' | 'personal' | 'growth' | 'savings' | 'buffer';
/** A built-in key, or one you added ("acc-…"). */
export type AccountKey = string;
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
  amounts: { family: 600_000, daily: 200_000, personal: 0, growth: 0, savings: 0, buffer: 0 } satisfies Record<
    BuiltInKey,
    number
  >,
  shares: { personal: 40, growth: 0, savings: 40, buffer: 20 },
  extraPercents: { savings: 50, growth: 30, personal: 20 },
};

/** Accounts that start fixed; the others share the rest. */
export const fixedByDefault: AccountKey[] = ['family', 'daily'];

/** When the salary doesn't cover the fixed amounts, cut in this order (accounts you added first, family last). */
const cutOrder: BuiltInKey[] = ['personal', 'buffer', 'savings', 'growth', 'daily', 'family'];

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
  const builtIn: string[] = cutOrder;
  for (const key of [...keys.filter((k) => !builtIn.includes(k)), ...cutOrder.filter((k) => k in split)]) {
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

/** An account you spend from. Money set aside is not, so nothing starts paying from Savings or Buffer by itself. */
export const isSpending = (key: AccountKey) => key !== 'savings' && key !== 'buffer';

/**
 * The plan without a deleted account. A fixed amount goes to `into` when that is fixed too, or else back
 * to what the shares divide. A share goes to `into`, or without one
 * to Savings (when Savings is fixed, to the biggest share left). If `into` is fixed, its amount grows by
 * `into.amount`, what the share gave last time, and the other shares keep their proportions, so they get
 * what they got before. The extra-money percent goes to Savings.
 */
export function removeFromPlan(plan: Plan, key: AccountKey, into?: { key: AccountKey; amount: number }): Plan {
  const amounts = { ...plan.amounts };
  let shares = { ...plan.shares };
  const extraPercents: Record<string, number> = { ...plan.extraPercents };
  const share = shares[key];
  const extra = extraPercents[key];
  delete amounts[key];
  delete shares[key];
  delete extraPercents[key];
  const shareKeys = Object.keys(shares);
  const intoFixed = into !== undefined && into.key in amounts && !(into.key in shares);
  if (intoFixed) amounts[into.key] += share === undefined ? plan.amounts[key] : share && into.amount;
  if (share && intoFixed && Object.values(shares).some((p) => (p ?? 0) > 0)) {
    shares = sharesFromAmounts(shares as Record<AccountKey, number>, []);
  } else if (share && shareKeys.length > 0) {
    const biggest = () => shareKeys.reduce((a, b) => ((shares[b] ?? 0) > (shares[a] ?? 0) ? b : a));
    const to = into && into.key in shares ? into.key : 'savings' in shares ? 'savings' : biggest();
    shares[to] = (shares[to] ?? 0) + share;
  }
  if (extra) extraPercents.savings = (extraPercents.savings ?? 0) + extra;
  return { amounts, shares, extraPercents: extraPercents as Plan['extraPercents'] };
}

/** Splits by percentage; the rounding remainder goes to the biggest share so nothing is lost. */
export function splitExtra<K extends string>(amount: number, percents: Record<K, number>): Record<K, number> {
  const keys = Object.keys(percents) as K[];
  const parts = Object.fromEntries(keys.map((k) => [k, Math.floor((amount * percents[k]) / 100)])) as Record<K, number>;
  const biggest = keys.reduce((a, b) => (percents[b] > percents[a] ? b : a));
  parts[biggest] += amount - keys.reduce((sum, k) => sum + parts[k], 0);
  return parts;
}

/** Where income goes: all of it to one account, or a salary by the plan and extra money by the extra percentages. */
export function splitIncome(
  kind: 'salary' | 'extra',
  amount: number,
  plan: Plan,
  to: AccountKey | null = null,
): Record<AccountKey, number> {
  if (to) return { [to]: amount };
  return kind === 'salary' ? splitSalary(amount, plan) : splitExtra(amount, plan.extraPercents);
}
