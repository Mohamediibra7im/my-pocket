import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { BellRing, Send } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { Linking, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { useAccounts } from '../db/accounts';
import {
  notificationState,
  sendTestNotification,
  turnOffNotifications,
  turnOnNotifications,
  type NotificationState,
} from '../db/notifications';
import { fonts, useTheme } from '../theme';
import { Logo } from './Logo';
import { Card, Section } from './ui';
import { formatEgp } from '../core/money';
import { common, withCurrency } from '../i18n/common';
import { defineStrings } from '../i18n/lang';

const s = defineStrings({
  en: {
    title: 'Notifications',
    hint: 'On your days, a day before renewals, and when money is due.',
    now: 'now',
    previewTitle: (name: string) => `Move ${withCurrency(formatEgp(200000))} to ${name}`,
    previewBody: 'Pay yourself first: move it before it gets spent.',
    reminders: 'Reminders',
    failed: 'Could not change that. Try again.',
    on: 'On',
    blocked: 'Blocked in Android settings',
    off: 'Off',
    openSettings: 'Open settings',
    sent: 'Sent. Check your notifications',
    sendTest: 'Send a test',
  },
  ar: {
    title: 'الإشعارات',
    hint: 'في أيامك، وقبل التجديد بيوم، وعندما يحين موعد مبلغ.',
    now: 'الآن',
    previewTitle: (name: string) => `انقل ${withCurrency(formatEgp(200000))} إلى ${name}`,
    previewBody: 'ادفع لنفسك أولًا: انقله قبل أن يُصرف.',
    reminders: 'التذكيرات',
    failed: 'تعذّر التغيير. حاول مرة أخرى.',
    on: 'مفعّلة',
    blocked: 'محظورة في إعدادات Android',
    off: 'متوقفة',
    openSettings: 'فتح الإعدادات',
    sent: 'تم الإرسال. راجع إشعاراتك',
    sendTest: 'إرسال تجربة',
  },
});

/** Turn reminders on or off, try one, and see how they look on the lock screen. */
export function NotificationsCard() {
  const theme = useTheme();
  const db = useSQLiteContext();
  const { names } = useAccounts();
  const [state, setState] = useState<NotificationState | null>(null);
  const [sent, setSent] = useState(false);
  const [failed, setFailed] = useState(false);

  useFocusEffect(
    useCallback(() => {
      notificationState().then(setState);
    }, []),
  );

  if (state === null || state === 'unsupported') return null;
  const on = state === 'on';

  async function toggle(value: boolean) {
    setFailed(false);
    try {
      if (value) setState(await turnOnNotifications(db, names));
      else {
        await turnOffNotifications();
        setState('off');
      }
    } catch {
      setFailed(true);
      setState(await notificationState());
    }
  }

  return (
    <Section title={s.title} hint={s.hint}>
      <Card plain>
        {/* How one looks, in the app's own colours */}
        <View style={[styles.preview, { backgroundColor: theme.raised, opacity: on ? 1 : 0.55 }]}>
          <View style={styles.previewHead}>
            <View style={[styles.appIcon, { backgroundColor: theme.background }]}>
              <Logo size={16} />
            </View>
            <Text style={[styles.appName, { color: '#E8825A' }]}>{common.appName}</Text>
            <Text style={[styles.previewMeta, { color: theme.muted }]}>· {names.savings} · {s.now}</Text>
          </View>
          <Text style={[styles.previewTitle, { color: theme.text }]}>{s.previewTitle(names.savings)}</Text>
          <Text style={[styles.previewBody, { color: theme.muted }]}>
            {s.previewBody}
          </Text>
        </View>

        <View style={styles.row}>
          <View style={[styles.icon, { backgroundColor: theme.raised }]}>
            <BellRing color={on ? theme.success : theme.muted} size={18} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={[styles.title, { color: theme.text }]}>{s.reminders}</Text>
            <Text style={[styles.meta, { color: failed || state === 'blocked' ? theme.warning : theme.muted }]}>
              {failed
                ? s.failed
                : on
                  ? s.on
                  : state === 'blocked'
                    ? s.blocked
                    : s.off}
            </Text>
          </View>
          {state === 'blocked' ? (
            <Pressable
              onPress={() => Linking.openSettings()}
              accessibilityRole="button"
              style={({ pressed }) => [styles.small, { borderColor: theme.warning, opacity: pressed ? 0.7 : 1 }]}
            >
              <Text style={[styles.smallText, { color: theme.warning }]}>{s.openSettings}</Text>
            </Pressable>
          ) : (
            <Switch
              value={on}
              onValueChange={toggle}
              trackColor={{ false: theme.raised, true: theme.success }}
              ios_backgroundColor={theme.raised}
              thumbColor={theme.dark ? theme.text : theme.card}
              accessibilityLabel={s.reminders}
            />
          )}
        </View>

        {on && (
          <Pressable
            onPress={async () => {
              await sendTestNotification(names);
              setSent(true);
            }}
            accessibilityRole="button"
            style={({ pressed }) => [styles.test, { borderColor: theme.line, opacity: pressed ? 0.7 : 1 }]}
          >
            <Send color={theme.text} size={16} />
            <Text style={[styles.smallText, { color: theme.text }]}>
              {sent ? s.sent : s.sendTest}
            </Text>
          </Pressable>
        )}
      </Card>
    </Section>
  );
}

const styles = StyleSheet.create({
  preview: { borderRadius: 18, padding: 14, gap: 4 },
  previewHead: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 },
  appIcon: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  appName: { fontFamily: fonts.medium, fontSize: 12 },
  previewMeta: { fontFamily: fonts.regular, fontSize: 12 },
  previewTitle: { fontFamily: fonts.bold, fontSize: 14.5 },
  previewBody: { fontFamily: fonts.regular, fontSize: 13.5, lineHeight: 19 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  icon: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: fonts.bold, fontSize: 15 },
  meta: { fontFamily: fonts.regular, fontSize: 12.5 },
  small: { borderWidth: 1.5, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 7 },
  smallText: { fontFamily: fonts.medium, fontSize: 13.5 },
  test: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 12,
  },
});
