import { lowAccounts } from './alerts';

const b = (key: string, left: number, allocated: number) => ({ key: key as never, left, allocated });

test('flags accounts under a tenth of their money, and overspent ones first', () => {
  expect(
    lowAccounts([b('daily', 150, 2000), b('personal', -300, 2000), b('buffer', 900, 1000), b('growth', 50, 1000)]).map(
      (a) => [a.key, a.level],
    ),
  ).toEqual([
    ['personal', 'danger'],
    ['growth', 'warning'],
    ['daily', 'warning'],
  ]);
});

test('ignores Family and Savings, and accounts with nothing allocated', () => {
  expect(lowAccounts([b('family', 0, 6000), b('savings', 0, 2000), b('growth', 0, 0)])).toEqual([]);
});

test('exactly a tenth left is fine', () => {
  expect(lowAccounts([b('daily', 200, 2000)])).toEqual([]);
});

test('accounts you added are watched too', () => {
  expect(lowAccounts([b('acc-1', 50, 1000)]).map((a) => a.key)).toEqual(['acc-1']);
});

test('overspent with nothing given to it still warns, first', () => {
  expect(lowAccounts([b('daily', -100, 2000), b('personal', -50, 0)]).map((a) => a.key)).toEqual(['personal', 'daily']);
});
