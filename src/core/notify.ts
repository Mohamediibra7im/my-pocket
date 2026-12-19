import type { AccountKey } from './budget';
import { formatEgp } from './money';

export type ReminderChannel = 'reminders' | 'renewals' | 'money-in';

export type PlannedNotification = {
  id: string;
  channel: ReminderChannel;
  title: string;
  body: string;
  /** Short line Android shows next to the app name. */
  subtitle: string;
  /** The page a tap opens. */
  url: string;
  trigger: { kind: 'monthly'; day: number; hour: number; minute: number } | { kind: 'date'; date: Date };
};

type Schedule = { day: number; minute: number };

export type NotifyInput = {
  now: Date;
  schedules: Record<'salary' | 'family' | 'savings' | 'buffer' | 'sweep', Schedule>;
  /** What each account got from this month's salary; 0 or missing leaves the amount out. */
  amounts: Partial<Record<AccountKey, number>>;
  /** Names of the accounts in use. A deleted Family or Buffer has no reminder. */
  names: Record<AccountKey, string>;
  subscriptions: { id: number; name: string; price: number; renewsOn: string; trial: boolean }[];
  expected: { id: number; name: string; amount: number; dueOn: string }[];
  /** Open debts with a date: what's left to pay (or to get back) on that day. */
  debts?: { id: number; name: string; direction: 'owe' | 'owed'; left: number; dueOn: string }[];
};

// Android repeats a monthly reminder on the same day number; the 29th–31st would skip short months.
const monthDay = (day: number) => Math.min(day, 28);
const at = (s: Schedule) => ({ hour: Math.floor(s.minute / 60), minute: s.minute % 60 });
const egp = (piasters: number) => `${formatEgp(piasters)} EGP`;

/** A date at hour:minute, `daysBefore` days before an ISO day. */
function onDay(iso: string, hour: number, minute: number, daysBefore = 0) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d - daysBefore, hour, minute);
}

/** Every notification the app should have scheduled right now, from your days, renewals and expected money. */
export function planNotifications({
  now,
  schedules,
  amounts,
  names,
  subscriptions,
  expected,
  debts = [],
}: NotifyInput): PlannedNotification[] {
  const monthly = (s: Schedule) => ({ kind: 'monthly' as const, day: monthDay(s.day), ...at(s) });
  const leftovers = [names.daily, names.personal, names.buffer].filter(Boolean);
  const plan: PlannedNotification[] = (
    [
    {
      id: 'salary',
      channel: 'reminders',
      title: 'Salary day',
      body: 'Got it? Record it and My Pocket splits it across your accounts.',
      subtitle: 'Payday',
      url: '/income?type=salary',
      trigger: monthly(schedules.salary),
    },
    {
      id: 'family',
      channel: 'reminders',
      title: amounts.family ? `Send ${egp(amounts.family)} to ${names.family}` : `Send money to ${names.family}`,
      body: `Today is the day for ${names.family}. Mark it done when it's sent.`,
      subtitle: names.family,
      url: '/',
      trigger: monthly(schedules.family),
    },
    {
      id: 'savings',
      channel: 'reminders',
      title: amounts.savings ? `Move ${egp(amounts.savings)} to ${names.savings}` : `Move money to ${names.savings}`,
      body: 'Pay yourself first: move it before it gets spent.',
      subtitle: names.savings,
      url: '/',
      trigger: monthly(schedules.savings),
    },
    {
      id: 'buffer',
      channel: 'reminders',
      title: amounts.buffer ? `Move ${egp(amounts.buffer)} to ${names.buffer}` : `Move money to ${names.buffer}`,
      body: 'Your cushion for surprises. Keep it topped up.',
      subtitle: names.buffer,
      url: '/',
      trigger: monthly(schedules.buffer),
    },
    {
      id: 'sweep',
      channel: 'reminders',
      title: "Month's end: move your leftovers",
      body: `What's left in ${leftovers.slice(0, -1).join(', ')}${leftovers.length > 1 ? ' and ' : ''}${leftovers.at(-1)} can go to ${names.savings}.`,
      subtitle: 'Month end',
      url: '/',
      trigger: monthly(schedules.sweep),
    },
    ] satisfies PlannedNotification[]
    // A deleted account's reminder (Family, Buffer) is left out.
  ).filter((n) => !['family', 'savings', 'buffer'].includes(n.id) || names[n.id]);

  for (const s of subscriptions) {
    const date = onDay(s.renewsOn, 10, 0, 1);
    if (date <= now) continue;
    plan.push({
      id: `renewal-${s.id}`,
      channel: 'renewals',
      title: s.trial ? `${s.name} trial ends tomorrow` : `${s.name} renews tomorrow`,
      body: s.trial
        ? `It turns into ${egp(s.price)}. Cancel today if you don't want to pay.`
        : `${egp(s.price)} from your subscriptions pot.`,
      subtitle: 'Subscriptions',
      url: '/subscriptions',
      trigger: { kind: 'date', date },
    });
  }

  for (const e of expected) {
    const date = onDay(e.dueOn, 10, 0);
    if (date <= now) continue;
    plan.push({
      id: `expected-${e.id}`,
      channel: 'money-in',
      title: `${egp(e.amount)} from ${e.name} is due today`,
      body: 'Got it? Tap to record it and split it.',
      subtitle: 'Money coming in',
      url: '/expected',
      trigger: { kind: 'date', date },
    });
  }

  for (const d of debts) {
    const date = onDay(d.dueOn, 10, 0);
    if (date <= now) continue;
    plan.push({
      id: `debt-${d.id}`,
      channel: d.direction === 'owe' ? 'reminders' : 'money-in',
      title: d.direction === 'owe' ? `Pay ${d.name} ${egp(d.left)} today` : `${d.name} should pay you ${egp(d.left)} today`,
      body: d.direction === 'owe' ? 'Record it in Debts when it is paid.' : 'Got it? Record it in Debts.',
      subtitle: 'Debt',
      url: '/debts',
      trigger: { kind: 'date', date },
    });
  }
  return plan;
}
