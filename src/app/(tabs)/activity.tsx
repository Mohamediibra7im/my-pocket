import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  HandCoins,
  ChartColumn,
  ChevronRight,
  ReceiptText,
  Search,
  SearchX,
  X,
} from 'lucide-react-native';
import { useCallback, useContext, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
// The filter row scrolls sideways itself; this one keeps that drag from also changing the page.
import { ScrollView as SideScroll } from 'react-native-gesture-handler';
import { incomeTitle, typeOf } from '../../core/incomeTypes';
import { payTypeSync } from '../../db/flags';
import { incomeIcons } from '../../components/incomeIcons';
import type { AccountKey } from '../../core/budget';
import { filterMovements, type MovementKind } from '../../core/filter';
import { Card, PAGE_PADDING, ScreenTitle, Section, SPACE } from '../../components/ui';
import { formatEgp } from '../../core/money';
import { TabSwipe } from '../../components/tabSwipe';
import { useLoad } from '../../db/changes';
import { getRecent, shownNote, type RecentTransaction } from '../../db/repo';
import { fonts, useTheme } from '../../theme';
import { useAccounts } from '../../db/accounts';
import { Appear } from '../../components/motion';
import { EmptyState } from '../../components/EmptyState';
import { common, withCurrency } from '../../i18n/common';
import { defineStrings, flipX, isArabic } from '../../i18n/lang';

const s = defineStrings({
  en: {
    spending: 'Spending',
    moved: 'Moved money',
    title: 'Activity',
    subtitle: 'Every pound in and out',
    report: 'Monthly report',
    reportBody: 'Where your money went, and a PDF to keep',
    search: 'Search places and names',
    searchLabel: 'Search movements',
    clearSearch: 'Clear search',
    all: 'All',
    income: 'Income',
    movedChip: 'Moved',
    spendingChip: 'Spending',
    emptyTitle: 'No activity yet',
    emptyBody: 'Your income, spending and moves between accounts will show up here, day by day.',
    addSpending: 'Add spending',
    noMatchTitle: 'Nothing matches',
    noMatchBody: 'Try another word, or clear the filters to see everything.',
    clearFilters: 'Clear filters',
    from: (name: string) => `From ${name}`,
    to: (name: string) => `To ${name}`,
    paidBack: 'Paid back to you',
    split: 'Split across accounts',
    needsReview: 'needs review',
  },
  ar: {
    spending: 'مصروف',
    moved: 'تحويل',
    title: 'الحركة',
    subtitle: 'كل جنيه دخل أو خرج',
    report: 'التقرير الشهري',
    reportBody: 'أين ذهبت أموالك، وملف PDF تحتفظ به',
    search: 'ابحث بالأماكن والأسماء',
    searchLabel: 'البحث في الحركات',
    clearSearch: 'مسح البحث',
    all: 'الكل',
    income: 'دخل',
    movedChip: 'تحويلات',
    spendingChip: 'مصروفات',
    emptyTitle: 'لا حركة بعد',
    emptyBody: 'دخلك ومصروفاتك والتحويلات بين حساباتك ستظهر هنا، يومًا بيوم.',
    addSpending: 'إضافة مصروف',
    noMatchTitle: 'لا نتائج',
    noMatchBody: 'جرّب كلمة أخرى، أو امسح الفلاتر لترى كل شيء.',
    clearFilters: 'مسح الفلاتر',
    from: (name: string) => `من ${name}`,
    to: (name: string) => `إلى ${name}`,
    paidBack: 'رُدّ إليك',
    split: 'مقسَّم على الحسابات',
    needsReview: 'يحتاج مراجعة',
  },
});

function dayTitle(ms: number) {
  const day = new Date(ms).toDateString();
  const today = new Date();
  if (day === today.toDateString()) return common.today;
  if (day === new Date(today.getTime() - 86_400_000).toDateString()) return common.yesterday;
  return new Date(ms).toLocaleDateString(isArabic ? 'ar-EG-u-nu-latn' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'short' });
}

function title(t: RecentTransaction, accountNames: Record<string, string>) {
  if (t.kind === 'salary' || t.kind === 'extra') return incomeTitle(t.kind, t.income_type ?? null, t.merchant, payTypeSync() === 'varies');
  if (t.merchant) return shownNote(t.merchant) ?? t.merchant;
  // A spend with no description: say what it is; its account goes on the second line.
  if (t.kind === 'spend') return s.spending;
  if (t.kind === 'transfer') return shownNote(t.merchant) ?? s.moved;
  return t.account_key ? accountNames[t.account_key] : s.spending;
}

export default function Activity() {
  const theme = useTheme();
  const { names: accountNames, colors: accountColors, keys } = useAccounts();
  const db = useSQLiteContext();
  const swipe = useContext(TabSwipe);
  const [items, setItems] = useState<RecentTransaction[] | null>(null);
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState<MovementKind>('all');
  const [account, setAccount] = useState<AccountKey | null>(null);

  useLoad(
    useCallback(() => {
      getRecent(db, 500).then(setItems);
    }, [db]),
  );

  if (!items) return null;

  const shown = filterMovements(items, { query, kind, account }, (t) => title(t, accountNames));

  // Group by day, newest first, with each day's money in and out.
  const days: { title: string; items: RecentTransaction[]; out: number; in: number }[] = [];
  for (const t of shown) {
    const heading = dayTitle(t.created_at);
    if (days.at(-1)?.title !== heading) days.push({ title: heading, items: [], out: 0, in: 0 });
    const day = days.at(-1)!;
    day.items.push(t);
    // Moving money between your own accounts is neither spending nor income.
    if (t.kind === 'transfer') continue;
    if (t.direction === 'out') day.out += t.amount ?? 0;
    if (t.direction === 'in') day.in += t.amount ?? 0;
  }

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <ScreenTitle title={s.title} subtitle={s.subtitle} />
      <View style={styles.body}>
        {items.length > 0 && (
          <Pressable
            onPress={() => router.push('/report')}
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.reportLink,
              { backgroundColor: theme.card, borderColor: theme.line, opacity: pressed ? 0.7 : 1 },
            ]}
          >
            <View style={[styles.iconBox, { backgroundColor: theme.raised }]}>
              <ChartColumn color={theme.text} size={18} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.rowTitle, { color: theme.text }]}>{s.report}</Text>
              <Text style={[styles.meta, { color: theme.muted }]}>{s.reportBody}</Text>
            </View>
            <ChevronRight color={theme.muted} size={18} style={flipX} />
          </Pressable>
        )}
        {items.length > 0 && (
          <View style={styles.filters}>
            <View style={[styles.search, { backgroundColor: theme.card, borderColor: theme.line }]}>
              <Search color={theme.muted} size={17} />
              <TextInput
                value={query}
                onChangeText={setQuery}
                placeholder={s.search}
                placeholderTextColor={theme.muted}
                style={[styles.searchInput, { color: theme.text }]}
                accessibilityLabel={s.searchLabel}
                returnKeyType="search"
              />
              {query !== '' && (
                <Pressable
                  onPress={() => setQuery('')}
                  accessibilityRole="button"
                  accessibilityLabel={s.clearSearch}
                  hitSlop={10}
                >
                  <X color={theme.muted} size={16} />
                </Pressable>
              )}
            </View>
            <SideScroll
              horizontal
              block={swipe}
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chips}
            >
              {(
                [
                  ['all', s.all],
                  ['spending', s.spendingChip],
                  ['income', s.income],
                  ['moved', s.movedChip],
                ] as [MovementKind, string][]
              ).map(([k, label]) => {
                const selected = k === kind;
                return (
                  <Pressable
                    key={k}
                    onPress={() => setKind(k)}
                    accessibilityRole="radio"
                    accessibilityState={{ selected }}
                    style={[
                      styles.chip,
                      {
                        borderColor: selected ? theme.text : theme.line,
                        backgroundColor: selected ? theme.text : 'transparent',
                      },
                    ]}
                  >
                    <Text style={[styles.chipText, { color: selected ? theme.background : theme.text }]}>{label}</Text>
                  </Pressable>
                );
              })}
              <View style={[styles.chipDivider, { backgroundColor: theme.line }]} />
              {keys.map((k) => {
                const selected = k === account;
                return (
                  <Pressable
                    key={k}
                    onPress={() => setAccount(selected ? null : k)}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: selected }}
                    style={[
                      styles.chip,
                      {
                        borderColor: selected ? accountColors[k] : theme.line,
                        backgroundColor: selected ? accountColors[k] : 'transparent',
                      },
                    ]}
                  >
                    {!selected && <View style={[styles.dot, { backgroundColor: accountColors[k] }]} />}
                    {/* Account colours are pastels: dark ink on them in both themes. */}
                    <Text style={[styles.chipText, { color: selected && theme.dark ? theme.background : theme.text }]}>
                      {accountNames[k]}
                    </Text>
                  </Pressable>
                );
              })}
            </SideScroll>
          </View>
        )}
        {items.length === 0 && (
          <EmptyState
            Icon={ReceiptText}
            color={theme.info}
            title={s.emptyTitle}
            body={s.emptyBody}
            action={s.addSpending}
            onAction={() => router.push('/add')}
          />
        )}
        {items.length > 0 && days.length === 0 && (
          <EmptyState
            Icon={SearchX}
            color={theme.muted}
            title={s.noMatchTitle}
            body={s.noMatchBody}
            action={s.clearFilters}
            secondary
            onAction={() => {
              setQuery('');
              setKind('all');
              setAccount(null);
            }}
          />
        )}
        {days.map((day, d) => (
          <Section
            key={day.title}
            title={day.title}
            right={
              <View style={styles.totals}>
                {day.in > 0 && (
                  <View style={[styles.total, { backgroundColor: theme.raised }]}>
                    <ArrowDownLeft color={theme.success} size={13} strokeWidth={2.4} />
                    <Text style={[styles.totalText, { color: theme.success }]}>{formatEgp(day.in)}</Text>
                  </View>
                )}
                {day.out > 0 && (
                  <View style={[styles.total, { backgroundColor: theme.raised }]}>
                    <ArrowUpRight color={theme.text} size={13} strokeWidth={2.4} />
                    <Text style={[styles.totalText, { color: theme.text }]}>{formatEgp(day.out)}</Text>
                  </View>
                )}
              </View>
            }
          >
            <Card>
              {day.items.map((t, i) => {
                const out = t.direction === 'out';
                const moved = t.kind === 'transfer';
                // Icon says what it is: money in by its type, a debt payment, a move, or spending.
                // Money in on a debt is always a payback, even on rows from before types existed.
                const incomeType =
                  t.kind === 'salary' || t.kind === 'extra'
                    ? t.debt_id
                      ? 'payback'
                      : typeOf(t.kind, t.income_type ?? null)
                    : null;
                const RowIcon = incomeType
                  ? incomeIcons[incomeType]
                  : t.debt_id
                    ? HandCoins
                    : moved
                      ? ArrowLeftRight
                      : out
                        ? ArrowUpRight
                        : ArrowDownLeft;
                const color = t.account_key ? accountColors[t.account_key] : theme.muted;
                return (
                  <Appear index={d * 3 + i} key={t.id}>
                    <Pressable
                      onPress={() => router.push(`/transaction/${t.id}`)}
                      accessibilityRole="button"
                      accessibilityLabel={`${title(t, accountNames)}, ${t.amount === null ? '' : withCurrency(formatEgp(t.amount))}`}
                      style={({ pressed }) => [styles.row, { opacity: pressed ? 0.6 : 1 }]}
                    >
                      <View style={[styles.iconBox, { backgroundColor: theme.raised }]}>
                        <RowIcon
                          size={18}
                          color={
                            t.kind === 'salary' || t.kind === 'extra'
                              ? theme.success
                              : t.debt_id
                                ? theme.warning
                                : color
                          }
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.rowTitle, { color: theme.text }]} numberOfLines={1}>
                          {title(t, accountNames)}
                        </Text>
                        <Text style={[styles.meta, { color: theme.muted }]}>
                          {moved && t.account_key
                            ? s.from(accountNames[t.account_key])
                            : t.account_key
                              ? accountNames[t.account_key]
                              : t.to_account
                                ? s.to(accountNames[t.to_account])
                                : t.debt_id
                                  ? s.paidBack
                                  : s.split}
                          {t.status === 'review' ? ` · ${s.needsReview}` : ''}
                        </Text>
                      </View>
                      <Text style={[styles.amount, { color: moved ? theme.muted : out ? theme.text : theme.success }]}>
                        {t.amount === null ? '—' : `${isArabic ? '\u200E' : ''}${moved ? '' : out ? '−' : '+'}${formatEgp(t.amount)}`}
                      </Text>
                    </Pressable>
                  </Appear>
                );
              })}
            </Card>
          </Section>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  reportLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderRadius: 18,
    padding: 12,
    marginTop: 12,
  },
  filters: { gap: 10, marginTop: 12 },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
  },
  searchInput: { flex: 1, minWidth: 0, paddingVertical: 12, fontFamily: fonts.regular, fontSize: 15, borderWidth: 0 },
  chips: { gap: 8, alignItems: 'center', paddingEnd: 8 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  chipText: { fontFamily: fonts.medium, fontSize: 13 },
  chipDivider: { width: 1, height: 20 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  totals: { flexDirection: 'row', gap: 6 },
  total: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  totalText: { fontFamily: fonts.bold, fontSize: 12 },
  page: { paddingBottom: SPACE.bottom },
  body: { paddingHorizontal: PAGE_PADDING },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, paddingVertical: 8 },
  iconBox: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  rowTitle: { fontFamily: fonts.medium, fontSize: 15 },
  meta: { fontFamily: fonts.regular, fontSize: 12.5 },
  amount: { fontFamily: fonts.bold, fontSize: 15 },
});
