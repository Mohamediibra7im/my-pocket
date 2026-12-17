import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { SectionList, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { formatEgp } from '../../core/money';
import { getRecent, type RecentTransaction } from '../../db/repo';
import { accountNames } from '../../db/schema';
import { accountColors, fonts, useTheme } from '../../theme';
import { ScreenTitle } from '../../components/ui';

function dayTitle(ms: number) {
  const day = new Date(ms).toDateString();
  const today = new Date();
  if (day === today.toDateString()) return 'Today';
  if (day === new Date(today.getTime() - 86_400_000).toDateString()) return 'Yesterday';
  return new Date(ms).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
}

function title(t: RecentTransaction) {
  if (t.merchant) return t.merchant;
  if (t.kind === 'salary') return 'Salary';
  if (t.kind === 'extra') return 'Extra money';
  return t.account_key ? accountNames[t.account_key] : 'Spending';
}

export default function Activity() {
  const theme = useTheme();
  const db = useSQLiteContext();
  const [items, setItems] = useState<RecentTransaction[] | null>(null);

  useFocusEffect(
    useCallback(() => {
      getRecent(db, 500).then(setItems);
    }, [db]),
  );

  if (!items) return null;

  const sections: { title: string; data: RecentTransaction[] }[] = [];
  for (const t of items) {
    const heading = dayTitle(t.created_at);
    if (sections.at(-1)?.title !== heading) sections.push({ title: heading, data: [] });
    sections.at(-1)!.data.push(t);
  }

  return (
    <SectionList
      sections={sections}
      keyExtractor={(t) => String(t.id)}
      contentContainerStyle={styles.page}
      stickySectionHeadersEnabled={false}
      ListHeaderComponent={<ScreenTitle flush title="Activity" subtitle="Every pound in and out" />}
      ListEmptyComponent={
        <Text style={[styles.empty, { color: theme.muted }]}>Your salary and spending will show up here.</Text>
      }
      renderSectionHeader={({ section }) => <Text style={[styles.day, { color: theme.muted }]}>{section.title}</Text>}
      renderItem={({ item: t, index }) => (
        <Animated.View
          entering={FadeInDown.delay(Math.min(index, 12) * 40).springify()}
          style={[styles.row, { borderBottomColor: theme.line }]}
        >
          <View style={[styles.dot, { backgroundColor: t.account_key ? accountColors[t.account_key] : theme.muted }]} />
          <View style={{ flex: 1 }}>
            <Text style={[styles.title, { color: theme.text }]} numberOfLines={1}>
              {title(t)}
            </Text>
            {t.account_key && <Text style={[styles.meta, { color: theme.muted }]}>{accountNames[t.account_key]}</Text>}
          </View>
          <Text style={[styles.amount, { color: t.direction === 'in' ? accountColors.savings : theme.text }]}>
            {t.amount === null ? '—' : `${t.direction === 'out' ? '−' : '+'}${formatEgp(t.amount)}`}
          </Text>
        </Animated.View>
      )}
    />
  );
}

const styles = StyleSheet.create({
  page: { paddingHorizontal: 20, paddingBottom: 32 },
  day: { fontFamily: fonts.medium, fontSize: 13, marginTop: 16, marginBottom: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, borderBottomWidth: 1 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  title: { fontFamily: fonts.medium, fontSize: 15 },
  meta: { fontFamily: fonts.regular, fontSize: 12 },
  amount: { fontFamily: fonts.bold, fontSize: 15 },
  empty: { fontFamily: fonts.regular, fontSize: 15, textAlign: 'center', marginTop: 60 },
});
