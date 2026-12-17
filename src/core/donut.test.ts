import { donutSegments } from './donut';

test('each part gets its share of the circle, in order', () => {
  const s = donutSegments([
    { key: 'a', value: 600 },
    { key: 'b', value: 200 },
    { key: 'c', value: 200 },
  ]);
  expect(s.map((x) => [x.key, x.start, x.end])).toEqual([
    ['a', 0, 0.6],
    ['b', 0.6, 0.8],
    ['c', 0.8, 1],
  ]);
});

test('percentages are whole numbers that add up to exactly 100', () => {
  const s = donutSegments([
    { key: 'a', value: 1 },
    { key: 'b', value: 1 },
    { key: 'c', value: 1 },
  ]);
  expect(s.map((x) => x.percent)).toEqual([34, 33, 33]);
});

test('the real split: 13,000 salary', () => {
  const s = donutSegments([
    { key: 'family', value: 6000 },
    { key: 'daily', value: 2000 },
    { key: 'personal', value: 2000 },
    { key: 'savings', value: 2000 },
    { key: 'buffer', value: 1000 },
  ]);
  // 46.15 + 3 × 15.38 + 7.69: the leftover points go to the largest remainders.
  expect(s.map((x) => x.percent)).toEqual([46, 16, 15, 15, 8]);
});

test('empty and negative parts are left out', () => {
  const s = donutSegments([
    { key: 'a', value: 500 },
    { key: 'b', value: 0 },
    { key: 'c', value: -100 },
  ]);
  expect(s).toEqual([{ key: 'a', value: 500, start: 0, end: 1, percent: 100 }]);
});

test('nothing to show gives no segments', () => {
  expect(donutSegments([{ key: 'a', value: 0 }])).toEqual([]);
});
