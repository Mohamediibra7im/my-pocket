import type { AccountKey } from './budget';
import { formatEgp } from './money';
import { withCurrency } from '../i18n/common';
import { defineStrings } from '../i18n/lang';

const s = defineStrings({
  en: {
    salaryTitle: 'Salary day',
    salaryBody: 'Got it? Record it and My Pocket splits it across your accounts.',
    payday: 'Payday',
    sendAmount: (amount: string, name: string) => `Send ${amount} to ${name}`,
    sendMoney: (name: string) => `Send money to ${name}`,
    familyBody: (name: string) => `Today is the day for ${name}. Mark it done when it's sent.`,
    moveAmount: (amount: string, name: string) => `Move ${amount} to ${name}`,
    moveMoney: (name: string) => `Move money to ${name}`,
    savingsBody: 'Pay yourself first: move it before it gets spent.',
    bufferBody: 'Your cushion for surprises. Keep it topped up.',
    sweepTitle: "Month's end: move your leftovers",
    comma: ', ',
    and: ' and ',
    sweepBody: (names: string, savings: string) => `What's left in ${names} can go to ${savings}.`,
    monthEnd: 'Month end',
    trialEnds: (name: string) => `${name} trial ends tomorrow`,
    renews: (name: string) => `${name} renews tomorrow`,
    trialBody: (price: string) => `It turns into ${price}. Cancel today if you don't want to pay.`,
    renewBody: (price: string) => `${price} from your subscriptions pot.`,
    subscriptions: 'Subscriptions',
    dueToday: (amount: string, name: string) => `${amount} from ${name} is due today`,
    expectedBody: 'Got it? Tap to record it and split it.',
    moneyIn: 'Money coming in',
    payToday: (name: string, amount: string) => `Pay ${name} ${amount} today`,
    owedToday: (name: string, amount: string) => `${name} should pay you ${amount} today`,
    oweBody: 'Record it in Debts when it is paid.',
    owedBody: 'Got it? Record it in Debts.',
    debt: 'Debt',
  },
  ar: {
    salaryTitle: 'يوم الراتب',
    salaryBody: 'وصلك؟ سجّله لتقسّمه محفظتي على حساباتك.',
    payday: 'يوم القبض',
    sendAmount: (amount: string, name: string) => `أرسل ${amount} إلى ${name}`,
    sendMoney: (name: string) => `أرسل المال إلى ${name}`,
    familyBody: (name: string) => `اليوم موعد ${name}. علّمه كمُنجَز بعد الإرسال.`,
    moveAmount: (amount: string, name: string) => `انقل ${amount} إلى ${name}`,
    moveMoney: (name: string) => `انقل المال إلى ${name}`,
    savingsBody: 'ادفع لنفسك أولًا: انقله قبل أن يُصرف.',
    bufferBody: 'احتياطيك للمفاجآت. حافظ عليه ممتلئًا.',
    sweepTitle: 'نهاية الشهر: انقل المتبقي',
    comma: '، ',
    and: ' و',
    sweepBody: (names: string, savings: string) => `المتبقي في ${names} يمكن نقله إلى ${savings}.`,
    monthEnd: 'نهاية الشهر',
    trialEnds: (name: string) => `تجربة ${name} تنتهي غدًا`,
    renews: (name: string) => `${name} يتجدد غدًا`,
    trialBody: (price: string) => `سيتحول إلى ${price}. ألغِه اليوم إن كنت لا تريد الدفع.`,
    renewBody: (price: string) => `${price} من مخصص اشتراكاتك.`,
    subscriptions: 'الاشتراكات',
    dueToday: (amount: string, name: string) => `${amount} من ${name} مستحقة اليوم`,
    expectedBody: 'وصلت؟ اضغط لتسجيلها وتقسيمها.',
    moneyIn: 'أموال قادمة',
    payToday: (name: string, amount: string) => `ادفع لـ ${name} ${amount} اليوم`,
    owedToday: (name: string, amount: string) => `${name} يجب أن يدفع لك ${amount} اليوم`,
    oweBody: 'سجّله في الديون عند الدفع.',
    owedBody: 'وصلك؟ سجّله في الديون.',
    debt: 'دَين',
  },
});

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
  /** No fixed salary: no salary-day reminder. */
  incomeVaries?: boolean;
};

// Android repeats a monthly reminder on the same day number; the 29th–31st would skip short months.
const monthDay = (day: number) => Math.min(day, 28);
const at = (sched: Schedule) => ({ hour: Math.floor(sched.minute / 60), minute: sched.minute % 60 });
const egp = (piasters: number) => withCurrency(formatEgp(piasters));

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
  incomeVaries = false,
}: NotifyInput): PlannedNotification[] {
  const monthly = (sched: Schedule) => ({ kind: 'monthly' as const, day: monthDay(sched.day), ...at(sched) });
  const leftovers = [names.daily, names.personal, names.buffer].filter(Boolean);
  const plan: PlannedNotification[] = (
    [
    {
      id: 'salary',
      channel: 'reminders',
      title: s.salaryTitle,
      body: s.salaryBody,
      subtitle: s.payday,
      url: '/income?type=salary',
      trigger: monthly(schedules.salary),
    },
    {
      id: 'family',
      channel: 'reminders',
      title: amounts.family ? s.sendAmount(egp(amounts.family), names.family) : s.sendMoney(names.family),
      body: s.familyBody(names.family),
      subtitle: names.family,
      url: '/',
      trigger: monthly(schedules.family),
    },
    {
      id: 'savings',
      channel: 'reminders',
      title: amounts.savings ? s.moveAmount(egp(amounts.savings), names.savings) : s.moveMoney(names.savings),
      body: s.savingsBody,
      subtitle: names.savings,
      url: '/',
      trigger: monthly(schedules.savings),
    },
    {
      id: 'buffer',
      channel: 'reminders',
      title: amounts.buffer ? s.moveAmount(egp(amounts.buffer), names.buffer) : s.moveMoney(names.buffer),
      body: s.bufferBody,
      subtitle: names.buffer,
      url: '/',
      trigger: monthly(schedules.buffer),
    },
    {
      id: 'sweep',
      channel: 'reminders',
      title: s.sweepTitle,
      body: s.sweepBody(
        `${leftovers.slice(0, -1).join(s.comma)}${leftovers.length > 1 ? s.and : ''}${leftovers.at(-1)}`,
        names.savings,
      ),
      subtitle: s.monthEnd,
      url: '/',
      trigger: monthly(schedules.sweep),
    },
    ] satisfies PlannedNotification[]
    // A deleted account's reminder (Family, Buffer) is left out.
  )
    .filter((n) => !['family', 'savings', 'buffer'].includes(n.id) || names[n.id])
    .filter((n) => !(incomeVaries && n.id === 'salary'));

  for (const sub of subscriptions) {
    const date = onDay(sub.renewsOn, 10, 0, 1);
    if (date <= now) continue;
    plan.push({
      id: `renewal-${sub.id}`,
      channel: 'renewals',
      title: sub.trial ? s.trialEnds(sub.name) : s.renews(sub.name),
      body: sub.trial ? s.trialBody(egp(sub.price)) : s.renewBody(egp(sub.price)),
      subtitle: s.subscriptions,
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
      title: s.dueToday(egp(e.amount), e.name),
      body: s.expectedBody,
      subtitle: s.moneyIn,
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
      title: d.direction === 'owe' ? s.payToday(d.name, egp(d.left)) : s.owedToday(d.name, egp(d.left)),
      body: d.direction === 'owe' ? s.oweBody : s.owedBody,
      subtitle: s.debt,
      url: '/debts',
      trigger: { kind: 'date', date },
    });
  }
  return plan;
}
