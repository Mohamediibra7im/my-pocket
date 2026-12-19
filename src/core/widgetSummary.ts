import { defineStrings } from '../i18n/lang';
import type { AccountKey } from './budget';

const s = defineStrings({
  en: { week: (n: number, of: number) => `Week ${n} of ${of}` },
  ar: { week: (n: number, of: number) => `الأسبوع ${n} من ${of}` },
});

/** What the home screen widgets show; saved by the app, read by the widget. */
export type WidgetSummary = {
  /** Null before the first salary. */
  left: number | null;
  allocated: number;
  week: { allowance: number; label: string } | null;
  accounts: { name: string; color: string; left: number }[];
};

/**
 * The widget's data from the home screen's: the month's total left, this week's spending money,
 * and the three accounts with the most money given to them this month.
 */
export function widgetSummary(
  home: {
    cycleStart: number | null;
    balances: { key: AccountKey; left: number; allocated: number }[];
    weekly: { allowance: number; week: number; weeks: number } | null;
  },
  names: Record<AccountKey, string>,
  colors: Record<AccountKey, string>,
): WidgetSummary {
  if (home.cycleStart === null) return { left: null, allocated: 0, week: null, accounts: [] };
  const counted = home.balances.filter((b) => b.allocated > 0 || b.left !== 0);
  return {
    left: counted.reduce((sum, b) => sum + b.left, 0),
    allocated: counted.reduce((sum, b) => sum + b.allocated, 0),
    week: home.weekly
      ? { allowance: home.weekly.allowance, label: s.week(home.weekly.week + 1, home.weekly.weeks) }
      : null,
    accounts: [...counted]
      .sort((a, b) => b.allocated - a.allocated)
      .slice(0, 3)
      .map((b) => ({ name: names[b.key], color: colors[b.key], left: b.left })),
  };
}
