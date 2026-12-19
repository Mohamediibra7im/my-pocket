// What kind of money came in. Salary starts the month; the others are "extra" rows tagged with a type.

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
  salary: { label: 'Salary', hint: 'Starts a new month', kind: 'salary', destination: 'split', isIncome: true },
  freelance: { label: 'Freelance', hint: 'Side work, Scori', kind: 'extra', destination: 'split', isIncome: true },
  bonus: { label: 'Bonus', hint: 'Raise, incentive', kind: 'extra', destination: 'split', isIncome: true },
  gift: { label: 'Gift', hint: 'Someone gave you', kind: 'extra', destination: 'split', isIncome: true },
  refund: { label: 'Refund', hint: 'Money back, cashback', kind: 'extra', destination: 'account', isIncome: false },
  borrowed: { label: 'Borrowed', hint: 'Adds a debt you owe', kind: 'extra', destination: 'account', isIncome: false },
  payback: { label: 'Paid back', hint: 'Someone repaid you', kind: 'extra', destination: 'account', isIncome: false },
  // Money you already had before using the app: it fills an account, it isn't new income.
  opening: { label: 'Starting', hint: 'Money you had before the app', kind: 'extra', destination: 'account', isIncome: false },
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
export function incomeTitle(kind: string, stored: string | null, note: string | null): string {
  const type = typeOf(kind, stored);
  if (note) return note;
  if (!type) return 'Money in';
  // Old untyped extra money keeps its old name.
  return !stored && kind === 'extra' ? 'Extra money' : incomeTypes[type].label;
}

/** Whether an income row counts as income (reports, "came in this month"). */
export const countsAsIncome = (kind: string, stored: string | null) => {
  const type = typeOf(kind, stored);
  return type !== null && incomeTypes[type].isIncome;
};
