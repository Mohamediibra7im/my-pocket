import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { ChevronRight, Plus } from 'lucide-react-native';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { baseSalary } from '../../core/budget';
import { formatEgp } from '../../core/money';
import { getPlan, recordSalary } from '../../db/repo';
import { accountNames } from '../../db/schema';
import { useBalances } from '../../db/useBalances';
import { accountColors, fonts, useTheme } from '../../theme';

export default function Home() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const db = useSQLiteContext();
  const { balances, cycleStart, recent, pot, weekly, reload } = useBalances();

  if (!balances) return null;

  async function gotSalary() {
    if (Platform.OS !== 'web') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    // ponytail: records the base salary until salary SMS detection lands.
    await recordSalary(db, baseSalary(await getPlan(db)));
    await reload();
  }

  if (cycleStart === null) {
    return (
      <View style={[styles.empty, { paddingTop: insets.top }]}>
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
  const total = shown.reduce((sum, b) => sum + b.left, 0);

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={[styles.page, { paddingTop: insets.top + 24 }]}>
        <Text style={[styles.label, { color: theme.muted }]}>Left this month</Text>
        <Text style={[styles.total, { color: theme.text }]}>
          {formatEgp(total)} <Text style={[styles.currency, { color: theme.muted }]}>EGP</Text>
        </Text>

        {weekly && (
          <Animated.View
            entering={FadeInDown.springify()}
            style={[styles.weekCard, { backgroundColor: accountColors.personal }]}
            accessibilityLabel={`This week you can spend ${formatEgp(Math.max(0, weekly.allowance))} pounds`}
          >
            <Text style={styles.weekLabel}>
              {weekly.allowance >= 0 ? 'You can spend this week' : 'Over this week by'}
            </Text>
            <Text style={styles.weekAmount}>
              {formatEgp(Math.abs(weekly.allowance))} <Text style={styles.weekCurrency}>EGP</Text>
            </Text>
            <Text style={styles.weekMeta}>
              Week {weekly.week + 1} of {weekly.weeks} · {weekly.daysLeft} {weekly.daysLeft === 1 ? 'day' : 'days'} left
              {weekly.allowance >= 0 ? ' · unspent money rolls over' : ' · next week gets less'}
            </Text>
          </Animated.View>
        )}

        {shown.map((b, i) => (
          <Animated.View
            key={b.key}
            entering={FadeInDown.delay(i * 60).springify()}
            style={[styles.card, { backgroundColor: theme.card, borderColor: theme.line }]}
          >
            <View style={styles.row}>
              <View style={[styles.dot, { backgroundColor: accountColors[b.key] }]} />
              <Text style={[styles.name, { color: theme.text }]}>{accountNames[b.key]}</Text>
              <Text style={[styles.amount, { color: theme.text }]}>{formatEgp(b.left)}</Text>
            </View>
            <View style={[styles.track, { backgroundColor: theme.line }]}>
              <View
                style={[
                  styles.fill,
                  {
                    width: `${b.allocated ? Math.max(0, Math.min(1, b.left / b.allocated)) * 100 : 0}%`,
                    backgroundColor: accountColors[b.key],
                  },
                ]}
              />
            </View>
            <Text style={[styles.of, { color: theme.muted }]}>of {formatEgp(b.allocated)}</Text>
          </Animated.View>
        ))}

        {pot && (
          <Pressable
            onPress={() => router.push('/subscriptions')}
            accessibilityLabel="Subscriptions"
            style={({ pressed }) => [
              styles.card,
              styles.row,
              { backgroundColor: theme.card, borderColor: theme.line, opacity: pressed ? 0.85 : 1 },
            ]}
          >
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={[styles.name, { color: theme.text }]}>Subscriptions</Text>
              <Text style={[styles.of, { color: theme.muted }]}>
                {pot.target === 0
                  ? 'Track renewals and save for them'
                  : `Pot ${formatEgp(pot.saved)} of ${formatEgp(pot.target)} EGP`}
              </Text>
            </View>
            <ChevronRight color={theme.muted} size={20} />
          </Pressable>
        )}

        {recent && recent.length > 0 && (
          <View style={styles.recent}>
            <Text style={[styles.label, { color: theme.muted }]}>Recent</Text>
            {recent.map((t) => {
              const isOut = t.direction === 'out';
              const title =
                t.merchant ??
                (t.kind === 'salary'
                  ? 'Salary'
                  : t.kind === 'extra'
                    ? 'Extra money'
                    : t.account_key
                      ? accountNames[t.account_key]
                      : 'Spending');
              return (
                <View key={t.id} style={[styles.txn, { borderColor: theme.line }]}>
                  <View
                    style={[
                      styles.dot,
                      { backgroundColor: t.account_key ? accountColors[t.account_key] : theme.muted },
                    ]}
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.txnTitle, { color: theme.text }]} numberOfLines={1}>
                      {title}
                    </Text>
                    <Text style={[styles.of, { color: theme.muted }]}>
                      {t.account_key ? `${accountNames[t.account_key]} · ` : ''}
                      {new Date(t.created_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
                    </Text>
                  </View>
                  <Text style={[styles.txnAmount, { color: theme.text }]}>
                    {t.amount === null ? '—' : `${isOut ? '−' : '+'}${formatEgp(t.amount)}`}
                  </Text>
                </View>
              );
            })}
          </View>
        )}
      </ScrollView>
      <Pressable
        onPress={() => router.push('/add')}
        accessibilityLabel="Add spending"
        style={({ pressed }) => [
          styles.fab,
          { backgroundColor: theme.text, bottom: 20, transform: [{ scale: pressed ? 0.94 : 1 }] },
        ]}
      >
        <Plus color={theme.background} size={28} strokeWidth={2} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { paddingHorizontal: 20, paddingBottom: 120, gap: 12 },
  label: { fontFamily: fonts.medium, fontSize: 14 },
  total: { fontFamily: fonts.bold, fontSize: 44, marginBottom: 12 },
  currency: { fontFamily: fonts.medium, fontSize: 18 },
  card: { borderRadius: 20, borderWidth: 1, padding: 16, gap: 10 },
  weekCard: { borderRadius: 24, padding: 20, gap: 4, marginBottom: 8 },
  weekLabel: { fontFamily: fonts.medium, fontSize: 14, color: 'rgba(255,255,255,0.85)' },
  weekAmount: { fontFamily: fonts.bold, fontSize: 36, color: '#FFFFFF' },
  weekCurrency: { fontFamily: fonts.medium, fontSize: 16, color: 'rgba(255,255,255,0.85)' },
  weekMeta: { fontFamily: fonts.regular, fontSize: 12, color: 'rgba(255,255,255,0.85)' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  name: { flex: 1, fontFamily: fonts.medium, fontSize: 16 },
  amount: { fontFamily: fonts.bold, fontSize: 18 },
  track: { height: 6, borderRadius: 3, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 3 },
  of: { fontFamily: fonts.regular, fontSize: 12 },
  empty: { flex: 1, justifyContent: 'center', paddingHorizontal: 28, gap: 12 },
  emptyTitle: { fontFamily: fonts.bold, fontSize: 30, lineHeight: 38 },
  emptyBody: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 24, marginBottom: 16 },
  button: { borderRadius: 16, paddingVertical: 16, alignItems: 'center' },
  buttonText: { fontFamily: fonts.medium, fontSize: 16 },
  recent: { marginTop: 16, gap: 4 },
  txn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  txnTitle: { fontFamily: fonts.medium, fontSize: 15 },
  txnAmount: { fontFamily: fonts.bold, fontSize: 15 },
  fab: {
    position: 'absolute',
    right: 24,
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 6,
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
  },
});
