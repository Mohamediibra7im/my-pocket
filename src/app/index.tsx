import { ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { accountColors, fonts, useTheme } from '../theme';

// Placeholder data until the database lands: the fixed split of a 13,000 salary.
const accounts = [
  { key: 'family', name: 'Family', left: 6000, of: 6000 },
  { key: 'daily', name: 'Daily', left: 1350, of: 2000 },
  { key: 'personal', name: 'Personal', left: 900, of: 2000 },
  { key: 'savings', name: 'Savings', left: 2000, of: 2000 },
  { key: 'buffer', name: 'Buffer', left: 1000, of: 1000 },
] as const;

const egp = (n: number) => n.toLocaleString('en-US');

export default function Home() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const total = accounts.reduce((sum, a) => sum + a.left, 0);

  return (
    <ScrollView contentContainerStyle={[styles.page, { paddingTop: insets.top + 24 }]}>
      <Text style={[styles.label, { color: theme.muted }]}>Left this month</Text>
      <Text style={[styles.total, { color: theme.text }]}>
        {egp(total)} <Text style={[styles.currency, { color: theme.muted }]}>EGP</Text>
      </Text>

      {accounts.map((a, i) => (
        <Animated.View
          key={a.key}
          entering={FadeInDown.delay(i * 60).springify()}
          style={[styles.card, { backgroundColor: theme.card, borderColor: theme.line }]}
        >
          <View style={styles.row}>
            <View style={[styles.dot, { backgroundColor: accountColors[a.key] }]} />
            <Text style={[styles.name, { color: theme.text }]}>{a.name}</Text>
            <Text style={[styles.amount, { color: theme.text }]}>{egp(a.left)}</Text>
          </View>
          <View style={[styles.track, { backgroundColor: theme.line }]}>
            <View style={[styles.fill, { width: `${(a.left / a.of) * 100}%`, backgroundColor: accountColors[a.key] }]} />
          </View>
          <Text style={[styles.of, { color: theme.muted }]}>of {egp(a.of)}</Text>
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
});
