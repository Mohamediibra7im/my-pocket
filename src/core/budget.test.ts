import { defaultPlan, leftoverToSweep, scaleSplit, splitExtra, splitSalary, weeklyAllowance } from './budget';

const EGP = 100; // piasters

describe('splitSalary', () => {
  test('the base salary fills every account exactly', () => {
    expect(splitSalary(13_000 * EGP, defaultPlan)).toEqual({
      family: 6_000 * EGP,
      daily: 2_000 * EGP,
      personal: 2_000 * EGP,
      growth: 0,
      savings: 2_000 * EGP,
      buffer: 1_000 * EGP,
    });
  });

  test('a raise keeps the fixed split and divides only the difference 50/30/20', () => {
    const split = splitSalary(16_000 * EGP, defaultPlan);
    expect(split.family).toBe(6_000 * EGP);
    expect(split.savings).toBe(3_500 * EGP);
    expect(split.growth).toBe(900 * EGP);
    expect(split.personal).toBe(2_600 * EGP);
  });

  test('a smaller salary cuts personal first, then buffer, then savings', () => {
    const split = splitSalary(10_500 * EGP, defaultPlan);
    expect(split.family).toBe(6_000 * EGP);
    expect(split.daily).toBe(2_000 * EGP);
    expect(split.personal).toBe(0);
    expect(split.buffer).toBe(500 * EGP);
    expect(split.savings).toBe(2_000 * EGP);
  });

  test('the split always adds up to the salary, to the piaster', () => {
    const split = splitSalary(13_333_33, defaultPlan);
    expect(Object.values(split).reduce((a, b) => a + b, 0)).toBe(13_333_33);
  });
});

describe('splitExtra', () => {
  test('freelance money is split by the plan percentages', () => {
    expect(splitExtra(9_500 * EGP, defaultPlan.extraPercents)).toEqual({
      savings: 4_750 * EGP,
      growth: 2_850 * EGP,
      personal: 1_900 * EGP,
    });
  });

  test('custom percentages are respected', () => {
    expect(splitExtra(1_000 * EGP, { savings: 70, growth: 10, personal: 20 })).toEqual({
      savings: 700 * EGP,
      growth: 100 * EGP,
      personal: 200 * EGP,
    });
  });

  test('odd amounts lose no piaster to rounding', () => {
    const parts = splitExtra(1_01, defaultPlan.extraPercents);
    expect(parts.savings + parts.growth + parts.personal).toBe(1_01);
  });
});

describe('weeklyAllowance', () => {
  test('personal money minus subscriptions, spread over the weeks', () => {
    expect(weeklyAllowance({ personal: 2_000 * EGP, subscriptionsTarget: 0, weeks: 4, week: 0, spent: 0 })).toBe(
      500 * EGP,
    );
  });

  test('what is not spent in a week rolls into the next', () => {
    expect(
      weeklyAllowance({ personal: 2_000 * EGP, subscriptionsTarget: 0, weeks: 4, week: 1, spent: 180 * EGP }),
    ).toBe(820 * EGP);
  });

  test('the subscriptions pot comes out first', () => {
    expect(
      weeklyAllowance({ personal: 2_000 * EGP, subscriptionsTarget: 400 * EGP, weeks: 4, week: 0, spent: 0 }),
    ).toBe(400 * EGP);
  });

  test('overspending shows as a negative allowance', () => {
    expect(
      weeklyAllowance({ personal: 2_000 * EGP, subscriptionsTarget: 0, weeks: 4, week: 0, spent: 650 * EGP }),
    ).toBe(-150 * EGP);
  });
});

describe('leftoverToSweep', () => {
  test('what is left in daily, personal and buffer goes to savings; growth keeps its money', () => {
    expect(leftoverToSweep({ daily: 650 * EGP, personal: 400 * EGP, buffer: 1_000 * EGP, growth: 2_850 * EGP })).toBe(
      2_050 * EGP,
    );
  });

  test('an overspent account does not reduce the sweep', () => {
    expect(leftoverToSweep({ daily: -100 * EGP, personal: 400 * EGP, buffer: 0, growth: 0 })).toBe(400 * EGP);
  });
});

describe('scaleSplit', () => {
  test('keeps each account’s share of the salary, in whole pounds', () => {
    const scaled = scaleSplit(defaultPlan.amounts, 15_000 * EGP);
    expect(Object.values(scaled).reduce((a, b) => a + b, 0)).toBe(15_000 * EGP);
    // Rounded parts add to 15,001, so the extra pound comes off the biggest account.
    expect(scaled.family).toBe(6_922 * EGP);
    expect(scaled.buffer).toBe(1_154 * EGP);
    expect(scaled.growth).toBe(0);
    for (const v of Object.values(scaled)) expect(v % EGP).toBe(0);
  });

  test('scales down too', () => {
    const scaled = scaleSplit(defaultPlan.amounts, 6_500 * EGP);
    expect(scaled).toEqual({
      family: 300_000,
      daily: 100_000,
      personal: 100_000,
      growth: 0,
      savings: 100_000,
      buffer: 50_000,
    });
  });
});

test('the weekly allowance is whole pounds, rounded down', () => {
  // 2,000 over 6 weeks is 333.33…, shown as 333.
  expect(weeklyAllowance({ personal: 2_000 * EGP, subscriptionsTarget: 0, weeks: 6, week: 0, spent: 0 })).toBe(
    333 * EGP,
  );
});
