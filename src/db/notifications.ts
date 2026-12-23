import * as Notifications from 'expo-notifications';
import type { SQLiteDatabase } from 'expo-sqlite';
import Storage from 'expo-sqlite/kv-store';
import { Platform } from 'react-native';
import type { AccountKey } from '../core/budget';
import { planNotifications, type ReminderChannel } from '../core/notify';
import { debtLeft } from '../core/debts';
import {
  countReviewItems,
  getBalances,
  getCycleStart,
  getDebts,
  getExpected,
  getPlan,
  getSchedules,
  getSubscriptions,
  type AutoRecorded,
} from './repo';
import { getPayType } from './flags';
import { formatEgp } from '../core/money';
import { plural, withCurrency } from '../i18n/common';
import { defineStrings } from '../i18n/lang';

const s = defineStrings({
  en: {
    channels: {
      reminders: {
        name: 'Your money days',
        description: 'Salary day, sending to family, moving to savings and month end.',
      },
      renewals: { name: 'Subscription renewals', description: 'The day before a subscription renews or a trial ends.' },
      'money-in': { name: 'Money coming in', description: 'When an expected payment is due.' },
      transactions: { name: 'Bank messages', description: 'Each payment as it is recorded, and messages to review.' },
    } as Record<ReminderChannel | 'transactions', { name: string; description: string }>,
    paid: (amount: string, place: string | null) => (place ? `${amount} at ${place}` : `${amount} spent`),
    paidBody: (account: string, left: string) => `Recorded from ${account}, ${left} left. Tap to change it.`,
    paidMany: (n: number, amount: string) => `${n} payments recorded, ${amount}`,
    paidManyBody: 'Tap to see them in Activity.',
    review: (n: number) => (n === 1 ? '1 bank message to review' : `${n} bank messages to review`),
    reviewBody: 'It counts once you add it. Tap to review.',
    testTitle: (name: string) => `Move ${withCurrency(formatEgp(200000))} to ${name}`,
    testBody: 'This is how My Pocket reminds you. Tap to open the app.',
    test: 'Test',
  },
  ar: {
    channels: {
      reminders: {
        name: 'أيام أموالك',
        description: 'يوم الراتب، والإرسال للعائلة، والنقل للادخار، ونهاية الشهر.',
      },
      renewals: { name: 'تجديد الاشتراكات', description: 'قبل تجديد الاشتراك أو انتهاء التجربة بيوم.' },
      'money-in': { name: 'أموال قادمة', description: 'عندما يحين موعد مبلغ متوقع.' },
      transactions: { name: 'رسائل البنك', description: 'كل عملية عند تسجيلها، والرسائل التي تحتاج مراجعة.' },
    },
    paid: (amount: string, place: string | null) => (place ? `${amount} لدى ${place}` : `صُرف ${amount}`),
    paidBody: (account: string, left: string) => `سُجّل من ${account}، والمتبقي ${left}. اضغط لتعديله.`,
    paidMany: (n: number, amount: string) =>
      `سُجّلت ${plural(n, { one: '', many: '' }, { one: 'عملية واحدة', two: 'عمليتان', few: 'عمليات', many: 'عملية' })} بقيمة ${amount}`,
    paidManyBody: 'اضغط لرؤيتها في الحركة.',
    review: (n: number) =>
      `${plural(n, { one: '', many: '' }, { one: 'رسالة بنك واحدة', two: 'رسالتا بنك', few: 'رسائل بنك', many: 'رسالة بنك' })} للمراجعة`,
    reviewBody: 'لا تُحتسب حتى تضيفها. اضغط للمراجعة.',
    testTitle: (name: string) => `انقل ${withCurrency(formatEgp(200000))} إلى ${name}`,
    testBody: 'هكذا تذكّرك محفظتي. اضغط لفتح التطبيق.',
    test: 'تجربة',
  },
});

// The app's warm accent: tints the small icon and the app name in each notification.
const ACCENT = '#E8825A';
const OFF = 'notifications-off';

const channels = s.channels;

/** Banners show while the app is open too. */
export function configureNotifications() {
  if (Platform.OS === 'web') return;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldPlaySound: true,
      shouldSetBadge: false,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  });
}

async function createChannels() {
  for (const [id, c] of Object.entries(channels)) {
    await Notifications.setNotificationChannelAsync(id, {
      name: c.name,
      description: c.description,
      // Exported through `export *` from a types file, which eslint-plugin-import can't follow; TypeScript checks it.
      // eslint-disable-next-line import/namespace
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 180, 120, 180],
      lightColor: ACCENT,
    });
  }
}

export type NotificationState = 'on' | 'off' | 'blocked' | 'unsupported';

/** On: allowed by Android and not turned off in the app. Blocked: Android said no. */
export async function notificationState(): Promise<NotificationState> {
  if (Platform.OS === 'web') return 'unsupported';
  const { status, canAskAgain } = await Notifications.getPermissionsAsync();
  // Android says "denied" before it has ever asked; it is only blocked once it won't ask again.
  if (status !== 'granted') return canAskAgain ? 'off' : 'blocked';
  return (await Storage.getItem(OFF)) === '1' ? 'off' : 'on';
}

/** Asks Android (the prompt only appears once a channel exists), then schedules everything. */
export async function turnOnNotifications(db: SQLiteDatabase, names: Record<AccountKey, string>) {
  await createChannels();
  const { status } = await Notifications.requestPermissionsAsync();
  if (status !== 'granted') return notificationState();
  await Storage.removeItem(OFF);
  await rescheduleNotifications(db, names);
  return 'on' as const;
}

/** Asks for notifications where they matter (bank messages turned on), unless you turned them off or said no. */
export async function askForNotifications(db: SQLiteDatabase, names: Record<AccountKey, string>) {
  if ((await notificationState()) !== 'off' || (await Storage.getItem(OFF)) === '1') return;
  await turnOnNotifications(db, names);
}

export async function turnOffNotifications() {
  await Storage.setItem(OFF, '1');
  await Notifications.cancelAllScheduledNotificationsAsync();
}

/** Replaces every scheduled notification with what the data says now. Safe to call often. */
export async function rescheduleNotifications(db: SQLiteDatabase, names: Record<AccountKey, string>) {
  if ((await notificationState()) !== 'on') return;
  await createChannels();
  const [schedules, plan, balances, cycleStart, subscriptions, expected, debts, pay] = await Promise.all([
    getSchedules(db),
    getPlan(db),
    getBalances(db),
    getCycleStart(db),
    getSubscriptions(db),
    getExpected(db),
    getDebts(db),
    getPayType(),
  ]);
  // Shares change with each salary: remind with what this month's salary gave each account.
  const amounts =
    cycleStart === null ? plan.amounts : Object.fromEntries(balances.map((b) => [b.key, b.allocated]));
  const planned = planNotifications({
    now: new Date(),
    schedules,
    amounts,
    // Only accounts in use: a deleted one gets no reminder.
    names: Object.fromEntries(balances.map((b) => [b.key, names[b.key]])),
    subscriptions,
    expected,
    incomeVaries: pay === 'varies',
    debts: debts
      .filter((d) => debtLeft(d) > 0 && d.dueOn)
      .map((d) => ({ id: d.id, name: d.name, direction: d.direction, left: debtLeft(d), dueOn: d.dueOn! })),
  });
  await Notifications.cancelAllScheduledNotificationsAsync();
  for (const n of planned) {
    await Notifications.scheduleNotificationAsync({
      identifier: n.id,
      content: { title: n.title, body: n.body, subtitle: n.subtitle, color: ACCENT, data: { url: n.url } },
      trigger:
        n.trigger.kind === 'monthly'
          ? {
              type: Notifications.SchedulableTriggerInputTypes.MONTHLY,
              day: n.trigger.day,
              hour: n.trigger.hour,
              minute: n.trigger.minute,
              channelId: n.channel,
            }
          : { type: Notifications.SchedulableTriggerInputTypes.DATE, date: n.trigger.date, channelId: n.channel },
    });
  }
}

const REVIEW = 'sms-review';
const paymentId = (transactionId: number) => `payment-${transactionId}`;

/**
 * After reading bank messages: what was recorded, and how many wait for you. One of each at most.
 * `settled`: rows that stopped being a payment or something to review.
 */
export async function notifyMessages(
  db: SQLiteDatabase,
  { recorded, toReview }: { recorded: AutoRecorded[]; toReview: number },
  names: Record<AccountKey, string>,
  settled: number[] = [],
) {
  if ((await notificationState()) !== 'on') return;
  // A payment that turned out to be a move between your own cards: what was said about it goes.
  for (const id of settled) await Notifications.dismissNotificationAsync(paymentId(id)).catch(() => {});
  if (settled.length && (await countReviewItems(db)) === 0) await Notifications.dismissNotificationAsync(REVIEW).catch(() => {});
  await createChannels();
  const egp = (piasters: number) => withCurrency(formatEgp(piasters));
  // Shown at once rather than after a second: rescheduling the reminders cancels anything still waiting.
  const show = (title: string, body: string, url: string, identifier?: string) =>
    Notifications.scheduleNotificationAsync({
      identifier,
      content: { title, body, color: ACCENT, data: { url } },
      trigger: { channelId: 'transactions' },
    });
  if (recorded.length === 1) {
    const [t] = recorded;
    const left = (await getBalances(db)).find((b) => b.key === t.account)?.left ?? 0;
    await show(s.paid(egp(t.amount), t.merchant), s.paidBody(names[t.account], egp(left)), `/transaction/${t.id}`, paymentId(t.id));
  } else if (recorded.length > 1) {
    await show(s.paidMany(recorded.length, egp(recorded.reduce((sum, t) => sum + t.amount, 0))), s.paidManyBody, '/activity');
  }
  // The same id each time, so a new count replaces the old one.
  if (toReview > 0) await show(s.review(await countReviewItems(db)), s.reviewBody, '/review', REVIEW);
}

/** Shows one right away, so you can see how they look. */
export async function sendTestNotification(names: Record<AccountKey, string>) {
  await createChannels();
  await Notifications.scheduleNotificationAsync({
    content: {
      title: s.testTitle(names.savings),
      body: s.testBody,
      subtitle: s.test,
      color: ACCENT,
      data: { url: '/' },
    },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: 2, channelId: 'reminders' },
  });
}
