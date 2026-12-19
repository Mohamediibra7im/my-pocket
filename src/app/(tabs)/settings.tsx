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
  Languages,
  SunMoon,
} from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { Linking, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { Appear } from '../../components/motion';
import { Card, PAGE_PADDING, ScreenTitle, Section, SPACE } from '../../components/ui';
import { fixedTotal } from '../../core/budget';
import { formatEgp } from '../../core/money';
import { formatTime, ordinal } from '../../core/reminders';
import { useAccounts } from '../../db/accounts';
import { getExpected, getGoals, getPlan, getSchedules, getSources } from '../../db/repo';
import { isLockOn, lockUnavailable, setLock } from '../../db/lock';
import { getPayType } from '../../db/flags';
import { refreshWidgets } from '../../db/widgets';
import { findAppUpdate, SITE } from '../../db/appUpdate';
import { isSmsOn, smsSupported, turnOffSms, turnOnSms } from '../../db/smsSync';
import { fonts, getThemeChoice, setThemeChoice, useTheme, type ThemeChoice } from '../../theme';
import { common, plural } from '../../i18n/common';
import { defineStrings, flipX, isArabic, lang, setLang, type Lang } from '../../i18n/lang';

const PORTFOLIO = 'https://www.mohamediibrahim.dev/';

const s = defineStrings({
  en: {
    title: 'Settings',
    subtitle: 'Manage your money and the app',
    money: 'Money',
    app: 'App',
    look: 'Language & look',
    split: 'Monthly split',
    splitSummary: (fixed: string) => `${fixed} ${common.currency} fixed, the rest shared`,
    accounts: 'Accounts',
    goals: 'Savings goals',
    noGoals: 'No goals yet',
    expected: 'Expected money',
    nothingOnWay: 'Nothing on the way',
    onWay: (n: number) => `${n} on the way`,
    sources: 'Cards & wallets',
    noneYet: 'None yet',
    reminders: 'Reminders',
    salaryOn: (day: string, time: string) => `Salary on the ${day} at ${time}`,
    noSalary: 'Month runs 1st to last day',
    backup: 'Backup',
    backupSummary: 'Save or restore your data',
    sms: 'Bank messages',
    installedOnly: 'Works in the installed app',
    smsOn: 'Reads new ones when you open the app',
    off: 'Off',
    allowSms: 'Allow SMS in Android settings to use this.',
    lock: 'Fingerprint lock',
    lockOn: 'Asks for your fingerprint to open',
    lockFailed: 'Not turned on: the fingerprint didn’t match.',
    updates: 'App updates',
    builtAt: (when: string) => `This version is from ${when}`,
    lookForNewer: 'See if there is a newer version',
    checking: 'Checking…',
    latest: 'You have the latest version',
    downloading: 'Downloading the update…',
    ready: 'Update ready. Restart to use it',
    failed: "Couldn't reach the update server. Try again",
    newApk: 'A new version is out. Download and install it',
    download: 'Download',
    restart: 'Restart',
    wait: 'Wait',
    check: 'Check',
    language: 'Language',
    languageNote: 'The app restarts to switch',
    theme: 'Theme',
    themeNames: { system: 'Auto', light: 'Light', dark: 'Dark' } as Record<ThemeChoice, string>,
    themeNote: 'Auto follows your phone',
    madeBy: 'Made by',
    author: 'Mohamed Ibrahim',
  },
  ar: {
    title: 'الإعدادات',
    subtitle: 'تحكّم في أموالك وفي التطبيق',
    money: 'المال',
    app: 'التطبيق',
    look: 'اللغة والمظهر',
    split: 'التقسيم الشهري',
    splitSummary: (fixed: string) => `${fixed} ${common.currency} ثابتة، والباقي بالنسب`,
    accounts: 'الحسابات',
    goals: 'أهداف الادخار',
    noGoals: 'لا أهداف بعد',
    expected: 'أموال متوقعة',
    nothingOnWay: 'لا شيء في الطريق',
    onWay: (n: number) => `${n} في الطريق`,
    sources: 'البطاقات والمحافظ',
    noneYet: 'لا شيء بعد',
    reminders: 'التذكيرات',
    salaryOn: (day: string, time: string) => `الراتب يوم ${day} الساعة ${time}`,
    noSalary: 'الشهر من أوله لآخره',
    backup: 'النسخ الاحتياطي',
    backupSummary: 'احفظ بياناتك أو استرجعها',
    sms: 'رسائل البنك',
    installedOnly: 'يعمل في التطبيق المثبّت فقط',
    smsOn: 'يقرأ الرسائل الجديدة عند فتح التطبيق',
    off: 'متوقف',
    allowSms: 'اسمح بقراءة الرسائل من إعدادات أندرويد لتفعيله.',
    lock: 'قفل البصمة',
    lockOn: 'يطلب بصمتك عند الفتح',
    lockFailed: 'لم يُفعَّل: البصمة غير مطابقة.',
    updates: 'تحديثات التطبيق',
    builtAt: (when: string) => `هذه النسخة من ${when}`,
    lookForNewer: 'ابحث عن نسخة أحدث',
    checking: 'جارٍ البحث…',
    latest: 'لديك أحدث نسخة',
    downloading: 'جارٍ تنزيل التحديث…',
    ready: 'التحديث جاهز. أعد التشغيل لاستخدامه',
    failed: 'تعذّر الوصول لخادم التحديثات. حاول مرة أخرى',
    newApk: 'صدرت نسخة جديدة. نزّلها وثبّتها',
    download: 'تنزيل',
    restart: 'إعادة التشغيل',
    wait: 'انتظر',
    check: 'بحث',
    language: 'اللغة',
    languageNote: 'يُعاد تشغيل التطبيق للتبديل',
    theme: 'المظهر',
    themeNames: { system: 'تلقائي', light: 'فاتح', dark: 'داكن' } as Record<ThemeChoice, string>,
    themeNote: 'التلقائي يتبع هاتفك',
    madeBy: 'من تطوير',
    author: 'محمد إبراهيم',
  },
});

type Item = { href: Href; Icon: LucideIcon; title: string; summary: string; extra?: React.ReactNode };

/** Settings is a short menu; each item opens its own page. */
export default function Settings() {
  const theme = useTheme();
  const db = useSQLiteContext();
  const { colors, keys } = useAccounts();
  const [summary, setSummary] = useState<{
    sources: number;
    fixed: number;
    salary: string;
    expected: number;
    goals: number;
  } | null>(null);

  useFocusEffect(
    useCallback(() => {
      Promise.all([getSources(db), getPlan(db), getSchedules(db), getExpected(db), getGoals(db), getPayType()]).then(
        ([sources, plan, schedules, expected, goals, pay]) =>
          setSummary({
            sources: sources.length,
            fixed: fixedTotal(plan),
            expected: expected.length,
            goals: goals.length,
            salary:
              pay === 'varies' ? s.noSalary : s.salaryOn(ordinal(schedules.salary.day), formatTime(schedules.salary.minute)),
          }),
      );
    }, [db]),
  );

  if (!summary) return null;

  const money: Item[] = [
    {
      href: '/manage/split',
      Icon: PieChart,
      title: s.split,
      summary: s.splitSummary(formatEgp(summary.fixed)),
    },
    {
      href: '/manage/accounts',
      Icon: Palette,
      title: s.accounts,
      summary: plural(keys.length, { one: 'account', many: 'accounts' }, { one: 'حساب واحد', two: 'حسابان', few: 'حسابات', many: 'حسابًا' }),
      extra: (
        <View style={styles.dots}>
          {keys.map((k) => (
            <View key={k} style={[styles.dot, { backgroundColor: colors[k], borderColor: theme.card }]} />
          ))}
        </View>
      ),
    },
    {
      href: '/goals',
      Icon: Target,
      title: s.goals,
      summary:
        summary.goals === 0
          ? s.noGoals
          : plural(summary.goals, { one: 'goal', many: 'goals' }, { one: 'هدف واحد', two: 'هدفان', few: 'أهداف', many: 'هدفًا' }),
    },
    {
      href: '/expected',
      Icon: BanknoteArrowDown,
      title: s.expected,
      summary: summary.expected === 0 ? s.nothingOnWay : s.onWay(summary.expected),
    },
    {
      href: '/manage/sources',
      Icon: CreditCard,
      title: s.sources,
      summary:
        summary.sources === 0
          ? s.noneYet
          : plural(
              summary.sources,
              { one: 'card or wallet', many: 'cards and wallets' },
              { one: 'بطاقة أو محفظة', two: 'بطاقتان أو محفظتان', few: 'بطاقات ومحافظ', many: 'بطاقة ومحفظة' },
            ),
    },
  ];
  const app: Item[] = [
    { href: '/manage/reminders', Icon: Bell, title: s.reminders, summary: summary.salary },
    { href: '/manage/backup', Icon: DatabaseBackup, title: s.backup, summary: s.backupSummary },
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
        <ChevronRight color={theme.muted} size={18} style={flipX} />
      </Pressable>
    </Appear>
  );

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <ScreenTitle title={s.title} subtitle={s.subtitle} />
      <View style={styles.body}>
        <Section title={s.money}>
          <Card>{money.map(row)}</Card>
        </Section>
        <Section title={s.look}>
          <Card>
            <LanguageRow />
            <ThemeRow />
          </Card>
        </Section>
        <Section title={s.app}>
          <Card>
            {app.map((item, i) => row(item, money.length + i))}
            <LockRow />
            <SmsRow />
            <UpdateRow />
          </Card>
        </Section>
        <Pressable
          onPress={() => Linking.openURL(PORTFOLIO)}
          accessibilityRole="link"
          style={({ pressed }) => [styles.credit, { opacity: pressed ? 0.6 : 1 }]}
        >
          <Text style={[styles.summary, { color: theme.muted }]}>
            {common.appName} · {s.madeBy}{' '}
            <Text style={{ color: theme.text, fontFamily: fonts.medium, textDecorationLine: 'underline' }}>{s.author}</Text>
          </Text>
        </Pressable>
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
        <Text style={[styles.title, { color: theme.text }]}>{s.sms}</Text>
        <Text style={[styles.summary, { color: note ? theme.warning : theme.muted }]}>
          {note ?? (!supported ? s.installedOnly : on ? s.smsOn : s.off)}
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
          else setNote(s.allowSms);
        }}
        trackColor={{ false: theme.raised, true: theme.success }}
        thumbColor={supported ? theme.text : theme.muted}
        accessibilityLabel={s.sms}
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
        <Text style={[styles.title, { color: theme.text }]}>{s.lock}</Text>
        <Text style={[styles.summary, { color: note ? theme.warning : theme.muted }]}>
          {note ?? (on ? s.lockOn : s.off)}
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
          else setNote(s.lockFailed);
        }}
        trackColor={{ false: theme.raised, true: theme.success }}
        thumbColor={theme.text}
        accessibilityLabel={s.lock}
      />
    </View>
  );
}

type UpdateState = 'idle' | 'checking' | 'latest' | 'downloading' | 'ready' | 'failed' | 'newApk';

/** Checks Expo for a newer version of the app's code, downloads it, and restarts into it. */
function UpdateRow() {
  const theme = useTheme();
  const [state, setState] = useState<UpdateState>('idle');
  // Updates only run in the installed app, not in Expo Go or the browser.
  const enabled = Platform.OS !== 'web' && Updates.isEnabled;
  const builtAt = Updates.createdAt
    ? Updates.createdAt.toLocaleString(isArabic ? 'ar-EG-u-nu-latn' : 'en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
    : null;

  const [apk, setApk] = useState(`${SITE}/my-pocket.apk`);

  async function check() {
    setState('checking');
    try {
      const update = await findAppUpdate();
      if (!update) return setState('latest');
      // Native changes can't come over the air: a new APK from the site.
      if (update.kind === 'apk') {
        setApk(update.apk);
        return setState('newApk');
      }
      setState('downloading');
      await Updates.fetchUpdateAsync();
      setState('ready');
    } catch {
      setState('failed');
    }
  }

  const summary: Record<UpdateState, string> = {
    idle: builtAt ? s.builtAt(builtAt) : s.lookForNewer,
    checking: s.checking,
    latest: s.latest,
    downloading: s.downloading,
    ready: s.ready,
    failed: s.failed,
    newApk: s.newApk,
  };
  const tone =
    state === 'failed' || state === 'newApk'
      ? theme.warning
      : state === 'ready' || state === 'latest'
        ? theme.success
        : theme.muted;
  const busy = state === 'checking' || state === 'downloading';
  const ready = state === 'ready';
  const newApk = state === 'newApk';

  return (
    <View style={styles.row}>
      <View style={[styles.icon, { backgroundColor: theme.raised }]}>
        <RefreshCw color={ready ? theme.success : theme.text} size={18} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[styles.title, { color: theme.text }]}>{s.updates}</Text>
        <Text style={[styles.summary, { color: enabled ? tone : theme.muted }]}>
          {enabled ? summary[state] : s.installedOnly}
        </Text>
      </View>
      {enabled && (
        <Pressable
          onPress={ready ? () => Updates.reloadAsync() : newApk ? () => Linking.openURL(apk) : check}
          disabled={busy}
          accessibilityRole="button"
          style={({ pressed }) => [
            styles.smallButton,
            {
              backgroundColor: ready || newApk ? theme.text : theme.raised,
              borderColor: ready || newApk ? theme.text : theme.line,
              opacity: busy ? 0.5 : pressed ? 0.7 : 1,
            },
          ]}
        >
          <Text style={[styles.smallButtonText, { color: ready || newApk ? theme.background : theme.text }]}>
            {ready ? s.restart : newApk ? s.download : busy ? s.wait : s.check}
          </Text>
        </Pressable>
      )}
    </View>
  );
}

/** A small row of choices (language, theme). */
function Choices<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { key: T; label: string }[];
  value: T;
  onChange: (key: T) => void;
}) {
  const theme = useTheme();
  return (
    <View style={[styles.choices, { backgroundColor: theme.raised, borderColor: theme.line }]}>
      {options.map((o) => {
        const selected = o.key === value;
        return (
          <Pressable
            key={o.key}
            onPress={() => !selected && onChange(o.key)}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
            style={[styles.choice, selected && { backgroundColor: theme.text }]}
          >
            <Text style={[styles.choiceText, { color: selected ? theme.background : theme.muted }]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Each language's name in itself, so you can find yours whatever the app shows now. */
const languages: { key: Lang; label: string }[] = [
  { key: 'en', label: 'English' },
  { key: 'ar', label: 'العربية' },
];

function LanguageRow() {
  const theme = useTheme();
  return (
    <View style={styles.row}>
      <View style={[styles.icon, { backgroundColor: theme.raised }]}>
        <Languages color={theme.text} size={18} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[styles.title, { color: theme.text }]}>{s.language}</Text>
        <Text style={[styles.summary, { color: theme.muted }]}>{s.languageNote}</Text>
      </View>
      <Choices options={languages} value={lang} onChange={(next) => setLang(next)} />
    </View>
  );
}

function ThemeRow() {
  const theme = useTheme();
  const db = useSQLiteContext();
  const { names, colors } = useAccounts();
  const [choice, setChoice] = useState<ThemeChoice>(getThemeChoice);
  const options = (['system', 'light', 'dark'] as const).map((key) => ({ key, label: s.themeNames[key] }));
  return (
    <View style={styles.row}>
      <View style={[styles.icon, { backgroundColor: theme.raised }]}>
        <SunMoon color={theme.text} size={18} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[styles.title, { color: theme.text }]}>{s.theme}</Text>
        <Text style={[styles.summary, { color: theme.muted }]}>{s.themeNote}</Text>
      </View>
      <Choices
        options={options}
        value={choice}
        onChange={(next) => {
          setChoice(next);
          setThemeChoice(next);
          // Widgets are pictures drawn by the app: redraw them in the new theme now.
          refreshWidgets(db, names, colors);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  credit: { alignItems: 'center', paddingVertical: 20 },
  choices: { flexDirection: 'row', borderWidth: 1, borderRadius: 12, padding: 3, gap: 3 },
  choice: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 9 },
  choiceText: { fontFamily: fonts.medium, fontSize: 12.5 },
  page: { paddingBottom: SPACE.bottom },
  body: { paddingHorizontal: PAGE_PADDING },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64 },
  icon: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: fonts.medium, fontSize: 15 },
  summary: { fontFamily: fonts.regular, fontSize: 12.5 },
  smallButton: { height: 34, paddingHorizontal: 14, borderRadius: 10, borderWidth: 1, justifyContent: 'center' },
  smallButtonText: { fontFamily: fonts.medium, fontSize: 13 },
  dots: { flexDirection: 'row', marginRight: 4 },
  dot: { width: 10, height: 10, borderRadius: 5, marginLeft: -3, borderWidth: 1.5 },
});
