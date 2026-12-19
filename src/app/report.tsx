import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import {
  CalendarDays,
  CalendarRange,
  ChartColumn,
  Check,
  ChevronDown,
  FileDown,
  type LucideIcon,
} from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useBottomInset } from '../components/useBottomInset';
import { CalendarPicker } from '../components/CalendarPicker';
import { EmptyState } from '../components/EmptyState';
import { FieldError } from '../components/FieldError';
import { Appear, sheetIn } from '../components/motion';
import { ServiceIcon } from '../components/ServiceIcon';
import { Card, PAGE_PADDING, Section, SPACE, CARD_RADIUS } from '../components/ui';
import { formatEgp } from '../core/money';
import {
  change,
  insights,
  periodRange,
  summarize,
  type PeriodChoice,
  type Report,
  type ReportRow,
} from '../core/report';
import { reportHtml } from '../core/reportPdf';
import { matchService } from '../core/services';
import { useAccounts } from '../db/accounts';
import { getMovementsBetween, getSalaryStarts } from '../db/repo';
import { savePdf } from '../db/savePdf';
import { fonts, useTheme } from '../theme';
import { common, plural, withCurrency } from '../i18n/common';
import { defineStrings, isArabic } from '../i18n/lang';
import { formatDate, monthName } from '../core/reminders';
import { todayIso } from '../core/subscriptions';

const s = defineStrings({
  en: {
    thisMonth: 'This month',
    lastMonth: 'Last month',
    pickDates: 'Pick dates',
    pdfError: 'Could not make the PDF. Try again.',
    than: { today: 'yesterday', custom: 'the days before', month: 'last month' },
    same: (than: string) => `Same as ${than}`,
    diff: (p: string, more: boolean, than: string) => `${p} ${more ? 'more' : 'less'} than ${than}`,
    title: 'Report',
    periodA11y: (label: string) => `Period: ${label}. Change`,
    downloadPdf: 'Download PDF',
    openPdf: 'Open PDF',
    noLastMonth: 'No last month yet',
    noReport: 'No report yet',
    noLastMonthBody: 'Last month appears after your second salary. Pick dates to see any days you like.',
    noReportBody: 'Your report starts with your first salary. Add it, and every month gets its own report.',
    gotSalary: 'I got my salary',
    kicker: (range: string) => `${range.toUpperCase()} · YOU SPENT`,
    ofThe: (p: string) => `${p} of the `,
    cameIn: ' that came in',
    left: (amount: string) => ` · ${amount} left`,
    whereItWent: 'Where it went',
    perDay: 'Per day',
    aDay: `${common.currency} a day`,
    payments: 'Payments',
    thisPeriod: 'this period',
    biggestDay: 'Biggest day',
    oneDayOnly: 'one day only',
    paidMost: 'Who you paid most',
    showFor: 'Show the report for',
    to: 'To (pick the same day for one day)',
    from: 'From',
  },
  ar: {
    thisMonth: 'هذا الشهر',
    lastMonth: 'الشهر الماضي',
    pickDates: 'اختر التواريخ',
    pdfError: 'تعذّر إنشاء ملف PDF. حاول مرة أخرى.',
    than: { today: 'أمس', custom: 'الأيام السابقة', month: 'الشهر الماضي' },
    same: (than: string) => `مثل ${than}`,
    diff: (p: string, more: boolean, than: string) => `${more ? 'أكثر' : 'أقل'} من ${than} بنسبة ${p}`,
    title: 'التقرير',
    periodA11y: (label: string) => `الفترة: ${label}. تغيير`,
    downloadPdf: 'تنزيل PDF',
    openPdf: 'فتح PDF',
    noLastMonth: 'لا يوجد شهر ماضٍ بعد',
    noReport: 'لا يوجد تقرير بعد',
    noLastMonthBody: 'يظهر الشهر الماضي بعد راتبك الثاني. اختر التواريخ لترى أي أيام تريدها.',
    noReportBody: 'يبدأ تقريرك مع أول راتب. أضفه، وسيكون لكل شهر تقريره الخاص.',
    gotSalary: 'استلمت راتبي',
    kicker: (range: string) => `${range} · صرفت`,
    ofThe: (p: string) => `${p} من `,
    cameIn: ' التي دخلت',
    left: (amount: string) => ` · المتبقي ${amount}`,
    whereItWent: 'أين ذهبت أموالك',
    perDay: 'في اليوم',
    aDay: `${common.currency} يوميًا`,
    payments: 'الدفعات',
    thisPeriod: 'في هذه الفترة',
    biggestDay: 'أكبر يوم',
    oneDayOnly: 'يوم واحد فقط',
    paidMost: 'لمن دفعت أكثر',
    showFor: 'اعرض التقرير عن',
    to: 'إلى (اختر نفس اليوم ليوم واحد)',
    from: 'من',
  },
});

const pct = (n: number) => `${n}${isArabic ? '٪' : '%'}`;
const paymentCount = (n: number) =>
  plural(n, { one: 'payment', many: 'payments' }, { one: 'دفعة واحدة', two: 'دفعتان', few: 'دفعات', many: 'دفعة' });

/** "5 Jan" / "5 يناير" (Arabic months aren't shortened). */
function short(ms: number) {
  const d = new Date(ms);
  const month = monthName(d.getMonth() + 1);
  return `${d.getDate()} ${isArabic ? month : month.slice(0, 3)}`;
}
const range = (from: number, to: number) => (short(from) === short(to) ? short(from) : `${short(from)} – ${short(to)}`);

const periods: { kind: PeriodChoice['kind']; label: string; Icon: LucideIcon }[] = [
  { kind: 'this-month', label: s.thisMonth, Icon: CalendarDays },
  { kind: 'last-month', label: s.lastMonth, Icon: CalendarDays },
  { kind: 'today', label: common.today, Icon: CalendarDays },
  { kind: 'custom', label: s.pickDates, Icon: CalendarRange },
];

/**
 * Your month at a glance: how much went, where it went, and a few facts worth knowing,
 * for this month, last month, today or any dates you pick.
 */
export default function ReportScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const bottomInset = useBottomInset();
  const db = useSQLiteContext();
  const { names, colors } = useAccounts();
  const [starts, setStarts] = useState<number[] | null>(null);
  const [now, setNow] = useState<number | null>(null);
  const [choice, setChoice] = useState<PeriodChoice>({ kind: 'this-month' });
  const [choosing, setChoosing] = useState(false);
  // Picking dates: first the start, then the end.
  const [picking, setPicking] = useState<null | { step: 'from' } | { step: 'to'; from: string }>(null);
  const [data, setData] = useState<{ now: Report; before: Report | null; rows: ReportRow[] } | null>(null);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [making, setMaking] = useState(false);

  useFocusEffect(
    useCallback(() => {
      // "Now" is read when the page opens, not on every render.
      setNow(Date.now());
      getSalaryStarts(db).then(setStarts);
    }, [db]),
  );

  const period = starts && now !== null ? periodRange(choice, starts, now) : null;
  const previous = period?.previous ?? null;

  useFocusEffect(
    useCallback(() => {
      if (!period) return setData(null);
      Promise.all([
        getMovementsBetween(db, period.from, period.to),
        previous ? getMovementsBetween(db, previous.from, previous.to) : Promise.resolve(null),
      ]).then(([rows, before]) => setData({ now: summarize(rows), before: before ? summarize(before) : null, rows }));
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [db, period?.from, period?.to, previous?.from, previous?.to]),
  );

  if (!starts || now === null) return null;

  /** The report as a designed A4 PDF: opens in the phone's viewer, downloads in a browser. */
  async function openPdf() {
    if (!data || !period) return;
    setPdfError(null);
    setMaking(true);
    try {
      const html = reportHtml({
        period: range(period.from, period.to - 1),
        generatedOn: formatDate(todayIso()),
        report: data.now,
        changePercent: data.before ? change(data.now.spent, data.before.spent) : null,
        names,
        colors,
      });
      await savePdf(html, `my-pocket-report-${new Date(period.from).toISOString().slice(0, 10)}.pdf`);
    } catch {
      setPdfError(s.pdfError);
    } finally {
      setMaking(false);
    }
  }

  const report = data?.now;
  const diff = data?.before && report ? change(report.spent, data.before.spent) : null;
  const than = choice.kind === 'today' ? s.than.today : choice.kind === 'custom' ? s.than.custom : s.than.month;
  const facts = data && period ? insights(data.rows, period.from, period.to, now) : null;
  const usedShare = report && report.income > 0 ? Math.min(1, report.spent / report.income) : 0;
  const currentLabel =
    choice.kind === 'custom' && period
      ? range(period.from, period.to - 1)
      : periods.find((p) => p.kind === choice.kind)!.label;
  const hasMonth = choice.kind === 'this-month' || choice.kind === 'last-month';

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={[styles.page, { paddingTop: insets.top + 16 }]}>
        {/* The title, with the period and the PDF on its line (Android's back gesture goes back) */}
        <View style={styles.topRow}>
          <Text style={[styles.title, { color: theme.text }]} accessibilityRole="header">
            {s.title}
          </Text>
          <Pressable
            onPress={() => setChoosing(true)}
            accessibilityRole="button"
            accessibilityLabel={s.periodA11y(currentLabel)}
            style={({ pressed }) => [
              styles.periodButton,
              { backgroundColor: theme.raised, borderColor: theme.line, opacity: pressed ? 0.7 : 1 },
            ]}
          >
            <Text style={[styles.periodText, { color: theme.text }]} numberOfLines={1}>
              {currentLabel}
            </Text>
            <ChevronDown color={theme.muted} size={15} />
          </Pressable>
          {report && period && (
            <Pressable
              onPress={openPdf}
              disabled={making}
              accessibilityRole="button"
              accessibilityLabel={Platform.OS === 'web' ? s.downloadPdf : s.openPdf}
              style={({ pressed }) => [
                styles.square,
                { backgroundColor: theme.text, opacity: pressed || making ? 0.8 : 1 },
              ]}
            >
              {making ? (
                <ActivityIndicator size="small" color={theme.background} />
              ) : (
                <FileDown color={theme.background} size={16} strokeWidth={2.2} />
              )}
            </Pressable>
          )}
        </View>
        <FieldError message={pdfError} />

        {!period && hasMonth && (
          <EmptyState
            Icon={ChartColumn}
            color={theme.info}
            title={choice.kind === 'last-month' ? s.noLastMonth : s.noReport}
            body={
              choice.kind === 'last-month'
                ? s.noLastMonthBody
                : s.noReportBody
            }
            action={s.gotSalary}
            onAction={() => router.push('/income?type=salary')}
          />
        )}

        {report && period && facts && (
          <>
            {/* The headline: big, no card, like the opening of a story */}
            <Appear index={0} style={styles.hero}>
              <Text style={[styles.kicker, { color: theme.muted }]}>
                {s.kicker(range(period.from, period.to - 1))}
              </Text>
              <Text style={[styles.heroNumber, { color: theme.text }]}>
                {formatEgp(report.spent)}
                <Text style={[styles.heroUnit, { color: theme.muted }]}> {common.currency}</Text>
              </Text>
              {report.income > 0 && (
                <>
                  <View style={[styles.track, { backgroundColor: theme.raised }]}>
                    <View
                      style={[
                        styles.fill,
                        {
                          width: `${Math.max(2, usedShare * 100)}%`,
                          backgroundColor: usedShare > 0.9 ? theme.danger : colors.daily,
                        },
                      ]}
                    />
                  </View>
                  <Text style={[styles.heroLine, { color: theme.muted }]}>
                    {s.ofThe(pct(Math.round(usedShare * 100)))}
                    <Text style={{ color: theme.success }}>{withCurrency(formatEgp(report.income))}</Text>
                    {s.cameIn}
                    {report.income >= report.spent ? s.left(withCurrency(formatEgp(report.income - report.spent))) : ''}
                  </Text>
                </>
              )}
              {diff !== null && (
                <View
                  style={[styles.badge, { backgroundColor: diff > 0 ? `${theme.warning}1F` : `${theme.success}1F` }]}
                >
                  <Text style={[styles.badgeText, { color: diff > 0 ? theme.warning : theme.success }]}>
                    {diff === 0 ? s.same(than) : s.diff(pct(Math.abs(diff)), diff > 0, than)}
                  </Text>
                </View>
              )}
            </Appear>

            {/* Where it went: one bar split by account colour, and the accounts under it */}
            {report.byAccount.length > 0 && (
              <Appear
                index={1}
                style={[styles.card, styles.gapTop, { backgroundColor: theme.card, borderColor: theme.line }]}
              >
                <Text style={[styles.cardLabel, { color: theme.muted }]}>{s.whereItWent}</Text>
                <View style={styles.stack}>
                  {report.byAccount.map((a) => (
                    <View key={a.key} style={{ flex: a.spent, backgroundColor: colors[a.key], borderRadius: 4 }} />
                  ))}
                </View>
                {report.byAccount.map((a) => (
                  <View key={a.key} style={styles.row}>
                    <View style={[styles.dot, { backgroundColor: colors[a.key] }]} />
                    <Text style={[styles.name, { color: theme.text }]} numberOfLines={1}>
                      {names[a.key]}
                    </Text>
                    <Text style={[styles.share, { color: theme.muted }]}>
                      {pct(Math.round((a.spent / Math.max(1, report.spent)) * 100))}
                    </Text>
                    <Text style={[styles.amount, { color: theme.text }]}>{withCurrency(formatEgp(a.spent))}</Text>
                  </View>
                ))}
              </Appear>
            )}

            {/* Three short facts in one row */}
            <Appear
              index={2}
              style={[styles.card, styles.facts, { backgroundColor: theme.card, borderColor: theme.line }]}
            >
              <Fact label={s.perDay} value={formatEgp(facts.perDay)} note={s.aDay} />
              <View style={[styles.factLine, { backgroundColor: theme.line }]} />
              <Fact label={s.payments} value={String(facts.payments)} note={s.thisPeriod} />
              <View style={[styles.factLine, { backgroundColor: theme.line }]} />
              <Fact
                label={s.biggestDay}
                value={facts.biggestDay ? short(facts.biggestDay.day) : '—'}
                note={facts.biggestDay ? withCurrency(formatEgp(facts.biggestDay.spent)) : s.oneDayOnly}
              />
            </Appear>

            {report.topPlaces.length > 0 && (
              <Section title={s.paidMost}>
                <Card>
                  {report.topPlaces.slice(0, 3).map((p, i) => (
                    <Appear key={p.name} index={i + 3} style={styles.placeRow}>
                      <ServiceIcon iconKey={matchService(p.name)} name={p.name} size={38} />
                      <View style={{ flex: 1, gap: 2 }}>
                        <Text style={[styles.placeName, { color: theme.text }]} numberOfLines={1}>
                          {p.name}
                        </Text>
                        <Text style={[styles.small, { color: theme.muted }]}>
                          {paymentCount(p.count)}
                        </Text>
                      </View>
                      <Text style={[styles.amount, { color: theme.text }]}>{withCurrency(formatEgp(p.spent))}</Text>
                    </Appear>
                  ))}
                </Card>
              </Section>
            )}
          </>
        )}
      </ScrollView>

      {/* Choosing the period: a small sheet */}
      <Modal
        visible={choosing}
        transparent
        animationType="fade"
        onRequestClose={() => setChoosing(false)}
        statusBarTranslucent
      >
        <Pressable style={styles.backdrop} onPress={() => setChoosing(false)} accessibilityLabel={common.close} />
        <Animated.View
          entering={sheetIn}
          style={[
            styles.sheet,
            { backgroundColor: theme.card, borderColor: theme.line, paddingBottom: Math.max(bottomInset, 16) },
          ]}
        >
          <View style={[styles.grabber, { backgroundColor: theme.line }]} />
          <Text style={[styles.sheetTitle, { color: theme.text }]}>{s.showFor}</Text>
          {periods.map((p) => {
            const selected = choice.kind === p.kind;
            return (
              <Pressable
                key={p.kind}
                onPress={() => {
                  setChoosing(false);
                  if (p.kind === 'custom') setPicking({ step: 'from' });
                  else setChoice({ kind: p.kind } as PeriodChoice);
                }}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                style={({ pressed }) => [
                  styles.option,
                  { backgroundColor: selected ? theme.raised : 'transparent', opacity: pressed ? 0.7 : 1 },
                ]}
              >
                <p.Icon color={selected ? theme.text : theme.muted} size={18} />
                <Text style={[styles.optionText, { color: theme.text }]}>
                  {p.kind === 'custom' && choice.kind === 'custom' ? currentLabel : p.label}
                </Text>
                {selected && <Check color={theme.success} size={18} />}
              </Pressable>
            );
          })}
        </Animated.View>
      </Modal>

      <CalendarPicker
        visible={picking !== null}
        title={picking?.step === 'to' ? s.to : s.from}
        value={picking?.step === 'to' ? picking.from : null}
        onClose={() => setPicking(null)}
        onDone={(iso) => {
          if (picking?.step === 'from') setPicking({ step: 'to', from: iso });
          else if (picking?.step === 'to') {
            setChoice({ kind: 'custom', from: picking.from, to: iso });
            setPicking(null);
          }
        }}
      />
    </View>
  );
}

/** One short fact: a label, the value and a note under it. */
function Fact({ label, value, note }: { label: string; value: string; note: string }) {
  const theme = useTheme();
  return (
    <View style={styles.fact}>
      <Text style={[styles.small, { color: theme.muted }]}>{label}</Text>
      <Text style={[styles.factValue, { color: theme.text }]} numberOfLines={1}>
        {value}
      </Text>
      <Text style={[styles.small, { color: theme.muted }]} numberOfLines={1}>
        {note}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { paddingHorizontal: PAGE_PADDING, paddingBottom: SPACE.bottom },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { flex: 1, fontFamily: fonts.bold, fontSize: 28, lineHeight: 34 },
  cardLabel: { fontFamily: fonts.medium, fontSize: 13, marginBottom: 12 },
  gapTop: { marginTop: 18 },
  // Soft corners everywhere, no fully rounded buttons.
  square: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  periodButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 34,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    maxWidth: 200,
  },
  periodText: { fontFamily: fonts.medium, fontSize: 14, flexShrink: 1 },
  hero: { paddingTop: 18, gap: 8 },
  // Spaced letters break Arabic's joined writing.
  kicker: { fontFamily: fonts.medium, fontSize: 12, letterSpacing: isArabic ? 0 : 1.2 },
  heroNumber: { fontFamily: fonts.bold, fontSize: 44, lineHeight: 50 },
  heroUnit: { fontFamily: fonts.medium, fontSize: 20 },
  track: { height: 8, borderRadius: 4, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 4 },
  heroLine: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20 },
  badge: { alignSelf: 'flex-start', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 5 },
  badgeText: { fontFamily: fonts.medium, fontSize: 12.5 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 40 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  name: { flex: 1, fontFamily: fonts.medium, fontSize: 15 },
  // Fixed columns so percentages and amounts line up from row to row.
  share: { width: 44, textAlign: 'right', fontFamily: fonts.regular, fontSize: 13 },
  amount: { minWidth: 84, textAlign: 'right', fontFamily: fonts.bold, fontSize: 15 },
  card: { borderRadius: CARD_RADIUS, borderWidth: 1, padding: SPACE.inner },
  stack: { flexDirection: 'row', height: 8, gap: 3, marginBottom: 8 },
  facts: { flexDirection: 'row', marginTop: 12 },
  fact: { flex: 1, gap: 3 },
  factLine: { width: 1, marginHorizontal: 12 },
  factValue: { fontFamily: fonts.bold, fontSize: 18 },
  small: { fontFamily: fonts.regular, fontSize: 12.5 },
  placeRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  placeName: { fontFamily: fonts.medium, fontSize: 15 },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.6)' },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingTop: 10,
    gap: 4,
  },
  grabber: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, marginBottom: 10 },
  sheetTitle: { fontFamily: fonts.bold, fontSize: 17, marginBottom: 8, paddingHorizontal: 4 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 12, paddingHorizontal: 12, height: 52 },
  optionText: { flex: 1, fontFamily: fonts.medium, fontSize: 15 },
});
