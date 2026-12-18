import { router, useFocusEffect, type Href } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import * as Updates from 'expo-updates';
import {
  Bell,
  ChevronRight,
  CreditCard,
  DatabaseBackup,
  Fingerprint,
  MessageSquareText,
  BanknoteArrowDown,
  Palette,
  PieChart,
  Target,
  type LucideIcon,
  RefreshCw,
} from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { Appear } from '../../components/motion';
import { Card, PAGE_PADDING, ScreenTitle, Section } from '../../components/ui';
import { fixedTotal, type AccountKey } from '../../core/budget';
import { formatEgp } from '../../core/money';
import { formatTime, ordinal } from '../../core/reminders';
import { useAccounts } from '../../db/accounts';
import { getExpected, getGoals, getPlan, getSchedules, getSources } from '../../db/repo';
import { isLockOn, lockUnavailable, setLock } from '../../db/lock';
import { isSmsOn, smsSupported, turnOffSms, turnOnSms } from '../../db/smsSync';
import { fonts, useTheme } from '../../theme';

type Item = { href: Href; Icon: LucideIcon; title: string; summary: string; extra?: React.ReactNode };

/** Settings is a short menu; each item opens its own page. */
export default function Settings() {
  const theme = useTheme();
  const db = useSQLiteContext();
  const { names, colors } = useAccounts();
  const [summary, setSummary] = useState<{
    sources: number;
    fixed: number;
    salary: string;
    expected: number;
    goals: number;
  } | null>(null);

  useFocusEffect(
    useCallback(() => {
      Promise.all([getSources(db), getPlan(db), getSchedules(db), getExpected(db), getGoals(db)]).then(
        ([sources, plan, schedules, expected, goals]) =>
          setSummary({
            sources: sources.length,
            fixed: fixedTotal(plan),
            expected: expected.length,
            goals: goals.length,
            salary: `Salary on the ${ordinal(schedules.salary.day)} at ${formatTime(schedules.salary.minute)}`,
          }),
      );
    }, [db]),
  );

  if (!summary) return null;

  const keys = Object.keys(names) as AccountKey[];
  const money: Item[] = [
    {
      href: '/manage/split',
      Icon: PieChart,
      title: 'Monthly split',
      summary: `${formatEgp(summary.fixed)} EGP fixed, the rest shared`,
    },
    {
      href: '/manage/accounts',
      Icon: Palette,
      title: 'Accounts',
      summary: `${keys.length} accounts`,
      extra: (
        <View style={styles.dots}>
          {keys.map((k) => (
            <View key={k} style={[styles.dot, { backgroundColor: colors[k] }]} />
          ))}
        </View>
      ),
    },
    {
      href: '/goals',
      Icon: Target,
      title: 'Savings goals',
      summary: summary.goals === 0 ? 'No goals yet' : `${summary.goals} ${summary.goals === 1 ? 'goal' : 'goals'}`,
    },
    {
      href: '/expected',
      Icon: BanknoteArrowDown,
      title: 'Expected money',
      summary: summary.expected === 0 ? 'Nothing on the way' : `${summary.expected} on the way`,
    },
    {
      href: '/manage/sources',
      Icon: CreditCard,
      title: 'Cards & wallets',
      summary:
        summary.sources === 0
          ? 'None yet'
          : `${summary.sources} ${summary.sources === 1 ? 'card or wallet' : 'cards and wallets'}`,
    },
  ];
  const app: Item[] = [
    { href: '/manage/reminders', Icon: Bell, title: 'Reminders', summary: summary.salary },
    { href: '/manage/backup', Icon: DatabaseBackup, title: 'Backup', summary: 'Save or restore your data' },
  ];

  const row = (item: Item, i: number) => (
    <Appear key={item.title} index={i}>
      <Pressable
        onPress={() => router.push(item.href)}
        accessibilityRole="button"
        accessibilityLabel={`${item.title}: ${item.summary}`}
        style={({ pressed }) => [styles.row, { opacity: pressed ? 0.6 : 1 }]}
      >
        <View style={[styles.icon, { backgroundColor: theme.raised }]}>
          <item.Icon color={theme.text} size={18} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={[styles.title, { color: theme.text }]}>{item.title}</Text>
          <Text style={[styles.summary, { color: theme.muted }]} numberOfLines={1}>
            {item.summary}
          </Text>
        </View>
        {item.extra}
        <ChevronRight color={theme.muted} size={18} />
      </Pressable>
    </Appear>
  );

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <ScreenTitle title="Settings" subtitle="Manage your money and the app" />
      <View style={styles.body}>
        <Section title="Money">
          <Card>{money.map(row)}</Card>
        </Section>
        <Section title="App">
          <Card>
            {app.map((item, i) => row(item, money.length + i))}
            <LockRow />
            <SmsRow />
            <UpdateRow />
          </Card>
        </Section>
      </View>
    </ScrollView>
  );
}

/** Reading bank messages: Android only, and only in the installed app (Expo Go can't load our reader). */
function SmsRow() {
  const theme = useTheme();
  const db = useSQLiteContext();
  const [on, setOn] = useState<boolean | null>(null);
  const [note, setNote] = useState<string | null>(null);
  useFocusEffect(
    useCallback(() => {
      if (Platform.OS !== 'android') return;
      isSmsOn().then(setOn);
    }, []),
  );
  if (on === null) return null;
  const supported = smsSupported();
  return (
    <View style={styles.row}>
      <View style={[styles.icon, { backgroundColor: theme.raised }]}>
        <MessageSquareText color={on ? theme.success : theme.text} size={18} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[styles.title, { color: theme.text }]}>Bank messages</Text>
        <Text style={[styles.summary, { color: note ? theme.warning : theme.muted }]}>
          {note ?? (!supported ? 'Works in the installed app' : on ? 'Reads new ones when you open the app' : 'Off')}
        </Text>
      </View>
      <Switch
        value={on}
        disabled={!supported}
        onValueChange={async (value) => {
          setNote(null);
          if (!value) {
            await turnOffSms();
            return setOn(false);
          }
          if (await turnOnSms(db)) setOn(true);
          else setNote('Allow SMS in Android settings to use this.');
        }}
        trackColor={{ false: theme.raised, true: theme.success }}
        thumbColor={supported ? theme.text : theme.muted}
        accessibilityLabel="Bank messages"
      />
    </View>
  );
}

/** The fingerprint lock: a switch right in the menu, since there's nothing else to set. */
function LockRow() {
  const theme = useTheme();
  const [on, setOn] = useState<boolean | null>(null);
  const [note, setNote] = useState<string | null>(null);
  useFocusEffect(
    useCallback(() => {
      if (Platform.OS === 'web') return;
      isLockOn().then(setOn);
    }, []),
  );
  if (on === null) return null;
  return (
    <View style={styles.row}>
      <View style={[styles.icon, { backgroundColor: theme.raised }]}>
        <Fingerprint color={on ? theme.success : theme.text} size={18} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[styles.title, { color: theme.text }]}>Fingerprint lock</Text>
        <Text style={[styles.summary, { color: note ? theme.warning : theme.muted }]}>
          {note ?? (on ? 'Asks for your fingerprint to open' : 'Off')}
        </Text>
      </View>
      <Switch
        value={on}
        onValueChange={async (value) => {
          setNote(null);
          if (value) {
            const why = await lockUnavailable();
            if (why) return setNote(why);
          }
          if (await setLock(value)) setOn(value);
          else setNote('Not turned on: the fingerprint didn’t match.');
        }}
        trackColor={{ false: theme.raised, true: theme.success }}
        thumbColor={theme.text}
        accessibilityLabel="Fingerprint lock"
      />
    </View>
  );
}

type UpdateState = 'idle' | 'checking' | 'latest' | 'downloading' | 'ready' | 'failed';

/** Checks Expo for a newer version of the app's code, downloads it, and restarts into it. */
function UpdateRow() {
  const theme = useTheme();
  const [state, setState] = useState<UpdateState>('idle');
  // Updates only run in the installed app, not in Expo Go or the browser.
  const enabled = Platform.OS !== 'web' && Updates.isEnabled;
  const builtAt = Updates.createdAt
    ? Updates.createdAt.toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
    : null;

  async function check() {
    setState('checking');
    try {
      const result = await Updates.checkForUpdateAsync();
      if (!result.isAvailable) return setState('latest');
      setState('downloading');
      await Updates.fetchUpdateAsync();
      setState('ready');
    } catch {
      setState('failed');
    }
  }

  const summary: Record<UpdateState, string> = {
    idle: builtAt ? `This version is from ${builtAt}` : 'See if there is a newer version',
    checking: 'Checking…',
    latest: 'You have the latest version',
    downloading: 'Downloading the update…',
    ready: 'Update ready. Restart to use it',
    failed: "Couldn't reach the update server. Try again",
  };
  const tone =
    state === 'failed' ? theme.warning : state === 'ready' || state === 'latest' ? theme.success : theme.muted;
  const busy = state === 'checking' || state === 'downloading';
  const ready = state === 'ready';

  return (
    <View style={styles.row}>
      <View style={[styles.icon, { backgroundColor: theme.raised }]}>
        <RefreshCw color={ready ? theme.success : theme.text} size={18} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[styles.title, { color: theme.text }]}>App updates</Text>
        <Text style={[styles.summary, { color: enabled ? tone : theme.muted }]}>
          {enabled ? summary[state] : 'Works in the installed app'}
        </Text>
      </View>
      {enabled && (
        <Pressable
          onPress={ready ? () => Updates.reloadAsync() : check}
          disabled={busy}
          accessibilityRole="button"
          style={({ pressed }) => [
            styles.smallButton,
            {
              backgroundColor: ready ? theme.text : theme.raised,
              borderColor: ready ? theme.text : theme.line,
              opacity: busy ? 0.5 : pressed ? 0.7 : 1,
            },
          ]}
        >
          <Text style={[styles.smallButtonText, { color: ready ? theme.background : theme.text }]}>
            {ready ? 'Restart' : busy ? 'Wait' : 'Check'}
          </Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { paddingBottom: 40 },
  body: { paddingHorizontal: PAGE_PADDING },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64 },
  icon: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: fonts.medium, fontSize: 15 },
  summary: { fontFamily: fonts.regular, fontSize: 12.5 },
  smallButton: { height: 34, paddingHorizontal: 14, borderRadius: 10, borderWidth: 1, justifyContent: 'center' },
  smallButtonText: { fontFamily: fonts.medium, fontSize: 13 },
  dots: { flexDirection: 'row', marginRight: 4 },
  dot: { width: 10, height: 10, borderRadius: 5, marginLeft: -3, borderWidth: 1.5, borderColor: '#201D1A' },
});
