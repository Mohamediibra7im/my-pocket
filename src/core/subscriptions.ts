// Money in piasters. Dates are local calendar days as "YYYY-MM-DD" strings.

import type { AccountKey } from './budget';

export type Cycle = 'monthly' | 'yearly';

export type Subscription = {
  id: number;
  name: string;
  price: number;
  cycle: Cycle;
  renewsOn: string;
  trial: boolean;
  cancelled: boolean;
  /** A key from core/services, or null to show the name's first letter. */
  icon: string | null;
  /** The account that pays it, always one in use. */
  account: AccountKey;
};

/** The account that pays a subscription until you pick one: Personal, or Daily (never deleted) without it. */
export const usualPayer = (inUse: AccountKey[]): AccountKey => (inUse.includes('personal') ? 'personal' : 'daily');

/**
 * What the subscriptions pot should hold each month. Yearly subscriptions are
 * saved a twelfth at a time so the renewal month isn't a shock.
 */
export function potTarget(subs: Subscription[]): number {
  return subs
    .filter((s) => !s.cancelled && !s.trial)
    .reduce((sum, s) => sum + (s.cycle === 'monthly' ? s.price : Math.ceil(s.price / 12)), 0);
}

/**
 * How far this month's subscriptions are covered. A renewal paid straight from Personal counts
 * as covered too, so covered is whichever is larger: what you saved or what you already paid.
 */
export function potStatus({ target, saved, paid }: { target: number; saved: number; paid: number }) {
  const covered = Math.max(saved, paid);
  return {
    covered,
    balance: Math.max(0, saved - paid),
    progress: target === 0 ? 1 : Math.min(1, covered / target),
    missing: Math.max(0, target - covered),
  };
}

const pad = (n: number) => String(n).padStart(2, '0');
const toIso = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;
const daysInMonth = (y: number, m: number) => new Date(y, m, 0).getDate();

/** The next renewal after this one; the 31st lands on the month's last day. */
export function nextRenewal(renewsOn: string, cycle: Cycle): string {
  const [y, m, d] = renewsOn.split('-').map(Number);
  if (cycle === 'yearly') return toIso(y + 1, m, Math.min(d, daysInMonth(y + 1, m)));
  const [ny, nm] = m === 12 ? [y + 1, 1] : [y, m + 1];
  return toIso(ny, nm, Math.min(d, daysInMonth(ny, nm)));
}

/** "5/1/2027" (day first, as written in Egypt) or "2027-01-05" → "2027-01-05". */
export function parseDate(input: string): string | null {
  const text = input.trim();
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(text);
  const dmy = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text);
  const [y, m, d] = iso ? [iso[1], iso[2], iso[3]].map(Number) : dmy ? [dmy[3], dmy[2], dmy[1]].map(Number) : [];
  if (!y || !m || !d || m > 12 || d > daysInMonth(y, m)) return null;
  return toIso(y, m, d);
}

export function todayIso(now = new Date()): string {
  return toIso(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

/** Whole days from `from` to `date` (negative when overdue). */
export function daysUntil(date: string, from: string): number {
  const utc = (iso: string) => {
    const [y, m, d] = iso.split('-').map(Number);
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((utc(date) - utc(from)) / 86_400_000);
}
