import { formatDate, formatTime, monthGrid, ordinal, splitTime, joinTime } from './reminders';

test('ordinal day of the month', () => {
  expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 25, 31].map(ordinal)).toEqual([
    '1st',
    '2nd',
    '3rd',
    '4th',
    '11th',
    '12th',
    '13th',
    '21st',
    '22nd',
    '23rd',
    '25th',
    '31st',
  ]);
});

test('time of day on a 12-hour clock', () => {
  expect(formatTime(9 * 60)).toBe('9:00 AM');
  expect(formatTime(12 * 60 + 30)).toBe('12:30 PM');
  expect(formatTime(0)).toBe('12:00 AM');
  expect(formatTime(23 * 60 + 45)).toBe('11:45 PM');
});

test('splits minutes into a 12-hour picker and back', () => {
  expect(splitTime(0)).toEqual({ hour: 12, minute: 0, pm: false });
  expect(splitTime(13 * 60 + 15)).toEqual({ hour: 1, minute: 15, pm: true });
  expect(joinTime({ hour: 12, minute: 0, pm: false })).toBe(0);
  expect(joinTime({ hour: 12, minute: 30, pm: true })).toBe(12 * 60 + 30);
  expect(joinTime({ hour: 9, minute: 45, pm: true })).toBe(21 * 60 + 45);
});

test('a month grid starts on Saturday with blanks before the 1st', () => {
  // 1 Jan 2027 is a Friday: Sat..Thu are blank (6), then 1–31.
  const grid = monthGrid(2027, 1);
  expect(grid.slice(0, 7)).toEqual([null, null, null, null, null, null, 1]);
  expect(grid.filter((d) => d !== null)).toHaveLength(31);
  expect(grid.length % 7).toBe(0);
});

test('a short month ends on its last day', () => {
  expect(
    monthGrid(2027, 2)
      .filter((d) => d !== null)
      .at(-1),
  ).toBe(28);
});

test('readable date', () => {
  expect(formatDate('2027-01-05')).toBe('5 Jan 2027');
});
