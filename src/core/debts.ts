// Debts: money you owe (paid back from an account) and money owed to you (paid back into one).
// What's left is never stored: it's the total minus the payments linked to the debt.
import { defineStrings } from '../i18n/lang';
import { canBePayment, isTransfer, nearPayment } from './parser';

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

/** Money that already moved, in Activity or waiting in Review, that may be a debt's payment. */
export type Movement = { id: number; amount: number; created_at: number; merchant: string | null; raw_text: string | null };

const DAY = 24 * 3_600_000;
/** How far apart a debt payment and the bank's message about it can be, for the app to notice by itself. */
export const NOTICE_WINDOW = 7 * DAY;

type Reason = 'exact' | 'near' | 'transfer';

/**
 * Why a movement may be the payment of `amount` recorded at `at`; null when it doesn't look like it.
 * The same amount; about the same; or a transfer of another size on the same day, as one transfer
 * can pay a debt and something else, or only part of it.
 */
export function looksLikePayment(m: Pick<Movement, 'amount' | 'created_at' | 'raw_text'>, amount: number, at: number): Reason | null {
  const apart = Math.abs(m.created_at - at);
  if (apart > NOTICE_WINDOW) return null;
  if (canBePayment(m.raw_text, m.amount, amount)) return 'exact';
  if (nearPayment(m.amount, amount)) return 'near';
  return apart <= DAY && isTransfer(m.raw_text) && m.amount >= amount / 4 && m.amount <= amount * 4 ? 'transfer' : null;
}

/** The movements that look like this payment, likeliest first: the same amount, then the closest, then the latest transfer. */
export function likelyPayments<T extends Movement>(movements: T[], amount: number, at: number): T[] {
  const newest = [...movements].sort((a, b) => b.created_at - a.created_at || b.id - a.id);
  const by = (reason: Reason) => newest.filter((m) => looksLikePayment(m, amount, at) === reason);
  const off = (m: T) => Math.abs(m.amount - amount);
  return [...by('exact'), ...by('near').sort((a, b) => off(a) - off(b)), ...by('transfer')];
}

/**
 * What a movement takes off the debt when you typed `amount`: all that left your account, or arrived, fee
 * included, so no piasters stay behind; never more than what's left. A transfer well over what you typed
 * carried something else too: then only what you typed.
 */
export const paidBy = (m: Pick<Movement, 'amount'>, amount: number, debt: Pick<Debt, 'total' | 'paid'>) =>
  m.amount > amount && !nearPayment(m.amount, amount) ? amount : Math.min(m.amount, debtLeft(debt));
