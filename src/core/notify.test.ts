import { planNotifications, type NotifyInput } from './notify';

const input = (over: Partial<NotifyInput> = {}): NotifyInput => ({
  now: new Date(2026, 11, 17, 12, 0),
  schedules: {
    salary: { day: 25, minute: 540 },
    family: { day: 1, minute: 600 },
    savings: { day: 20, minute: 540 },
    buffer: { day: 20, minute: 540 },
    sweep: { day: 31, minute: 1200 },
  },
  amounts: { family: 600000, savings: 200000, buffer: 100000 },
  names: {
    family: 'Family',
    daily: 'Daily',
    personal: 'Personal',
    growth: 'Growth',
    savings: 'Savings',
    buffer: 'Buffer',
  },
  subscriptions: [],
  expected: [],
  ...over,
});

test('your days repeat monthly at their time, with amounts and names', () => {
  const plan = planNotifications(input());
  const family = plan.find((n) => n.id === 'family')!;
  expect(family.title).toBe('Send 6,000 EGP to Family');
  expect(family.trigger).toEqual({ kind: 'monthly', day: 1, hour: 10, minute: 0 });
  expect(plan.find((n) => n.id === 'salary')!.url).toBe('/income?type=salary');
});

test('before a salary, a share account has no amount yet, so the reminder leaves it out', () => {
  const plan = planNotifications(input({ amounts: { family: 600000, savings: 0 } }));
  expect(plan.find((n) => n.id === 'savings')!.title).toBe('Move money to Savings');
  expect(plan.find((n) => n.id === 'buffer')!.title).toBe('Move money to Buffer');
  expect(plan.find((n) => n.id === 'family')!.title).toBe('Send 6,000 EGP to Family');
});

test('a debt with a date gets one reminder that day at 10:00; past dates are skipped', () => {
  const plan = planNotifications(
    input({
      debts: [
        { id: 3, name: 'Ahmed', direction: 'owe', left: 100000, dueOn: '2027-01-05' },
        { id: 4, name: 'Sara', direction: 'owed', left: 50000, dueOn: '2027-01-06' },
        { id: 5, name: 'Old', direction: 'owe', left: 100, dueOn: '2026-12-01' },
      ],
    }),
  );
  const owe = plan.find((n) => n.id === 'debt-3')!;
  expect(owe.title).toBe('Pay Ahmed 1,000 EGP today');
  expect(owe.trigger).toEqual({ kind: 'date', date: new Date(2027, 0, 5, 10, 0) });
  expect(plan.find((n) => n.id === 'debt-4')!.title).toBe('Sara should pay you 500 EGP today');
  expect(plan.find((n) => n.id === 'debt-5')).toBeUndefined();
});

test('a reminder on the 29th–31st moves to the 28th so short months still get it', () => {
  expect(planNotifications(input()).find((n) => n.id === 'sweep')!.trigger).toEqual({
    kind: 'monthly',
    day: 28,
    hour: 20,
    minute: 0,
  });
});

test('renewals warn the day before at 10:00; past ones are skipped', () => {
  const plan = planNotifications(
    input({
      subscriptions: [
        { id: 1, name: 'Netflix', price: 20000, renewsOn: '2026-12-25', trial: false },
        { id: 2, name: 'Old', price: 1000, renewsOn: '2026-12-17', trial: false },
        { id: 3, name: 'Claude', price: 100000, renewsOn: '2027-01-02', trial: true },
      ],
    }),
  );
  const netflix = plan.find((n) => n.id === 'renewal-1')!;
  expect(netflix.title).toBe('Netflix renews tomorrow');
  expect(netflix.body).toBe('200 EGP from your subscriptions pot.');
  expect(netflix.trigger).toEqual({ kind: 'date', date: new Date(2026, 11, 24, 10, 0) });
  expect(plan.find((n) => n.id === 'renewal-2')).toBeUndefined();
  expect(plan.find((n) => n.id === 'renewal-3')!.title).toBe('Claude trial ends tomorrow');
});

test('expected money reminds on its day', () => {
  const plan = planNotifications(input({ expected: [{ id: 7, name: 'Scori', amount: 950000, dueOn: '2026-12-20' }] }));
  const scori = plan.find((n) => n.id === 'expected-7')!;
  expect(scori.title).toBe('9,500 EGP from Scori is due today');
  expect(scori.channel).toBe('money-in');
  expect(scori.trigger).toEqual({ kind: 'date', date: new Date(2026, 11, 20, 10, 0) });
});

test('a deleted Family or Buffer has no reminder, and the sweep leaves it out', () => {
  const plan = planNotifications(input({ names: { daily: 'Daily', personal: 'Personal', savings: 'Savings', car: 'Car' } }));
  expect(plan.map((n) => n.id)).not.toContain('family');
  expect(plan.map((n) => n.id)).not.toContain('buffer');
  expect(plan.find((n) => n.id === 'sweep')!.body).toBe("What's left in Daily and Personal can go to Savings.");
});
