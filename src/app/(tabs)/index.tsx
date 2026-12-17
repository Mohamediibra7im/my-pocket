import * as Haptics from 'expo-haptics';
import { useSQLiteContext } from 'expo-sqlite';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Donut } from '../../components/Donut';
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
  const { balances, cycleStart, weekly, reload } = useBalances();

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

  return (
    <ScrollView contentContainerStyle={[styles.page, { paddingTop: insets.top + 16 }]}>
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
        <Animated.View
          entering={FadeInDown.springify()}
          style={[styles.card, styles.weekCard, { backgroundColor: theme.card, borderColor: theme.line }]}
        >
          <View style={[styles.weekAccent, { backgroundColor: accountColors.personal }]} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={[styles.label, { color: theme.muted }]}>
              {weekly.allowance >= 0 ? 'You can spend this week' : 'Over this week by'}
            </Text>
            <Text style={[styles.weekAmount, { color: weekly.allowance >= 0 ? theme.text : theme.danger }]}>
              {formatEgp(Math.abs(weekly.allowance))}
              <Text style={[styles.currency, { color: theme.muted }]}> EGP</Text>
            </Text>
            <Text style={[styles.small, { color: theme.muted }]}>
              Week {weekly.week + 1} of {weekly.weeks} · {weekly.daysLeft} {weekly.daysLeft === 1 ? 'day' : 'days'} left
            </Text>
          </View>
        </Animated.View>
      )}

      <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.line }]}>
        {shown.map((b, i) => (
          <View key={b.key} style={[styles.account, i > 0 && { borderTopWidth: 1, borderTopColor: theme.line }]}>
            <View style={styles.row}>
              <View style={[styles.dot, { backgroundColor: accountColors[b.key] }]} />
              <Text style={[styles.name, { color: theme.text }]}>{accountNames[b.key]}</Text>
              <Text style={[styles.amount, { color: theme.text }]}>{formatEgp(b.left)}</Text>
              <Text style={[styles.small, { color: theme.muted }]}> / {formatEgp(b.allocated)}</Text>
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
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { paddingHorizontal: 20, paddingBottom: 32, gap: 16 },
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
  track: { height: 5, borderRadius: 3, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 3 },
  empty: { flex: 1, justifyContent: 'center', paddingHorizontal: 28, gap: 12 },
  emptyTitle: { fontFamily: fonts.bold, fontSize: 30, lineHeight: 38 },
  emptyBody: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 24, marginBottom: 16 },
  button: { borderRadius: 16, paddingVertical: 16, alignItems: 'center' },
  buttonText: { fontFamily: fonts.medium, fontSize: 16 },
});
