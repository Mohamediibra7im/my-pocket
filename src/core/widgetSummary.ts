import type { AccountKey } from './budget';

/** What the home screen widgets show; saved by the app, read by the widget. */
export type WidgetSummary = {
  /** Null before the first salary. */
  left: number | null;
  allocated: number;
  accounts: { name: string; color: string; left: number }[];
};

/**
 * The widget's data from the home screen's: the month's total left, and the three accounts
 * with the most money given to them this month.
 */
export function widgetSummary(
  home: {
    cycleStart: number | null;
    balances: { key: AccountKey; left: number; allocated: number }[];
  },
  names: Record<AccountKey, string>,
  colors: Record<AccountKey, string>,
): WidgetSummary {
  if (home.cycleStart === null) return { left: null, allocated: 0, accounts: [] };
  const counted = home.balances.filter((b) => b.allocated > 0 || b.left !== 0);
  return {
    left: counted.reduce((sum, b) => sum + b.left, 0),
    allocated: counted.reduce((sum, b) => sum + b.allocated, 0),
    accounts: [...counted]
      .sort((a, b) => b.allocated - a.allocated)
      .slice(0, 3)
      .map((b) => ({ name: names[b.key], color: colors[b.key], left: b.left })),
  };
}
