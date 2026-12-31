import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { ArrowDownLeft, ArrowLeftRight, CreditCard, HandCoins, MessageSquareText, Wallet, type LucideIcon } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { EmptyState } from '../components/EmptyState';
import { Appear } from '../components/motion';
import { ServiceIcon } from '../components/ServiceIcon';
import { PAGE_PADDING, SubHeader, SPACE, CARD_RADIUS } from '../components/ui';
import type { AccountKey } from '../core/budget';
import { formatEgp, toInputAmount } from '../core/money';
import { feeInside } from '../core/parser';
import { formatDate } from '../core/reminders';
import { todayIso } from '../core/subscriptions';
import { reviewLook, type ReviewKind } from '../core/reviewLook';
import { cardAccount } from '../core/smsImport';
import { useAccounts } from '../db/accounts';
import { useLoad } from '../db/changes';
import {
  confirmMoveReview,
  confirmSpendReview,
  findTypedDebtPayment,
  getReviewItems,
  getSources,
  ignoreReview,
  settleWithDebtPayment,
  type ReviewItem,
  type Source,
  type TypedDebtPayment,
} from '../db/repo';
import { fonts, useTheme } from '../theme';
import { defineStrings, isArabic } from '../i18n/lang';
import { plural, withCurrency } from '../i18n/common';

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
    moved: 'Moved between your cards',
    from: (card: string) => `From ${card}`,
    to: (card: string) => `To ${card}`,
    yours: 'another card of yours',
    saveMove: 'Save the move',
    withFee: (fee: string) => `Includes the InstaPay fee, ${fee}`,
    plusFee: (fee: string) => `The InstaPay fee, ${fee}, comes out with it`,
    sameTitle: 'Already recorded?',
    sameOut: (name: string, amount: string, date: string) =>
      `You recorded paying ${name} ${amount} on ${date}. If this message is about that payment, it counts once.`,
    sameIn: (name: string, amount: string, date: string) =>
      `You recorded that ${name} paid you back ${amount} on ${date}. If this message is about that payment, it counts once.`,
    same: 'Same payment',
    another: 'Another one',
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
    moved: 'تحويل بين بطاقاتك',
    from: (card: string) => `من ${card}`,
    to: (card: string) => `إلى ${card}`,
    yours: 'بطاقة أخرى لك',
    saveMove: 'سجّل التحويل',
    withFee: (fee: string) => `شامل رسوم InstaPay: ${fee}`,
    plusFee: (fee: string) => `رسوم InstaPay ${fee} تُخصم معه`,
    sameTitle: 'مسجّلة من قبل؟',
    sameOut: (name: string, amount: string, date: string) =>
      `سجّلت سداد ${amount} لـ ${name} بتاريخ ${date}. إن كانت هذه الرسالة عن الدفعة نفسها، تُحسب مرة واحدة.`,
    sameIn: (name: string, amount: string, date: string) =>
      `سجّلت أن ${name} ردّ لك ${amount} بتاريخ ${date}. إن كانت هذه الرسالة عن الدفعة نفسها، تُحسب مرة واحدة.`,
    same: 'هي نفسها',
    another: 'دفعة أخرى',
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
  // The account you picked for each spending (for a move: where it left from), before adding it.
  const [picked, setPicked] = useState<Record<number, AccountKey>>({});
  // For a move: the account it went to.
  const [pickedTo, setPickedTo] = useState<Record<number, AccountKey>>({});

  // Each message's card or wallet: tells a wallet transfer from a card payment, and which accounts it's for.
  const [cards, setCards] = useState<Record<number, Source>>({});
  const load = useCallback(async () => {
    const [list, sources] = await Promise.all([getReviewItems(db), getSources(db)]);
    setCards(Object.fromEntries(sources.map((src) => [src.id, src])));
    setItems(list);
  }, [db]);
  useLoad(load);

  // A debt payment you recorded yourself that a message looks like: ask before counting it again.
  const [question, setQuestion] = useState<{ item: ReviewItem; account: AccountKey; typed: TypedDebtPayment } | null>(null);

  async function add(item: ReviewItem, account: AccountKey) {
    if (item.amount === null) return;
    if (item.kind === 'extra') {
      const params = new URLSearchParams({ type: 'extra', amount: toInputAmount(item.amount), review: String(item.id) });
      if (item.merchant) params.set('from', item.merchant);
      router.push(`/income?${params}` as never);
      return;
    }
    await confirmSpendReview(db, item.id, account, item.amount);
    await load();
  }

  if (!items) return null;

  return (
    <View style={{ flex: 1 }}>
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
            const move = item.kind === 'transfer';
            // A move's other side: its card and the account it lands in.
            const toCard = item.to_source !== null ? cards[item.to_source] : undefined;
            const toKeys = toCard?.accounts ?? [];
            // A side with no card of yours has nothing to go by: you say which account before it can be saved.
            const moveFrom = move && !source && !picked[item.id] ? null : account;
            const moveTo = pickedTo[item.id] ?? (toCard ? cardAccount(toKeys, item.to_key, main ?? 'daily').account : null);
            const blocked = item.amount === null || (move && (moveFrom === null || moveTo === null));
            const look = move
              ? { title: s.moved, kind: 'instapay' as const, iconKey: null }
              : reviewLook({ ...item, kind: item.kind as 'spend' | 'extra' }, source?.identifier ?? null, source?.name ?? null);
            const title = look.title;
            const KindIcon = kindIcons[look.kind];
            // The sender's fee: inside a payment's amount, on top of what a move delivers.
            const fee = move ? (item.amount ?? 0) - (item.to_amount ?? 0) : feeInside(item.raw_text, item.amount);
            const chips = (keys: AccountKey[], selected: AccountKey | null, pick: (key: AccountKey) => void) => (
              <View style={styles.chips}>
                {/* The card's own accounts first. */}
                {[...spendKeys.filter((k) => keys.includes(k)), ...spendKeys.filter((k) => !keys.includes(k))].map((key) => (
                  <Pressable
                    key={key}
                    onPress={() => pick(key)}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: key === selected }}
                    style={[
                      styles.chip,
                      {
                        borderColor: key === selected ? colors[key] : theme.line,
                        backgroundColor: key === selected ? colors[key] : 'transparent',
                      },
                    ]}
                  >
                    <Text style={[styles.chipText, { color: key === selected && theme.dark ? theme.background : theme.text }]}>
                      {names[key]}
                    </Text>
                  </Pressable>
                ))}
              </View>
            );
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
                    {item.amount === null
                      ? '—'
                      : move
                        ? formatEgp(item.to_amount ?? item.amount)
                        : `${item.kind === 'extra' ? '+' : '−'}${formatEgp(item.amount)}`}
                  </Text>
                </View>
                {item.raw_text && (
                  <Text style={[styles.raw, { color: theme.muted, backgroundColor: theme.background }]} numberOfLines={3}>
                    {item.raw_text}
                  </Text>
                )}

                {fee > 0 && (
                  <Text style={[styles.meta, { color: theme.muted }]}>
                    {(move ? s.plusFee : s.withFee)(formatEgp(fee))}
                  </Text>
                )}

                {item.kind === 'spend' && chips(cardKeys, account, (key) => setPicked({ ...picked, [item.id]: key }))}
                {move && (
                  <>
                    <Text style={[styles.meta, { color: theme.muted }]}>{s.from(source?.name ?? item.merchant ?? s.yours)}</Text>
                    {chips(cardKeys, moveFrom, (key) => setPicked({ ...picked, [item.id]: key }))}
                    <Text style={[styles.meta, { color: theme.muted }]}>{s.to(toCard?.name ?? item.merchant ?? s.yours)}</Text>
                    {chips(toKeys, moveTo, (key) => setPickedTo({ ...pickedTo, [item.id]: key }))}
                  </>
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
                    disabled={blocked}
                    onPress={async () => {
                      if (item.amount === null) return;
                      if (move) {
                        if (moveFrom === null || moveTo === null) return;
                        await confirmMoveReview(db, item.id, moveFrom, moveTo);
                        await load();
                        return;
                      }
                      const typed = await findTypedDebtPayment(db, item);
                      if (typed) return setQuestion({ item, account, typed });
                      await add(item, account);
                    }}
                    accessibilityRole="button"
                    style={({ pressed }) => [
                      styles.button,
                      styles.primary,
                      {
                        backgroundColor: blocked ? theme.raised : theme.text,
                        borderColor: blocked ? theme.raised : theme.text,
                        opacity: pressed ? 0.85 : 1,
                      },
                    ]}
                  >
                    <Text style={[styles.buttonText, { color: blocked ? theme.muted : theme.background }]}>
                      {item.amount === null
                        ? s.noAmount
                        : move
                          ? s.saveMove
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
      {question && (
        <ConfirmDialog
          visible
          tone="success"
          Icon={HandCoins}
          title={s.sameTitle}
          body={(question.typed.direction === 'owe' ? s.sameOut : s.sameIn)(
            question.typed.name,
            withCurrency(formatEgp(question.typed.amount)),
            formatDate(todayIso(new Date(question.typed.created_at))),
          )}
          confirmLabel={s.same}
          onCancel={() => setQuestion(null)}
          onConfirm={async () => {
            setQuestion(null);
            await settleWithDebtPayment(db, question.item.id, question.typed);
            await load();
          }}
          other={{
            label: s.another,
            onPress: async () => {
              setQuestion(null);
              await add(question.item, question.account);
            },
          }}
        />
      )}
    </View>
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
