import { router, useFocusEffect } from 'expo-router';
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
  ChevronRight,
  MessageSquareText,
  PiggyBank,
  Scale,
  Settings,
  TriangleAlert,
} from 'lucide-react-native';
import { lowAccounts } from '../../core/alerts';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Donut } from '../../components/Donut';
import { PAGE_PADDING, ScreenTitle, Section } from '../../components/ui';
import { ProgressBar } from '../../components/ProgressBar';
import { formatEgp } from '../../core/money';
import { useBalances } from '../../db/useBalances';
import { fonts, useTheme } from '../../theme';
import { useAccounts } from '../../db/accounts';
import { Appear } from '../../components/motion';

export default function Home() {
  const theme = useTheme();
  // Settings lives here, at the top of Home, so the tab bar can keep the "+" in its middle.
  const settingsButton = (
    <Pressable
      onPress={() => router.push('/settings')}
      accessibilityRole="button"
      accessibilityLabel="Settings"
      hitSlop={8}
      style={({ pressed }) => [
        styles.settingsButton,
        { backgroundColor: theme.card, borderColor: theme.line, opacity: pressed ? 0.7 : 1 },
      ]}
    >
      <Settings color={theme.text} size={18} strokeWidth={2} />
    </Pressable>
  );
  const { names: accountNames, colors: accountColors } = useAccounts();
  const insets = useSafeAreaInsets();
  const { balances, cycleStart, weekly, sweep, reload } = useBalances();
  const db = useSQLiteContext();
  const [expected, setExpected] = useState<Expected[]>([]);
  const [toReview, setToReview] = useState(0);
  const [debts, setDebts] = useState({ owe: 0, owed: 0 });
  useFocusEffect(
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

  function gotSalary() {
    router.push('/income?type=salary');
  }

  if (cycleStart === null) {
    return (
      <View style={[styles.empty, { paddingTop: insets.top }]}>
        <View style={[styles.emptyTop, { top: insets.top + 16 }]}>{settingsButton}</View>
        <Text style={[styles.emptyTitle, { color: theme.text }]}>Your month starts with your salary</Text>
        <Text style={[styles.emptyBody, { color: theme.muted }]}>
          When it lands, My Pocket splits it across your accounts.
        </Text>
        <Pressable
          onPress={gotSalary}
          style={({ pressed }) => [styles.button, { backgroundColor: theme.text, opacity: pressed ? 0.85 : 1 }]}
        >
          <Text style={[styles.buttonText, { color: theme.background }]}>I got my salary</Text>
        </Pressable>
      </View>
    );
  }

  const shown = balances.filter((b) => b.allocated > 0 || b.left !== 0);
  const alerts = lowAccounts(balances);

  return (
    <ScrollView contentContainerStyle={styles.scroll}>
      <ScreenTitle
        action={settingsButton}
        title="My Pocket"
        subtitle={new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}
      />
      <View style={styles.page}>
        <Donut
          title="Left this month"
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
                {weekly.allowance >= 0 ? 'You can spend this week' : 'Over this week by'}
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
                <Text style={[styles.currency, { color: theme.muted }]}> EGP</Text>
              </Text>
              <Text style={[styles.small, { color: theme.muted }]}>
                Week {weekly.week + 1} of {weekly.weeks} · {weekly.daysLeft} {weekly.daysLeft === 1 ? 'day' : 'days'}{' '}
                left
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
                <Text style={[styles.alertTitle, { color: theme.text }]}>Month’s end: move leftovers</Text>
                <Text style={[styles.small, { color: theme.muted }]}>What’s left goes to {accountNames.savings}.</Text>
              </View>
            </View>
            <View style={styles.sweepList}>
              {sweepRows.map(([key, value]) => (
                <View key={key} style={styles.sweepRow}>
                  <View style={[styles.sweepDot, { backgroundColor: accountColors[key] }]} />
                  <Text style={[styles.sweepName, { color: theme.text }]}>{accountNames[key]}</Text>
                  <Text style={[styles.sweepValue, { color: theme.text }]}>{formatEgp(value)} EGP</Text>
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
                Move {formatEgp(sweepTotal)} EGP to {accountNames.savings}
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
                {toReview} {toReview === 1 ? 'bank message' : 'bank messages'} to review
              </Text>
              <Text style={[styles.small, { color: theme.muted }]}>Nothing counts until you add it</Text>
            </View>
            <ChevronRight color={theme.muted} size={18} />
          </Pressable>
        )}

        {(debts.owe > 0 || debts.owed > 0) && (
          <Pressable
            onPress={() => router.push('/debts')}
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.comingCard,
              { borderColor: theme.line, backgroundColor: theme.card, opacity: pressed ? 0.7 : 1, marginTop: 0 },
            ]}
          >
            <View style={[styles.comingIcon, { backgroundColor: theme.raised }]}>
              <Scale color={debts.owe > 0 ? theme.warning : theme.success} size={18} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[styles.alertTitle, { color: theme.text }]}>
                {debts.owe > 0 ? `You owe ${formatEgp(debts.owe)} EGP` : `Owed to you ${formatEgp(debts.owed)} EGP`}
              </Text>
              <Text style={[styles.small, { color: theme.muted }]}>
                {debts.owe > 0 && debts.owed > 0 ? `Owed to you ${formatEgp(debts.owed)} EGP` : 'Debts'}
              </Text>
            </View>
            <ChevronRight color={theme.muted} size={18} />
          </Pressable>
        )}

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
                        ? `${accountNames[a.key]} is over by ${formatEgp(-a.left)} EGP`
                        : `${accountNames[a.key]} is running low`}
                    </Text>
                    <Text style={[styles.small, { color: theme.muted }]}>
                      {formatEgp(Math.max(0, a.left))} EGP left of {formatEgp(a.allocated)}
                    </Text>
                  </View>
                  <Pressable
                    onPress={() => router.push('/transfer')}
                    accessibilityRole="button"
                    accessibilityLabel={`Move money to ${accountNames[a.key]}`}
                    style={({ pressed }) => [
                      styles.alertAction,
                      { borderColor: theme.line, opacity: pressed ? 0.6 : 1 },
                    ]}
                  >
                    <Text style={[styles.alertActionText, { color: theme.text }]}>Top up</Text>
                  </Pressable>
                </View>
              );
            })}
          </Appear>
        )}

        <Section title="Accounts" hint="What's left in each, this month.">
          <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.line }]}>
            {shown.map((b, i) => (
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
          <Text style={[styles.moveText, { color: theme.text }]}>Move money between accounts</Text>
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
                {formatEgp(next.amount)} EGP from {next.name}
              </Text>
              <Text
                style={[styles.small, { color: dueLabel(next.dueOn, todayIso()).late ? theme.warning : theme.muted }]}
              >
                Coming in · {dueLabel(next.dueOn, todayIso()).text}
                {expected.length > 1 ? ` · ${expected.length - 1} more` : ''}
              </Text>
            </View>
            <ChevronRight color={theme.muted} size={18} />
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
  scroll: { paddingBottom: 32 },
  page: { paddingHorizontal: PAGE_PADDING, gap: 16, paddingTop: 8 },
  label: { fontFamily: fonts.medium, fontSize: 13 },
  currency: { fontFamily: fonts.medium, fontSize: 15 },
  small: { fontFamily: fonts.regular, fontSize: 12 },
  card: { borderRadius: 20, borderWidth: 1, padding: 16 },
  weekCard: { flexDirection: 'row', gap: 14, alignItems: 'stretch' },
  weekAccent: { width: 4, borderRadius: 2 },
  weekAmount: { fontFamily: fonts.bold, fontSize: 30 },
  account: { paddingVertical: 12, gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  name: { flex: 1, fontFamily: fonts.medium, fontSize: 15 },
  amount: { fontFamily: fonts.bold, fontSize: 16 },
  empty: { flex: 1, justifyContent: 'center', paddingHorizontal: 28, gap: 12 },
  emptyTop: { position: 'absolute', right: PAGE_PADDING },
  settingsButton: {
    width: 34,
    height: 34,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTitle: { fontFamily: fonts.bold, fontSize: 30, lineHeight: 38 },
  emptyBody: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 24, marginBottom: 16 },
  button: { borderRadius: 16, paddingVertical: 16, alignItems: 'center' },
  buttonText: { fontFamily: fonts.medium, fontSize: 16 },
});
