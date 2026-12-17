import { change, summarize, type ReportRow } from './report';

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
