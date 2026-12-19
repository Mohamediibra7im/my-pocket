// What kind of money came in. Salary starts the month; the others are "extra" rows tagged with a type.
import { defineStrings } from '../i18n/lang';

const s = defineStrings({
  en: {
    salary: ['Salary', 'Starts a new month'],
    freelance: ['Freelance', 'Side work, projects'],
    bonus: ['Bonus', 'Raise, incentive'],
    gift: ['Gift', 'Someone gave you'],
    refund: ['Refund', 'Money back, cashback'],
    borrowed: ['Borrowed', 'Adds a debt you owe'],
    payback: ['Paid back', 'Someone repaid you'],
    opening: ['Starting', 'Money you had before the app'],
    moneyIn: 'Money in',
    mainIncome: 'Main income',
    extra: 'Extra money',
  },
  ar: {
    salary: ['راتب', 'يبدأ شهرًا جديدًا'],
    freelance: ['عمل حر', 'عمل جانبي، مشاريع'],
    bonus: ['مكافأة', 'زيادة، حافز'],
    gift: ['هدية', 'شخص أهداك مالًا'],
    refund: ['استرداد', 'مال عاد إليك، كاش باك'],
    borrowed: ['سلفة', 'يُضيف دَينًا عليك'],
    payback: ['سداد لك', 'شخص ردّ لك مالك'],
    opening: ['رصيد بداية', 'مال كان معك قبل التطبيق'],
    moneyIn: 'دخل',
    mainIncome: 'الدخل الأساسي',
    extra: 'دخل إضافي',
  },
});

export type IncomeType = 'salary' | 'freelance' | 'bonus' | 'gift' | 'refund' | 'borrowed' | 'payback' | 'opening';

export type IncomeTypeInfo = {
  label: string;
  hint: string;
  /** Stored transaction kind: only a salary starts a new month. */
  kind: 'salary' | 'extra';
  /** Split by your rules, or always into one account you pick. */
  destination: 'split' | 'account';
  /** Counts as income in reports. Refunds, borrowed money and debts paid back are not new income. */
  isIncome: boolean;
};

export const incomeTypes: Record<IncomeType, IncomeTypeInfo> = {
  salary: { label: s.salary[0], hint: s.salary[1], kind: 'salary', destination: 'split', isIncome: true },
  freelance: { label: s.freelance[0], hint: s.freelance[1], kind: 'extra', destination: 'split', isIncome: true },
  bonus: { label: s.bonus[0], hint: s.bonus[1], kind: 'extra', destination: 'split', isIncome: true },
  gift: { label: s.gift[0], hint: s.gift[1], kind: 'extra', destination: 'split', isIncome: true },
  refund: { label: s.refund[0], hint: s.refund[1], kind: 'extra', destination: 'account', isIncome: false },
  borrowed: { label: s.borrowed[0], hint: s.borrowed[1], kind: 'extra', destination: 'account', isIncome: false },
  payback: { label: s.payback[0], hint: s.payback[1], kind: 'extra', destination: 'account', isIncome: false },
  // Money you already had before using the app: it fills an account, it isn't new income.
  opening: { label: s.opening[0], hint: s.opening[1], kind: 'extra', destination: 'account', isIncome: false },
};

export const incomeTypeOrder: IncomeType[] = ['salary', 'freelance', 'bonus', 'gift', 'refund', 'borrowed', 'payback', 'opening'];

/** The type of a stored income row; rows from before types existed are salary or plain extra money. */
export function typeOf(kind: string, stored: string | null): IncomeType | null {
  if (stored && stored in incomeTypes) return stored as IncomeType;
  if (kind === 'salary') return 'salary';
  if (kind === 'extra') return 'freelance';
  return null;
}

/** Label for an income row in Activity: its own words, or the type's name. */
export function incomeTitle(kind: string, stored: string | null, note: string | null, incomeVaries = false): string {
  const type = typeOf(kind, stored);
  if (note) return note;
  // No fixed salary: the income that starts the month is the month's main income.
  if (kind === 'salary' && incomeVaries) return s.mainIncome;
  if (!type) return s.moneyIn;
  // Old untyped extra money keeps its old name.
  return !stored && kind === 'extra' ? s.extra : incomeTypes[type].label;
}

/** Whether an income row counts as income (reports, "came in this month"). */
export const countsAsIncome = (kind: string, stored: string | null) => {
  const type = typeOf(kind, stored);
  return type !== null && incomeTypes[type].isIncome;
};
