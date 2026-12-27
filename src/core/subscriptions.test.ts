import { daysUntil, nextRenewal, parseDate, potStatus, potTarget, type Subscription } from './subscriptions';

const EGP = 100;
const sub = (s: Partial<Subscription>): Subscription => ({
  id: 1,
  name: 'Netflix',
  price: 200 * EGP,
  cycle: 'monthly',
  renewsOn: '2027-01-05',
  trial: false,
  cancelled: false,
  icon: null,
  account: 'personal',
  ...s,
});

describe('potTarget', () => {
  test('monthly subscriptions count in full, yearly ones as a twelfth', () => {
    expect(
      potTarget([sub({ price: 200 * EGP }), sub({ price: 120 * EGP }), sub({ price: 1_200 * EGP, cycle: 'yearly' })]),
    ).toBe(420 * EGP);
  });

  test('cancelled subscriptions and free trials are left out', () => {
    expect(potTarget([sub({ cancelled: true }), sub({ trial: true }), sub({ price: 99 * EGP })])).toBe(99 * EGP);
  });

  test('a yearly price that does not divide by 12 rounds up, so the pot is never short', () => {
    expect(potTarget([sub({ price: 1_000 * EGP, cycle: 'yearly' })])).toBe(8_334);
  });
});

describe('potStatus', () => {
  test('a renewal paid without saving first still covers this month', () => {
    expect(potStatus({ target: 200 * EGP, saved: 0, paid: 200 * EGP })).toMatchObject({
      missing: 0,
      balance: 0,
      progress: 1,
    });
    // One of two subscriptions paid: the other still needs saving for.
    expect(potStatus({ target: 400 * EGP, saved: 0, paid: 200 * EGP }).missing).toBe(200 * EGP);
  });

  test('shows progress and what is still missing', () => {
    expect(potStatus({ target: 400 * EGP, saved: 300 * EGP, paid: 0 })).toEqual({
      covered: 300 * EGP,
      balance: 300 * EGP,
      progress: 0.75,
      missing: 100 * EGP,
    });
  });

  test('paying moves money out of the pot without changing progress', () => {
    expect(potStatus({ target: 400 * EGP, saved: 400 * EGP, paid: 200 * EGP })).toEqual({
      covered: 400 * EGP,
      balance: 200 * EGP,
      progress: 1,
      missing: 0,
    });
  });

  test('saving more than the target caps progress at full', () => {
    expect(potStatus({ target: 400 * EGP, saved: 500 * EGP, paid: 0 }).progress).toBe(1);
  });

  test('no subscriptions means nothing to save', () => {
    expect(potStatus({ target: 0, saved: 0, paid: 0 })).toEqual({ covered: 0, balance: 0, progress: 1, missing: 0 });
  });
});

describe('nextRenewal', () => {
  test('monthly moves one month ahead', () => {
    expect(nextRenewal('2027-01-05', 'monthly')).toBe('2027-02-05');
  });

  test('the 31st lands on the last day of a shorter month', () => {
    expect(nextRenewal('2027-01-31', 'monthly')).toBe('2027-02-28');
  });

  test('December rolls into January of the next year', () => {
    expect(nextRenewal('2026-12-20', 'monthly')).toBe('2027-01-20');
  });

  test('yearly moves one year ahead', () => {
    expect(nextRenewal('2027-03-10', 'yearly')).toBe('2028-03-10');
  });
});

describe('dates', () => {
  test('reads DD/MM/YYYY and YYYY-MM-DD, rejects impossible dates', () => {
    expect(parseDate('5/1/2027')).toBe('2027-01-05');
    expect(parseDate('2027-01-05')).toBe('2027-01-05');
    expect(parseDate('31/02/2027')).toBeNull();
    expect(parseDate('soon')).toBeNull();
  });

  test('counts whole days until a date', () => {
    expect(daysUntil('2027-01-05', '2027-01-01')).toBe(4);
    expect(daysUntil('2027-01-01', '2027-01-01')).toBe(0);
    expect(daysUntil('2026-12-30', '2027-01-01')).toBe(-2);
  });
});
