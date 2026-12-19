import { change, insights, periodRange, spendingByDay, summarize, type ReportRow } from './report';

const r = (
  kind: ReportRow['kind'],
  amount: number,
  account_key: string | null = null,
  merchant: string | null = null,
) => ({ kind, amount, account_key, merchant }) as ReportRow;

test('adds up spending per account and money in; transfers are ignored', () => {
  const rep = summarize([
    r('salary', 1300000),
    r('extra', 950000),
    r('spend', 15000, 'daily', 'Koshary'),
    r('spend', 20000, 'personal', 'Netflix'),
    r('spend', 5000, 'daily', 'koshary'),
    r('transfer', 20000, 'buffer', 'To Daily'),
  ]);
  expect(rep.income).toBe(2250000);
  expect(rep.spent).toBe(40000);
  expect(rep.byAccount).toEqual([
    { key: 'daily', spent: 20000 },
    { key: 'personal', spent: 20000 },
  ]);
});

test('groups places ignoring case and keeps the biggest ones', () => {
  const rep = summarize(
    [
      r('spend', 15000, 'daily', 'Koshary'),
      r('spend', 5000, 'daily', 'koshary'),
      r('spend', 30000, 'personal', 'Netflix'),
      r('spend', 1000, 'daily', 'Kiosk'),
      r('spend', 900, 'daily', null),
    ],
    2,
  );
  expect(rep.topPlaces).toEqual([
    { name: 'Netflix', spent: 30000, count: 1 },
    { name: 'Koshary', spent: 20000, count: 2 },
  ]);
});

test('change compared with last month', () => {
  expect(change(1200, 1000)).toBe(20);
  expect(change(800, 1000)).toBe(-20);
  expect(change(500, 0)).toBeNull();
});

describe('periodRange', () => {
  const at = (y: number, m: number, d: number, h = 0) => new Date(y, m - 1, d, h).getTime();
  const starts = [at(2026, 12, 20, 9), at(2026, 11, 20, 9), at(2026, 10, 20, 9)];
  const now = at(2026, 12, 25, 15);

  test('this month runs from the latest salary to now, compared with the month before', () => {
    expect(periodRange({ kind: 'this-month' }, starts, now)).toEqual({
      from: starts[0],
      to: now + 1,
      previous: { from: starts[1], to: starts[0] },
    });
  });

  test('last month runs salary to salary', () => {
    expect(periodRange({ kind: 'last-month' }, starts, now)).toEqual({
      from: starts[1],
      to: starts[0],
      previous: { from: starts[2], to: starts[1] },
    });
    expect(periodRange({ kind: 'last-month' }, starts.slice(0, 1), now)).toBeNull();
  });

  test('today is the whole day, compared with yesterday', () => {
    expect(periodRange({ kind: 'today' }, [], now)).toEqual({
      from: at(2026, 12, 25),
      to: at(2026, 12, 26),
      previous: { from: at(2026, 12, 24), to: at(2026, 12, 25) },
    });
  });

  test('picked dates include both days, in either order, compared with as many days before', () => {
    expect(periodRange({ kind: 'custom', from: '2026-12-09', to: '2026-12-03' }, [], now)).toEqual({
      from: at(2026, 12, 3),
      to: at(2026, 12, 10),
      previous: { from: at(2026, 11, 26), to: at(2026, 12, 3) },
    });
  });
});

describe('spendingByDay', () => {
  const at = (d: number, h = 12) => new Date(2026, 11, d, h).getTime();
  const row = (kind: 'spend' | 'transfer', amount: number, day: number) =>
    ({ kind, amount, account_key: 'daily', merchant: null, created_at: at(day) }) as const;

  test('adds up each day, ignoring moves', () => {
    expect(
      spendingByDay(
        [row('spend', 100, 17), row('spend', 50, 17), row('transfer', 999, 18), row('spend', 20, 19)],
        at(17, 9),
        at(20, 0),
      ),
    ).toEqual([
      { day: new Date(2026, 11, 17).getTime(), spent: 150 },
      { day: new Date(2026, 11, 18).getTime(), spent: 0 },
      { day: new Date(2026, 11, 19).getTime(), spent: 20 },
    ]);
  });

  test('no chart for a single day', () => {
    expect(spendingByDay([], at(17, 0), at(18, 0))).toBeNull();
  });
});

describe('insights', () => {
  const at = (d: number, h = 12) => new Date(2026, 11, d, h).getTime();
  const spend = (amount: number, day: number, merchant: string | null = null) =>
    ({ kind: 'spend', amount, account_key: 'daily', merchant, created_at: at(day) }) as const;

  test('average over the days so far, payments, biggest payment and day', () => {
    const rows = [spend(100, 17, 'Koshary'), spend(300, 17, 'Netflix'), spend(200, 19)];
    // From the 17th, now is the 20th at noon: four days so far (17, 18, 19, 20).
    expect(insights(rows, at(17, 0), at(31, 0), at(20, 12))).toEqual({
      perDay: (15000 / 100) * 1,
      payments: 3,
      biggestPayment: { amount: 300, merchant: 'Netflix' },
      biggestDay: { day: new Date(2026, 11, 17).getTime(), spent: 400 },
    });
  });

  test('nothing spent: no biggest payment or day', () => {
    expect(insights([], at(17, 0), at(18, 0), at(17, 15))).toEqual({
      perDay: 0,
      payments: 0,
      biggestPayment: null,
      biggestDay: null,
    });
  });
});

test('refunds, borrowed money and debts paid back are not counted as income', () => {
  const r = summarize([
    { kind: 'salary', amount: 1_000_000, account_key: null, merchant: null },
    { kind: 'extra', amount: 50_000, account_key: null, merchant: null, income_type: 'refund' },
    { kind: 'extra', amount: 200_000, account_key: null, merchant: 'Ahmed', income_type: 'borrowed' },
    { kind: 'extra', amount: 30_000, account_key: null, merchant: null, income_type: 'payback' },
    { kind: 'extra', amount: 40_000, account_key: null, merchant: null, income_type: 'bonus' },
    { kind: 'extra', amount: 10_000, account_key: null, merchant: null },
  ]);
  expect(r.income).toBe(1_050_000);
});
