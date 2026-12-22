import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { ArrowDownLeft, ArrowLeftRight, CreditCard, MessageSquareText, Wallet, type LucideIcon } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { EmptyState } from '../components/EmptyState';
import { Appear } from '../components/motion';
import { ServiceIcon } from '../components/ServiceIcon';
import { PAGE_PADDING, SubHeader, SPACE, CARD_RADIUS } from '../components/ui';
import type { AccountKey } from '../core/budget';
import { formatEgp, toInputAmount } from '../core/money';
import { reviewLook, type ReviewKind } from '../core/reviewLook';
import { cardAccount } from '../core/smsImport';
import { useAccounts } from '../db/accounts';
import { useLoad } from '../db/changes';
import { confirmSpendReview, getReviewItems, getSources, ignoreReview, type ReviewItem, type Source } from '../db/repo';
import { fonts, useTheme } from '../theme';
import { defineStrings, isArabic } from '../i18n/lang';
import { plural } from '../i18n/common';

const s = defineStrings({
  en: {
    title: 'From your messages',
    allCaughtUp: 'All caught up',
    emptyTitle: 'Nothing to review',
    emptyBody: 'When a bank or wallet message mentions one of your cards, it shows up here for you to add.',
    ignore: 'Ignore',
    noAmount: 'No amount found',
    recordIncome: 'Record as income',
    addTo: (account: string) => `Add to ${account}`,
  },
  ar: {
    title: 'من رسائلك',
    allCaughtUp: 'لا شيء متبقٍ',
    emptyTitle: 'لا شيء للمراجعة',
    emptyBody: 'عندما تذكر رسالة من البنك أو المحفظة إحدى بطاقاتك، تظهر هنا لتضيفها.',
    ignore: 'تجاهل',
    noAmount: 'لم نجد المبلغ',
    recordIncome: 'سجّلها كدخل',
    addTo: (account: string) => `أضف إلى ${account}`,
  },
});
const toReview = (n: number) =>
  plural(
    n,
    { one: 'to review', many: 'to review' },
    { one: 'رسالة للمراجعة', two: 'رسالتان للمراجعة', few: 'رسائل للمراجعة', many: 'رسالة للمراجعة' },
  );

const when = (ms: number) =>
  new Date(ms).toLocaleString(isArabic ? 'ar-EG-u-nu-latn' : 'en-GB', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

/** Bank messages turned into spending or money in: confirm each one, or ignore it. Nothing counts until then. */
export default function ReviewScreen() {
  const theme = useTheme();
  const db = useSQLiteContext();
  const { names, colors, spendKeys, main } = useAccounts();
  const [items, setItems] = useState<ReviewItem[] | null>(null);
  // The account you picked for each spending, before adding it.
  const [picked, setPicked] = useState<Record<number, AccountKey>>({});

  // Each message's card or wallet: tells a wallet transfer from a card payment, and which accounts it's for.
  const [cards, setCards] = useState<Record<number, Source>>({});
  const load = useCallback(async () => {
    const [list, sources] = await Promise.all([getReviewItems(db), getSources(db)]);
    setCards(Object.fromEntries(sources.map((src) => [src.id, src])));
    setItems(list);
  }, [db]);
  useLoad(load);

  if (!items) return null;

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <SubHeader title={s.title} subtitle={items.length ? toReview(items.length) : s.allCaughtUp} />
      <View style={styles.body}>
        {items.length === 0 && (
          <EmptyState
            Icon={MessageSquareText}
            color={theme.success}
            title={s.emptyTitle}
            body={s.emptyBody}
          />
        )}
        {items.map((item, i) => {
          const suggested = item.account_key && spendKeys.includes(item.account_key) ? item.account_key : null;
          const source = item.source_id !== null ? cards[item.source_id] : undefined;
          const cardKeys = source?.accounts ?? [];
          // Worked out again here, so changing a card's accounts also changes what's already waiting.
          const account = picked[item.id] ?? cardAccount(cardKeys, suggested, main ?? 'daily').account;
          const look = reviewLook(item, source?.identifier ?? null, source?.name ?? null);
          const title = look.title;
          const KindIcon = kindIcons[look.kind];
          return (
            <Appear
              key={item.id}
              index={i}
              style={[styles.card, { backgroundColor: theme.card, borderColor: theme.line }]}
            >
              <View style={styles.head}>
                {look.iconKey ? (
                  <ServiceIcon iconKey={look.iconKey} name={title} size={40} />
                ) : (
                  <View style={[styles.kindIcon, { backgroundColor: theme.raised }]}>
                    <KindIcon color={look.kind === 'in' ? theme.success : theme.text} size={20} />
                  </View>
                )}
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
                  {/* The card's own accounts first. */}
                  {[...spendKeys.filter((k) => cardKeys.includes(k)), ...spendKeys.filter((k) => !cardKeys.includes(k))].map((key) => {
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
                        <Text style={[styles.chipText, { color: selected && theme.dark ? theme.background : theme.text }]}>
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
                  <Text style={[styles.buttonText, { color: theme.muted }]}>{s.ignore}</Text>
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
                      ? s.noAmount
                      : item.kind === 'extra'
                        ? s.recordIncome
                        : s.addTo(names[account])}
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

// What the message is, when there's no brand to show: money in, a wallet, InstaPay, or a card.
const kindIcons: Record<ReviewKind, LucideIcon> = {
  in: ArrowDownLeft,
  wallet: Wallet,
  instapay: ArrowLeftRight,
  card: CreditCard,
};

const styles = StyleSheet.create({
  // Same box as a brand icon (ServiceIcon at 40).
  kindIcon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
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
