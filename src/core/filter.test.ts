import { filterMovements } from './filter';

const items = [
  { id: 1, kind: 'spend' as const, account_key: 'daily', merchant: 'Koshary El Tahrir' },
  { id: 2, kind: 'spend' as const, account_key: 'personal', merchant: 'Netflix' },
  { id: 3, kind: 'salary' as const, account_key: null, merchant: null },
  { id: 4, kind: 'transfer' as const, account_key: 'buffer', merchant: 'To Daily' },
  { id: 5, kind: 'extra' as const, account_key: null, merchant: 'Scori' },
];
const title = (t: (typeof items)[number]) => t.merchant ?? (t.kind === 'salary' ? 'Salary' : '');
const ids = (r: typeof items) => r.map((t) => t.id);

test('no filter keeps everything', () => {
  expect(ids(filterMovements(items, {}, title))).toEqual([1, 2, 3, 4, 5]);
});

test('search ignores case and matches part of the name', () => {
  expect(ids(filterMovements(items, { query: 'kosh' }, title))).toEqual([1]);
  expect(ids(filterMovements(items, { query: 'SALARY' }, title))).toEqual([3]);
});

test('filters by kind', () => {
  expect(ids(filterMovements(items, { kind: 'spending' }, title))).toEqual([1, 2]);
  expect(ids(filterMovements(items, { kind: 'income' }, title))).toEqual([3, 5]);
  expect(ids(filterMovements(items, { kind: 'moved' }, title))).toEqual([4]);
});

test('filters by account and combines with search', () => {
  expect(ids(filterMovements(items, { account: 'personal' }, title))).toEqual([2]);
  expect(ids(filterMovements(items, { account: 'daily', query: 'net' }, title))).toEqual([]);
});
