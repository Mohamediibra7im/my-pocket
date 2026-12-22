import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { dueLabel } from '../../core/expected';
import { todayIso } from '../../core/subscriptions';
import { countReviewItems, getDebts, getExpected, sweepToSavings, type Expected } from '../../db/repo';
import { debtTotals } from '../../core/debts';
import type { SweepKey } from '../../core/sweep';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  BriefcaseBusiness,
  ChevronRight,
  MessageSquareText,
  PiggyBank,
  HandCoins,
  TriangleAlert,
} from 'lucide-react-native';
import { lowAccounts } from '../../core/alerts';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Donut } from '../../components/Donut';
import { PAGE_PADDING, ScreenTitle, Section, SPACE, CARD_RADIUS } from '../../components/ui';
import { ProgressBar } from '../../components/ProgressBar';
import { formatEgp } from '../../core/money';
import { useLoad } from '../../db/changes';
import { useBalances } from '../../db/useBalances';
import { fonts, useTheme } from '../../theme';
import { useAccounts } from '../../db/accounts';
import { Appear } from '../../components/motion';
import { common, plural, withCurrency } from '../../i18n/common';
import { defineStrings, flipX, isArabic } from '../../i18n/lang';

const days = (n: number) =>
  plural(n, { one: 'day', many: 'days' }, { one: 'يوم واحد', two: 'يومين', few: 'أيام', many: 'يومًا' });

const messages = (n: number) =>
  plural(
    n,
    { one: 'bank message', many: 'bank messages' },
    { one: 'رسالة بنك واحدة', two: 'رسالتا بنك', few: 'رسائل بنك', many: 'رسالة بنك' },
  );

const s = defineStrings({
  en: {
    youOwe: (amount: string) => `You owe ${withCurrency(amount)}`,
    owedToYou: (amount: string) => `Owed to you ${withCurrency(amount)}`,
    debts: 'Debts',
    nothingOwed: 'Nothing owed either way',
    noIncome: 'No income this month yet',
    noIncomeBody: 'Add this month’s income to start. It’s split across your accounts.',
    addIncome: 'Add income',
    leftNow: 'Left now',
    leftMonth: 'Left this month',
    canSpendWeek: 'You can spend this week',
    overWeek: 'Over this week by',
    weekLine: (week: number, weeks: number, daysLeft: number) => `Week ${week} of ${weeks} · ${days(daysLeft)} left`,
    sweepTitle: 'Month’s end: move leftovers',
    sweepBody: (savings: string) => `What’s left goes to ${savings}.`,
    sweepButton: (amount: string, savings: string) => `Move ${withCurrency(amount)} to ${savings}`,
    toReview: (n: number) => `${messages(n)} to review`,
    nothingCounts: 'Nothing counts until you add it',
    overBy: (name: string, amount: string) => `${name} is over by ${withCurrency(amount)}`,
    runningLow: (name: string) => `${name} is running low`,
    leftOf: (left: string, of: string) => `${withCurrency(left)} left of ${of}`,
    moveTo: (name: string) => `Move money to ${name}`,
    topUp: 'Top up',
    accounts: 'Accounts',
    accountsHint: 'What’s left in each, this month.',
    moveBetween: 'Move money between accounts',
    fromName: (amount: string, name: string) => `${withCurrency(amount)} from ${name}`,
    comingIn: 'Coming in',
    more: (n: number) => `${n} more`,
  },
  ar: {
    youOwe: (amount: string) => `عليك ${withCurrency(amount)}`,
    owedToYou: (amount: string) => `لك ${withCurrency(amount)}`,
    debts: 'الديون',
    nothingOwed: 'لا ديون عليك ولا لك',
    noIncome: 'لا دخل هذا الشهر بعد',
    noIncomeBody: 'أضف دخل هذا الشهر لتبدأ، ويُقسَّم على حساباتك.',
    addIncome: 'إضافة دخل',
    leftNow: 'المتبقي الآن',
    leftMonth: 'المتبقي هذا الشهر',
    canSpendWeek: 'يمكنك صرف هذا الأسبوع',
    overWeek: 'تجاوزت هذا الأسبوع بـ',
    weekLine: (week: number, weeks: number, daysLeft: number) =>
      `الأسبوع ${week} من ${weeks} · باقي ${days(daysLeft)}`,
    sweepTitle: 'نهاية الشهر: انقل المتبقي',
    sweepBody: (savings: string) => `ما تبقى يذهب إلى ${savings}.`,
    sweepButton: (amount: string, savings: string) => `انقل ${withCurrency(amount)} إلى ${savings}`,
    toReview: (n: number) => `${messages(n)} للمراجعة`,
    nothingCounts: 'لا يُحتسب شيء حتى تضيفه',
    overBy: (name: string, amount: string) => `${name} تجاوز الميزانية بـ ${withCurrency(amount)}`,
    runningLow: (name: string) => `${name} قارب على النفاد`,
    leftOf: (left: string, of: string) => `باقي ${withCurrency(left)} من ${of}`,
    moveTo: (name: string) => `انقل أموالًا إلى ${name}`,
    topUp: 'زوِّد',
    accounts: 'الحسابات',
    accountsHint: 'المتبقي في كل حساب هذا الشهر.',
    moveBetween: 'تحويل الأموال بين الحسابات',
    fromName: (amount: string, name: string) => `${withCurrency(amount)} من ${name}`,
    comingIn: 'قادمة',
    more: (n: number) => `${n} أخرى`,
  },
});

export default function Home() {
  const theme = useTheme();
  const { names: accountNames, colors: accountColors } = useAccounts();
  const { balances, cycleStart, weekly, sweep, reload } = useBalances();
  const db = useSQLiteContext();
  const [expected, setExpected] = useState<Expected[]>([]);
  const [toReview, setToReview] = useState(0);
  const [debts, setDebts] = useState({ owe: 0, owed: 0 });
  useLoad(
    useCallback(() => {
      getExpected(db).then(setExpected);
      countReviewItems(db).then(setToReview);
      getDebts(db).then((d) => setDebts(debtTotals(d)));
    }, [db]),
  );
  const next = expected[0];
  const sweepRows = sweep ? (Object.entries(sweep) as [SweepKey, number][]).filter(([, v]) => v > 0) : [];
  const sweepTotal = sweepRows.reduce((sum, [, v]) => sum + v, 0);
  const [sweeping, setSweeping] = useState(false);

  async function moveLeftovers() {
    if (!sweep || sweeping) return;
    setSweeping(true);
    try {
      await sweepToSavings(db, sweep);
      await reload();
    } finally {
      setSweeping(false);
    }
  }

  if (!balances) return null;

  // Debts live on Home, always one tap away (before the first salary too).
  const debtsCard = (
    <Pressable
      onPress={() => router.push('/debts')}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.comingCard,
        { borderColor: theme.line, backgroundColor: theme.card, opacity: pressed ? 0.7 : 1, marginTop: 0 },
      ]}
    >
      <View style={[styles.comingIcon, { backgroundColor: theme.raised }]}>
        <HandCoins
          color={debts.owe > 0 ? theme.warning : debts.owed > 0 ? theme.success : theme.muted}
          size={18}
        />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[styles.alertTitle, { color: theme.text }]}>
          {debts.owe > 0
            ? s.youOwe(formatEgp(debts.owe))
            : debts.owed > 0
              ? s.owedToYou(formatEgp(debts.owed))
              : s.debts}
        </Text>
        <Text style={[styles.small, { color: theme.muted }]}>
          {debts.owe > 0 && debts.owed > 0
            ? s.owedToYou(formatEgp(debts.owed))
            : debts.owe > 0 || debts.owed > 0
              ? s.debts
              : s.nothingOwed}
        </Text>
      </View>
      <ChevronRight color={theme.muted} size={18} style={flipX} />
    </Pressable>
  );

  const used = balances.filter((b) => b.allocated > 0 || b.left !== 0);
  // Nothing recorded yet: list every account at 0 rather than an empty card.
  const shown = used.length > 0 ? used : balances;
  const alerts = lowAccounts(balances);

  return (
    <ScrollView contentContainerStyle={styles.scroll}>
      <ScreenTitle
        title={common.appName}
        subtitle={new Date().toLocaleDateString(isArabic ? 'ar-EG-u-nu-latn' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}
      />
      <View style={styles.page}>
        {cycleStart === null && (
          <Appear
            index={0}
            style={[styles.card, styles.sweepCard, { backgroundColor: theme.card, borderColor: theme.line }]}
          >
            <View style={styles.alertRow}>
              <View style={[styles.comingIcon, { backgroundColor: theme.raised }]}>
                <BriefcaseBusiness color={theme.success} size={18} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[styles.alertTitle, { color: theme.text }]}>{s.noIncome}</Text>
                <Text style={[styles.small, { color: theme.muted }]}>
                  {s.noIncomeBody}
                </Text>
              </View>
            </View>
            <Pressable
              onPress={() => router.push('/income?type=salary')}
              accessibilityRole="button"
              style={({ pressed }) => [styles.sweepButton, { backgroundColor: theme.success, opacity: pressed ? 0.8 : 1 }]}
            >
              <Text style={[styles.sweepButtonText, { color: theme.background }]}>{s.addIncome}</Text>
            </Pressable>
          </Appear>
        )}

        <Donut
          title={cycleStart === null ? s.leftNow : s.leftMonth}
          parts={shown.map((b) => ({
            key: b.key,
            value: b.left,
            label: accountNames[b.key],
            color: accountColors[b.key],
          }))}
        />

        {weekly && (
          <Appear
            index={0}
            style={[styles.card, styles.weekCard, { backgroundColor: theme.card, borderColor: theme.line }]}
          >
            <View style={[styles.weekAccent, { backgroundColor: accountColors.personal }]} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[styles.label, { color: theme.muted }]}>
                {weekly.allowance >= 0 ? s.canSpendWeek : s.overWeek}
              </Text>
              <Text
                style={[
                  styles.weekAmount,
                  {
                    color:
                      weekly.allowance < 0
                        ? theme.danger
                        : weekly.allowance < weekly.perWeek * 0.2
                          ? theme.warning
                          : theme.text,
                  },
                ]}
              >
                {formatEgp(Math.abs(weekly.allowance))}
                <Text style={[styles.currency, { color: theme.muted }]}> {common.currency}</Text>
              </Text>
              <Text style={[styles.small, { color: theme.muted }]}>
                {s.weekLine(weekly.week + 1, weekly.weeks, weekly.daysLeft)}
              </Text>
            </View>
          </Appear>
        )}

        {sweepTotal > 0 && (
          <Appear
            index={1}
            style={[styles.card, styles.sweepCard, { backgroundColor: theme.card, borderColor: theme.line }]}
          >
            <View style={styles.alertRow}>
              <View style={[styles.comingIcon, { backgroundColor: theme.raised }]}>
                <PiggyBank color={accountColors.savings} size={18} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[styles.alertTitle, { color: theme.text }]}>{s.sweepTitle}</Text>
                <Text style={[styles.small, { color: theme.muted }]}>{s.sweepBody(accountNames.savings)}</Text>
              </View>
            </View>
            <View style={styles.sweepList}>
              {sweepRows.map(([key, value]) => (
                <View key={key} style={styles.sweepRow}>
                  <View style={[styles.sweepDot, { backgroundColor: accountColors[key] }]} />
                  <Text style={[styles.sweepName, { color: theme.text }]}>{accountNames[key]}</Text>
                  <Text style={[styles.sweepValue, { color: theme.text }]}>{withCurrency(formatEgp(value))}</Text>
                </View>
              ))}
            </View>
            <Pressable
              onPress={moveLeftovers}
              disabled={sweeping}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.sweepButton,
                { backgroundColor: theme.success, opacity: pressed || sweeping ? 0.8 : 1 },
              ]}
            >
              <Text style={[styles.sweepButtonText, { color: theme.background }]}>
                {s.sweepButton(formatEgp(sweepTotal), accountNames.savings)}
              </Text>
            </Pressable>
          </Appear>
        )}

        {toReview > 0 && (
          <Pressable
            onPress={() => router.push('/review')}
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.comingCard,
              { borderColor: theme.line, backgroundColor: theme.card, opacity: pressed ? 0.7 : 1, marginTop: 0 },
            ]}
          >
            <View style={[styles.comingIcon, { backgroundColor: theme.raised }]}>
              <MessageSquareText color={theme.info} size={18} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[styles.alertTitle, { color: theme.text }]}>
                {s.toReview(toReview)}
              </Text>
              <Text style={[styles.small, { color: theme.muted }]}>{s.nothingCounts}</Text>
            </View>
            <ChevronRight color={theme.muted} size={18} style={flipX} />
          </Pressable>
        )}

        {debtsCard}

        {alerts.length > 0 && (
          <Appear
            index={1}
            style={[styles.card, styles.alertCard, { backgroundColor: theme.card, borderColor: theme.line }]}
          >
            {alerts.map((a) => {
              const color = a.level === 'danger' ? theme.danger : theme.warning;
              return (
                <View key={a.key} style={styles.alertRow}>
                  <TriangleAlert color={color} size={18} />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.alertTitle, { color }]}>
                      {a.level === 'danger'
                        ? s.overBy(accountNames[a.key], formatEgp(-a.left))
                        : s.runningLow(accountNames[a.key])}
                    </Text>
                    <Text style={[styles.small, { color: theme.muted }]}>
                      {s.leftOf(formatEgp(Math.max(0, a.left)), formatEgp(a.allocated))}
                    </Text>
                  </View>
                  <Pressable
                    onPress={() => router.push('/transfer')}
                    accessibilityRole="button"
                    accessibilityLabel={s.moveTo(accountNames[a.key])}
                    style={({ pressed }) => [
                      styles.alertAction,
                      { borderColor: theme.line, opacity: pressed ? 0.6 : 1 },
                    ]}
                  >
                    <Text style={[styles.alertActionText, { color: theme.text }]}>{s.topUp}</Text>
                  </Pressable>
                </View>
              );
            })}
          </Appear>
        )}

        <Section title={s.accounts} hint={s.accountsHint}>
          <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.line }]}>
            {balances.map((b, i) => (
              <Appear
                index={i + 1}
                key={b.key}

                style={[styles.account, i > 0 && { borderTopWidth: 1, borderTopColor: theme.line }]}
              >
                <View style={styles.row}>
                  <View style={[styles.dot, { backgroundColor: accountColors[b.key] }]} />
                  <Text style={[styles.name, { color: theme.text }]}>{accountNames[b.key]}</Text>
                  <Text style={[styles.amount, { color: theme.text }]}>{formatEgp(b.left)}</Text>
                  <Text style={[styles.small, { color: theme.muted }]}> / {formatEgp(b.allocated)}</Text>
                </View>
                <ProgressBar
                  progress={b.allocated ? b.left / b.allocated : 0}
                  color={accountColors[b.key]}
                  track={theme.line}
                />
              </Appear>
            ))}
          </View>
        </Section>
        <Pressable
          onPress={() => router.push('/transfer')}
          accessibilityRole="button"
          style={({ pressed }) => [
            styles.moveButton,
            { borderColor: theme.line, backgroundColor: theme.card, opacity: pressed ? 0.7 : 1 },
          ]}
        >
          <ArrowLeftRight color={theme.text} size={18} />
          <Text style={[styles.moveText, { color: theme.text }]}>{s.moveBetween}</Text>
        </Pressable>
        {next && (
          <Pressable
            onPress={() => router.push('/expected')}
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.comingCard,
              { borderColor: theme.line, backgroundColor: theme.card, opacity: pressed ? 0.7 : 1 },
            ]}
          >
            <View style={[styles.comingIcon, { backgroundColor: theme.raised }]}>
              <ArrowDownLeft color={theme.success} size={18} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[styles.alertTitle, { color: theme.text }]} numberOfLines={1}>
                {s.fromName(formatEgp(next.amount), next.name)}
              </Text>
              <Text
                style={[styles.small, { color: dueLabel(next.dueOn, todayIso()).late ? theme.warning : theme.muted }]}
              >
                {s.comingIn} · {dueLabel(next.dueOn, todayIso()).text}
                {expected.length > 1 ? ` · ${s.more(expected.length - 1)}` : ''}
              </Text>
            </View>
            <ChevronRight color={theme.muted} size={18} style={flipX} />
          </Pressable>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  alertCard: { gap: 12 },
  sweepCard: { gap: 14 },
  sweepList: { gap: 8 },
  sweepRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  sweepDot: { width: 8, height: 8, borderRadius: 4 },
  sweepName: { flex: 1, fontFamily: fonts.medium, fontSize: 14 },
  sweepValue: { fontFamily: fonts.bold, fontSize: 14 },
  sweepButton: { borderRadius: 14, paddingVertical: 13, alignItems: 'center' },
  sweepButtonText: { fontFamily: fonts.bold, fontSize: 15 },
  comingCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderRadius: 18,
    padding: 14,
    marginTop: 10,
  },
  comingIcon: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  alertRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  alertTitle: { fontFamily: fonts.medium, fontSize: 14 },
  alertAction: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 6 },
  alertActionText: { fontFamily: fonts.medium, fontSize: 13 },
  moveButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: 16,
    paddingVertical: 15,
  },
  moveText: { fontFamily: fonts.medium, fontSize: 15 },
  scroll: { paddingBottom: SPACE.bottom },
  page: { paddingHorizontal: PAGE_PADDING, gap: SPACE.block, paddingTop: 8 },
  label: { fontFamily: fonts.medium, fontSize: 13 },
  currency: { fontFamily: fonts.medium, fontSize: 15 },
  small: { fontFamily: fonts.regular, fontSize: 12 },
  card: { borderRadius: CARD_RADIUS, borderWidth: 1, padding: SPACE.inner },
  weekCard: { flexDirection: 'row', gap: 14, alignItems: 'stretch' },
  weekAccent: { width: 4, borderRadius: 2 },
  weekAmount: { fontFamily: fonts.bold, fontSize: 30 },
  account: { paddingVertical: 12, gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  name: { flex: 1, fontFamily: fonts.medium, fontSize: 15 },
  amount: { fontFamily: fonts.bold, fontSize: 16 },
});
