import { withCurrency } from '../i18n/common';
import { defineStrings } from '../i18n/lang';
import { formatEgp } from './money';

const s = defineStrings({
  en: {
    nothingFree: 'Nothing free in Savings yet',
    onlyFree: (amount: string) => `Only ${amount} is free in Savings`,
    tooMuch: (left: string) => `That's more than the goal needs (${left} left)`,
  },
  ar: {
    nothingFree: 'لا يوجد مبلغ متاح في الادخار بعد',
    onlyFree: (amount: string) => `المتاح في الادخار ${amount} فقط`,
    tooMuch: (left: string) => `هذا أكثر مما يحتاجه الهدف (المتبقي ${left})`,
  },
});

/** Savings not yet set aside for any goal. */
export function freeSavings(savingsTotal: number, goals: { saved: number }[]): number {
  return Math.max(0, savingsTotal - goals.reduce((sum, g) => sum + g.saved, 0));
}

/** Adding to a goal: never more than is free in Savings, never past the goal. */
export function checkAddToGoal(amount: number, goal: { saved: number; target: number }, free: number): string | null {
  if (amount > free) return free === 0 ? s.nothingFree : s.onlyFree(withCurrency(formatEgp(free)));
  if (goal.saved + amount > goal.target) return s.tooMuch(withCurrency(formatEgp(goal.target - goal.saved)));
  return null;
}
