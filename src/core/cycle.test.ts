import { cycleWeeks } from './cycle';

describe('cycleWeeks', () => {
  test('a cycle from salary day to the next salary day is split into weeks', () => {
    // 20 Jan → 20 Feb is 31 days: 5 weeks, the last one short.
    expect(cycleWeeks({ start: '2027-01-20', today: '2027-01-20', salaryDay: 20 })).toEqual({
      weeks: 5,
      week: 0,
      daysLeftInWeek: 7,
      nextSalary: '2027-02-20',
    });
  });

  test('knows which week today falls in and how many days it has left', () => {
    expect(cycleWeeks({ start: '2027-01-20', today: '2027-01-29', salaryDay: 20 })).toMatchObject({
      week: 1,
      daysLeftInWeek: 5,
    });
  });

  test('the last, shorter week ends on the day before the next salary', () => {
    expect(cycleWeeks({ start: '2027-01-20', today: '2027-02-18', salaryDay: 20 })).toMatchObject({
      week: 4,
      daysLeftInWeek: 2,
    });
  });

  test('a salary that came early still ends the cycle on the next salary day', () => {
    // Salary landed on the 18th, but the usual day is the 20th: next one is 20 Feb.
    expect(cycleWeeks({ start: '2027-01-18', today: '2027-01-18', salaryDay: 20 }).nextSalary).toBe('2027-02-20');
  });

  test('a late salary in the same month moves to next month', () => {
    expect(cycleWeeks({ start: '2027-01-25', today: '2027-01-25', salaryDay: 20 }).nextSalary).toBe('2027-02-20');
  });

  test('salary day 31 falls on the last day of a short month', () => {
    expect(cycleWeeks({ start: '2027-01-31', today: '2027-01-31', salaryDay: 31 }).nextSalary).toBe('2027-02-28');
  });

  test('once the expected salary day passes, it stays in the final week', () => {
    expect(cycleWeeks({ start: '2027-01-20', today: '2027-02-23', salaryDay: 20 })).toMatchObject({
      week: 4,
      daysLeftInWeek: 1,
    });
  });
});
