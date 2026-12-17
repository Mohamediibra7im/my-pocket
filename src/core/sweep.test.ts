import { sweepDate, sweepParts } from './sweep';

test('sweep day is the one just before the next salary', () => {
  // Salary on the 20th, sweep on the 19th.
  expect(sweepDate('2026-12-20', '2027-01-20', 19)).toBe('2027-01-19');
  // Sweep day after the salary day falls in the month before.
  expect(sweepDate('2026-12-20', '2027-01-20', 25)).toBe('2026-12-25');
  // Short months use their last day.
  expect(sweepDate('2027-01-31', '2027-02-28', 30)).toBe('2027-01-31');
  // Never before the cycle started.
  expect(sweepDate('2026-12-27', '2027-01-20', 25)).toBe('2026-12-27');
});

test('moves leftovers but keeps the subscriptions pot and skips overspent accounts', () => {
  expect(sweepParts({ daily: 65000, personal: 40000, buffer: -5000 }, 25000)).toEqual({
    daily: 65000,
    personal: 15000,
    buffer: 0,
  });
  expect(sweepParts({ daily: 0, personal: 10000, buffer: 0 }, 30000).personal).toBe(0);
});
