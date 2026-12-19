// Debts: money you owe (paid back from an account) and money owed to you (paid back into one).
// What's left is never stored: it's the total minus the payments linked to the debt.
import { defineStrings } from '../i18n/lang';

const s = defineStrings({
  en: { paidOff: 'This one is already paid off', tooMuch: 'That is more than what is left' },
  ar: { paidOff: 'هذا الدَّين مسدَّد بالكامل', tooMuch: 'هذا أكثر من المتبقي' },
});

export type DebtDirection = 'owe' | 'owed';

export type Debt = {
  id: number;
  name: string;
  direction: DebtDirection;
  /** Piasters. */
  total: number;
  /** Paid so far (piasters), summed from the linked movements. */
  paid: number;
  /** Optional date it should be paid by ("2027-01-05"), for a reminder that day. */
  dueOn: string | null;
  /** Optional description. */
  note: string | null;
};

export const debtLeft = (d: Pick<Debt, 'total' | 'paid'>) => Math.max(0, d.total - d.paid);

/** What's still open each way: you owe, and owed to you. Paid-off debts don't count. */
export function debtTotals(debts: Debt[]): { owe: number; owed: number } {
  let owe = 0;
  let owed = 0;
  for (const d of debts) {
    if (d.direction === 'owe') owe += debtLeft(d);
    else owed += debtLeft(d);
  }
  return { owe, owed };
}

/** A payment can't be more than what's left. Null means fine. */
export function checkDebtPayment(amount: number, debt: Pick<Debt, 'total' | 'paid'>): string | null {
  const left = debtLeft(debt);
  if (left === 0) return s.paidOff;
  if (amount > left) return s.tooMuch;
  return null;
}
