import { checkDebtPayment, debtLeft, debtTotals, type Debt } from './debts';

const EGP = 100;
const debt = (over: Partial<Debt>): Debt => ({
  id: 1,
  name: 'Ahmed',
  direction: 'owe',
  total: 3_000 * EGP,
  paid: 0,
  dueOn: null,
  note: null,
  ...over,
});

test('what is left is the total minus what was paid, never below 0', () => {
  expect(debtLeft(debt({ paid: 1_000 * EGP }))).toBe(2_000 * EGP);
  expect(debtLeft(debt({ paid: 4_000 * EGP }))).toBe(0);
});

test('totals add what is still open each way', () => {
  const totals = debtTotals([
    debt({ paid: 500 * EGP }),
    debt({ id: 2, direction: 'owed', total: 1_500 * EGP }),
    debt({ id: 3, paid: 3_000 * EGP }),
  ]);
  expect(totals).toEqual({ owe: 2_500 * EGP, owed: 1_500 * EGP });
});

test('a payment cannot be more than what is left', () => {
  expect(checkDebtPayment(1_000 * EGP, debt({ paid: 2_500 * EGP }))).toBe('That is more than what is left');
  expect(checkDebtPayment(500 * EGP, debt({ paid: 2_500 * EGP }))).toBeNull();
  expect(checkDebtPayment(1, debt({ paid: 3_000 * EGP }))).toBe('This one is already paid off');
});
