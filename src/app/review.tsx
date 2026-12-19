import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { MessageSquareText } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { EmptyState } from '../components/EmptyState';
import { Appear } from '../components/motion';
import { ServiceIcon } from '../components/ServiceIcon';
import { PAGE_PADDING, SubHeader, SPACE, CARD_RADIUS } from '../components/ui';
import type { AccountKey } from '../core/budget';
import { formatEgp, toInputAmount } from '../core/money';
import { matchService } from '../core/services';
import { useAccounts } from '../db/accounts';
import { confirmSpendReview, getReviewItems, ignoreReview, type ReviewItem } from '../db/repo';
import { fonts, useTheme } from '../theme';

const when = (ms: number) =>
  new Date(ms).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

/** Bank messages turned into spending or money in: confirm each one, or ignore it. Nothing counts until then. */
export default function ReviewScreen() {
  const theme = useTheme();
  const db = useSQLiteContext();
  const { names, colors, spendKeys } = useAccounts();
  const [items, setItems] = useState<ReviewItem[] | null>(null);
  // The account you picked for each spending, before adding it.
  const [picked, setPicked] = useState<Record<number, AccountKey>>({});

  const load = useCallback(() => getReviewItems(db).then(setItems), [db]);
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  if (!items) return null;

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <SubHeader title="From your messages" subtitle={items.length ? `${items.length} to review` : 'All caught up'} />
      <View style={styles.body}>
        {items.length === 0 && (
          <EmptyState
            Icon={MessageSquareText}
            color={theme.success}
            title="Nothing to review"
            body="When a bank or wallet message mentions one of your cards, it shows up here for you to add."
          />
        )}
        {items.map((item, i) => {
          const suggested = item.account_key && spendKeys.includes(item.account_key) ? item.account_key : null;
          const account = picked[item.id] ?? suggested ?? 'daily';
          const title = item.merchant ?? (item.kind === 'extra' ? 'Money in' : 'Card payment');
          return (
            <Appear
              key={item.id}
              index={i}
              style={[styles.card, { backgroundColor: theme.card, borderColor: theme.line }]}
            >
              <View style={styles.head}>
                <ServiceIcon iconKey={matchService(title)} name={title} size={40} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={[styles.title, { color: theme.text }]} numberOfLines={1}>
                    {title}
                  </Text>
                  <Text style={[styles.meta, { color: theme.muted }]}>{when(item.created_at)}</Text>
                </View>
                <Text style={[styles.amount, { color: item.kind === 'extra' ? theme.success : theme.text }]}>
                  {item.amount === null ? '—' : `${item.kind === 'extra' ? '+' : '−'}${formatEgp(item.amount)}`}
                </Text>
              </View>
              {item.raw_text && (
                <Text style={[styles.raw, { color: theme.muted, backgroundColor: theme.background }]} numberOfLines={3}>
                  {item.raw_text}
                </Text>
              )}

              {item.kind === 'spend' && (
                <View style={styles.chips}>
                  {spendKeys.map((key) => {
                    const selected = key === account;
                    return (
                      <Pressable
                        key={key}
                        onPress={() => setPicked({ ...picked, [item.id]: key })}
                        accessibilityRole="radio"
                        accessibilityState={{ selected }}
                        style={[
                          styles.chip,
                          {
                            borderColor: selected ? colors[key] : theme.line,
                            backgroundColor: selected ? colors[key] : 'transparent',
                          },
                        ]}
                      >
                        <Text style={[styles.chipText, { color: selected ? theme.background : theme.text }]}>
                          {names[key]}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              )}

              <View style={styles.actions}>
                <Pressable
                  onPress={async () => {
                    await ignoreReview(db, item.id);
                    await load();
                  }}
                  accessibilityRole="button"
                  style={({ pressed }) => [styles.button, { borderColor: theme.line, opacity: pressed ? 0.7 : 1 }]}
                >
                  <Text style={[styles.buttonText, { color: theme.muted }]}>Ignore</Text>
                </Pressable>
                <Pressable
                  disabled={item.amount === null}
                  onPress={async () => {
                    if (item.amount === null) return;
                    if (item.kind === 'extra') {
                      const params = new URLSearchParams({
                        type: 'extra',
                        amount: toInputAmount(item.amount),
                        review: String(item.id),
                      });
                      if (item.merchant) params.set('from', item.merchant);
                      router.push(`/income?${params}` as never);
                      return;
                    }
                    await confirmSpendReview(db, item.id, account, item.amount);
                    await load();
                  }}
                  accessibilityRole="button"
                  style={({ pressed }) => [
                    styles.button,
                    styles.primary,
                    {
                      backgroundColor: item.amount === null ? theme.raised : theme.text,
                      borderColor: item.amount === null ? theme.raised : theme.text,
                      opacity: pressed ? 0.85 : 1,
                    },
                  ]}
                >
                  <Text style={[styles.buttonText, { color: item.amount === null ? theme.muted : theme.background }]}>
                    {item.amount === null
                      ? 'No amount found'
                      : item.kind === 'extra'
                        ? 'Record as income'
                        : `Add to ${names[account]}`}
                  </Text>
                </Pressable>
              </View>
            </Appear>
          );
        })}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { paddingBottom: SPACE.bottom },
  body: { paddingHorizontal: PAGE_PADDING, gap: SPACE.form, paddingTop: SPACE.form },
  card: { borderWidth: 1, borderRadius: CARD_RADIUS, padding: SPACE.inner, gap: SPACE.form },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  title: { fontFamily: fonts.bold, fontSize: 15 },
  meta: { fontFamily: fonts.regular, fontSize: 12.5 },
  amount: { fontFamily: fonts.bold, fontSize: 17 },
  raw: { fontFamily: fonts.regular, fontSize: 12.5, lineHeight: 18, borderRadius: 10, padding: 10 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  // Soft corners, not pills.
  chip: { borderWidth: 1.5, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 7 },
  chipText: { fontFamily: fonts.medium, fontSize: 13 },
  actions: { flexDirection: 'row', gap: 8 },
  button: { borderWidth: 1.5, borderRadius: 12, paddingVertical: 12, alignItems: 'center', paddingHorizontal: 16 },
  primary: { flex: 1 },
  buttonText: { fontFamily: fonts.bold, fontSize: 14 },
});
