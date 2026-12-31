import { HandCoins } from 'lucide-react-native';
import type { AccountKey } from '../core/budget';
import { paidBy, type Debt, type Movement } from '../core/debts';
import { formatEgp } from '../core/money';
import { formatDate } from '../core/reminders';
import { todayIso } from '../core/subscriptions';
import { useAccounts } from '../db/accounts';
import { withCurrency } from '../i18n/common';
import { defineStrings } from '../i18n/lang';
import { ConfirmDialog } from './ConfirmDialog';

const s = defineStrings({
  en: {
    title: 'Is it this payment?',
    bank: (amount: string, date: string) => `A bank message from ${date} shows ${amount}.`,
    typed: (amount: string, date: string) => `You already added ${amount} on ${date}.`,
    out: (account: string, paid: string) =>
      `If it’s the same payment, it counts once and comes out of ${account}, and ${paid} comes off the debt.`,
    in: (account: string, paid: string) =>
      `If it’s the same payment, it counts once and goes into ${account}, and ${paid} comes off the debt.`,
    same: 'Same payment',
    another: 'Another one',
  },
  ar: {
    title: 'هل هي الدفعة نفسها؟',
    bank: (amount: string, date: string) => `رسالة من البنك بتاريخ ${date} تذكر ${amount}.`,
    typed: (amount: string, date: string) => `سبق أن أضفت ${amount} بتاريخ ${date}.`,
    out: (account: string, paid: string) =>
      `إن كانت الدفعة نفسها، تُحسب مرة واحدة وتُخصم من ${account}، ويقلّ الدَّين بمقدار ${paid}.`,
    in: (account: string, paid: string) =>
      `إن كانت الدفعة نفسها، تُحسب مرة واحدة وتُضاف إلى ${account}، ويقلّ الدَّين بمقدار ${paid}.`,
    same: 'هي نفسها',
    another: 'دفعة أخرى',
  },
});

/** A debt payment about to be added, and the money that already moved which looks like it. */
export type PaymentQuestion = { debt: Debt; amount: number; account: AccountKey; payment: Movement };

/** Asks before a debt payment is counted twice. */
export function SamePaymentDialog({
  question,
  onCancel,
  onSame,
  onAnother,
}: {
  question: PaymentQuestion | null;
  onCancel: () => void;
  onSame: (q: PaymentQuestion) => void;
  onAnother: (q: PaymentQuestion) => void;
}) {
  const { names } = useAccounts();
  if (!question) return null;
  const { debt, amount, account, payment } = question;
  const shown = (payment.raw_text ? s.bank : s.typed)(
    withCurrency(formatEgp(payment.amount)),
    formatDate(todayIso(new Date(payment.created_at))),
  );
  const then = (debt.direction === 'owe' ? s.out : s.in)(names[account], withCurrency(formatEgp(paidBy(payment, amount, debt))));
  return (
    <ConfirmDialog
      visible
      tone="success"
      Icon={HandCoins}
      title={s.title}
      body={`${shown} ${then}`}
      confirmLabel={s.same}
      onCancel={onCancel}
      onConfirm={() => onSame(question)}
      other={{ label: s.another, onPress: () => onAnother(question) }}
    />
  );
}
