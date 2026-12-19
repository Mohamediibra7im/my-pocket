import * as Notifications from 'expo-notifications';
import type { SQLiteDatabase } from 'expo-sqlite';
import Storage from 'expo-sqlite/kv-store';
import { Platform } from 'react-native';
import type { AccountKey } from '../core/budget';
import { planNotifications, type ReminderChannel } from '../core/notify';
import { debtLeft } from '../core/debts';
import { getBalances, getCycleStart, getDebts, getExpected, getPlan, getSchedules, getSubscriptions } from './repo';
import { getPayType } from './flags';
import { formatEgp } from '../core/money';
import { withCurrency } from '../i18n/common';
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
    } as Record<ReminderChannel, { name: string; description: string }>,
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
    },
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
