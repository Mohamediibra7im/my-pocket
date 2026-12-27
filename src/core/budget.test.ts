import {
  defaultPlan,
  fixedTotal,
  removeFromPlan,
  sharesFromAmounts,
  splitExtra,
  splitIncome,
  splitSalary,
  type Plan,
} from './budget';

const EGP = 100; // piasters

describe('splitSalary', () => {
  test('at 13,000 the fixed amounts and shares give the old split exactly', () => {
    expect(splitSalary(13_000 * EGP, defaultPlan)).toEqual({
      family: 6_000 * EGP,
      daily: 2_000 * EGP,
      personal: 2_000 * EGP,
      growth: 0,
      savings: 2_000 * EGP,
      buffer: 1_000 * EGP,
    });
  });

  test('a bigger salary keeps the fixed amounts and grows only the shares', () => {
    const split = splitSalary(15_000 * EGP, defaultPlan);
    expect(split.family).toBe(6_000 * EGP);
    expect(split.daily).toBe(2_000 * EGP);
    expect(split.savings).toBe(2_800 * EGP);
    expect(split.personal).toBe(2_800 * EGP);
    expect(split.buffer).toBe(1_400 * EGP);
  });

  test('a smaller salary shrinks only the shares', () => {
    const split = splitSalary(10_000 * EGP, defaultPlan);
    expect(split.family).toBe(6_000 * EGP);
    expect(split.savings).toBe(800 * EGP);
    expect(split.buffer).toBe(400 * EGP);
  });

  test('below the fixed amounts the shares get nothing and daily is cut before family', () => {
    const split = splitSalary(7_000 * EGP, defaultPlan);
    expect(split).toEqual({ family: 6_000 * EGP, daily: 1_000 * EGP, personal: 0, growth: 0, savings: 0, buffer: 0 });
    expect(splitSalary(5_000 * EGP, defaultPlan).family).toBe(5_000 * EGP);
  });

  test('with every share at 0% the rest goes like extra money, so nothing is lost', () => {
    const plan: Plan = { ...defaultPlan, shares: { personal: 0, growth: 0, savings: 0, buffer: 0 } };
    const split = splitSalary(9_000 * EGP, plan);
    expect(split.savings).toBe(500 * EGP);
    expect(Object.values(split).reduce((a, b) => a + b, 0)).toBe(9_000 * EGP);
  });

  test('the split always adds up to the salary, to the piaster', () => {
    for (const salary of [13_333_33, 8_000_01, 7_999_99, 1, 0]) {
      expect(Object.values(splitSalary(salary, defaultPlan)).reduce((a, b) => a + b, 0)).toBe(salary);
    }
  });

  test('the fixed total counts only fixed accounts', () => {
    expect(fixedTotal(defaultPlan)).toBe(8_000 * EGP);
  });
});

describe('sharesFromAmounts', () => {
  const old = { family: 600_000, daily: 200_000, personal: 200_000, growth: 0, savings: 200_000, buffer: 100_000 };

  test('the old fixed split becomes 40/40/20 of the rest', () => {
    expect(sharesFromAmounts(old)).toEqual({ personal: 40, growth: 0, savings: 40, buffer: 20 });
  });

  test('uneven amounts still add up to exactly 100', () => {
    const shares = sharesFromAmounts({ ...old, personal: 100_000, savings: 100_000, buffer: 100_000 });
    expect(Object.values(shares).reduce((a, b) => a! + b!, 0)).toBe(100);
  });

  test('nothing to go by gives the default shares', () => {
    expect(sharesFromAmounts({ ...old, personal: 0, savings: 0, buffer: 0 })).toEqual(defaultPlan.shares);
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

describe('splitIncome', () => {
  test('to one account: all of it goes there, salary or extra', () => {
    expect(splitIncome('salary', 13_000 * EGP, defaultPlan, 'daily')).toEqual({ daily: 13_000 * EGP });
    expect(splitIncome('extra', 500 * EGP, defaultPlan, 'growth')).toEqual({ growth: 500 * EGP });
  });

  test('without an account: a salary follows the plan and extra money the extra percentages', () => {
    expect(splitIncome('salary', 13_000 * EGP, defaultPlan)).toEqual(splitSalary(13_000 * EGP, defaultPlan));
    expect(splitIncome('extra', 1_000 * EGP, defaultPlan, null)).toEqual(
      splitExtra(1_000 * EGP, defaultPlan.extraPercents),
    );
  });
});

describe('removeFromPlan', () => {
  test("a deleted share goes to Savings' share, so shares still add up to 100", () => {
    const plan = removeFromPlan(defaultPlan, 'buffer');
    expect(plan.amounts).not.toHaveProperty('buffer');
    expect(plan.shares).toEqual({ personal: 40, growth: 0, savings: 60 });
  });

  test('when Savings is fixed, the share goes to the biggest share left', () => {
    const plan: Plan = { ...defaultPlan, shares: { personal: 40, growth: 10, buffer: 50 } };
    expect(removeFromPlan(plan, 'buffer').shares).toEqual({ personal: 90, growth: 10 });
  });

  test('a fixed account just leaves; its extra-money percent goes to Savings', () => {
    const fixed = removeFromPlan(defaultPlan, 'family');
    expect(fixed.amounts).not.toHaveProperty('family');
    expect(fixed.shares).toEqual(defaultPlan.shares);
    const growth = removeFromPlan(defaultPlan, 'growth');
    expect(growth.extraPercents).toEqual({ savings: 80, personal: 20 });
  });

  test('merged into a fixed account: its amount grows by what the share gave, and the others get what they got', () => {
    const plan = removeFromPlan(defaultPlan, 'personal', { key: 'daily', amount: 2_000 * EGP });
    expect(plan.amounts.daily).toBe(4_000 * EGP);
    expect(plan.shares).toEqual({ growth: 0, savings: 67, buffer: 33 });
    expect(plan.extraPercents).toEqual({ savings: 50, growth: 30, daily: 20 });
    const split = splitSalary(13_000 * EGP, plan);
    expect(split).toEqual({ family: 6_000 * EGP, daily: 4_000 * EGP, growth: 0, savings: 2_010 * EGP, buffer: 990 * EGP });
    expect(defaultPlan.amounts.daily).toBe(2_000 * EGP);
  });

  test('merged into a share: the two shares add up', () => {
    const { shares, amounts } = removeFromPlan(defaultPlan, 'personal', { key: 'buffer', amount: 2_000 * EGP });
    expect(shares).toEqual({ growth: 0, savings: 40, buffer: 60 });
    expect(amounts.buffer).toBe(0);
  });

  test('merged into a fixed account when the other shares are 0%: they still add up to 100', () => {
    const plan: Plan = { ...defaultPlan, shares: { personal: 100, growth: 0, savings: 0 } };
    expect(removeFromPlan(plan, 'personal', { key: 'daily', amount: 0 }).shares).toEqual({ growth: 0, savings: 100 });
  });

  test('a fixed account merged into a fixed one brings its amount; into a share, the amount goes to the shares', () => {
    const plan: Plan = { ...defaultPlan, amounts: { ...defaultPlan.amounts, personal: 1_500 * EGP }, shares: { savings: 60, buffer: 40 } };
    const fixed = removeFromPlan(plan, 'personal', { key: 'daily', amount: 0 });
    expect([fixed.amounts.daily, fixed.shares]).toEqual([3_500 * EGP, { savings: 60, buffer: 40 }]);
    const share = removeFromPlan(plan, 'personal', { key: 'savings', amount: 0 });
    expect([share.amounts.daily, share.amounts.savings, share.shares]).toEqual([2_000 * EGP, 0, { savings: 60, buffer: 40 }]);
  });

  test('its part of extra money goes to the account it merges into, on top of what that one has', () => {
    const plan: Plan = { ...defaultPlan, extraPercents: { savings: 60, daily: 15, growth: 25 } };
    expect(removeFromPlan(plan, 'growth', { key: 'daily', amount: 0 }).extraPercents).toEqual({ savings: 60, daily: 40 });
    expect(removeFromPlan(plan, 'growth').extraPercents).toEqual({ savings: 85, daily: 15 });
  });

  test('the last share leaving leaves no shares, and the salary still adds up', () => {
    const plan = removeFromPlan({ ...defaultPlan, shares: { buffer: 100 } }, 'buffer');
    expect(plan.shares).toEqual({});
    expect(Object.values(splitSalary(13_000 * EGP, plan)).reduce((a, b) => a + b, 0)).toBe(13_000 * EGP);
  });

  test("a split without a deleted account, plus one you added, cuts yours first and never goes over", () => {
    const plan = removeFromPlan(defaultPlan, 'family');
    plan.amounts['acc-1'] = 1_000 * EGP;
    const split = splitSalary(2_500 * EGP, plan);
    expect(split).not.toHaveProperty('family');
    expect(split['acc-1']).toBe(500 * EGP);
    expect(split.daily).toBe(2_000 * EGP);
    expect(Object.values(split).reduce((a, b) => a + b, 0)).toBe(2_500 * EGP);
  });
});
