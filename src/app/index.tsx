import * as Haptics from 'expo-haptics';
import { useSQLiteContext } from 'expo-sqlite';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { baseSalary } from '../core/budget';
import { getPlan, recordSalary } from '../db/repo';
import { accountNames } from '../db/schema';
import { useBalances } from '../db/useBalances';
import { accountColors, fonts, useTheme } from '../theme';

const egp = (piasters: number) => Math.round(piasters / 100).toLocaleString('en-US');

export default function Home() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const db = useSQLiteContext();
  const { balances, cycleStart, reload } = useBalances();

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
    <ScrollView contentContainerStyle={[styles.page, { paddingTop: insets.top + 24 }]}>
      <Text style={[styles.label, { color: theme.muted }]}>Left this month</Text>
      <Text style={[styles.total, { color: theme.text }]}>
        {egp(total)} <Text style={[styles.currency, { color: theme.muted }]}>EGP</Text>
      </Text>

      {shown.map((b, i) => (
        <Animated.View
          key={b.key}
          entering={FadeInDown.delay(i * 60).springify()}
          style={[styles.card, { backgroundColor: theme.card, borderColor: theme.line }]}
        >
          <View style={styles.row}>
            <View style={[styles.dot, { backgroundColor: accountColors[b.key] }]} />
            <Text style={[styles.name, { color: theme.text }]}>{accountNames[b.key]}</Text>
            <Text style={[styles.amount, { color: theme.text }]}>{egp(b.left)}</Text>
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
          <Text style={[styles.of, { color: theme.muted }]}>of {egp(b.allocated)}</Text>
        </Animated.View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { paddingHorizontal: 20, paddingBottom: 40, gap: 12 },
  label: { fontFamily: fonts.medium, fontSize: 14 },
  total: { fontFamily: fonts.bold, fontSize: 44, marginBottom: 12 },
  currency: { fontFamily: fonts.medium, fontSize: 18 },
  card: { borderRadius: 20, borderWidth: 1, padding: 16, gap: 10 },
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
});
