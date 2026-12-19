import { countsAsIncome, incomeTitle, incomeTypes, typeOf } from './incomeTypes';

test('only a salary starts a month; refunds, borrowing and paybacks are not income', () => {
  expect(incomeTypes.salary.kind).toBe('salary');
  expect(Object.values(incomeTypes).filter((t) => t.kind === 'salary')).toHaveLength(1);
  expect(countsAsIncome('extra', 'refund')).toBe(false);
  expect(countsAsIncome('extra', 'borrowed')).toBe(false);
  expect(countsAsIncome('extra', 'payback')).toBe(false);
  expect(countsAsIncome('extra', 'gift')).toBe(true);
  expect(countsAsIncome('salary', null)).toBe(true);
});

test('rows from before types existed still read right', () => {
  expect(typeOf('extra', null)).toBe('freelance');
  expect(typeOf('salary', null)).toBe('salary');
  expect(countsAsIncome('extra', null)).toBe(true);
  expect(incomeTitle('extra', null, null)).toBe('Extra money');
  expect(incomeTitle('extra', 'bonus', null)).toBe('Bonus');
  expect(incomeTitle('extra', 'gift', 'Mum')).toBe('Mum');
});

test('refund, borrowed and paid back always go to one account', () => {
  for (const t of ['refund', 'borrowed', 'payback', 'opening'] as const) expect(incomeTypes[t].destination).toBe('account');
  expect(countsAsIncome('extra', 'opening')).toBe(false);
});
