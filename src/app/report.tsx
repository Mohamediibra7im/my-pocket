import { router, useFocusEffect } from 'expo-router';
import { EmptyState } from '../components/EmptyState';
import { useSQLiteContext } from 'expo-sqlite';
import { ArrowDownLeft, ArrowUpRight, CalendarRange, ChartColumn, FileDown } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { reportHtml } from '../core/reportPdf';
import { ServiceIcon } from '../components/ServiceIcon';
import { matchService } from '../core/services';
import { savePdf } from '../db/savePdf';
import { FieldError } from '../components/FieldError';
import { Appear } from '../components/motion';
import { ProgressBar } from '../components/ProgressBar';
import { Card, PAGE_PADDING, Section, SubHeader } from '../components/ui';
import { formatEgp } from '../core/money';
import { change, periodRange, summarize, type PeriodChoice, type Report } from '../core/report';
import { CalendarPicker } from '../components/CalendarPicker';
import { useAccounts } from '../db/accounts';
import { getMovementsBetween, getSalaryStarts } from '../db/repo';
import { fonts, useTheme } from '../theme';

const range = (from: number, to: number) => {
  const a = new Date(from).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  const b = new Date(to).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  return a === b ? a : `${a} – ${b}`;
};

const chips: { kind: PeriodChoice['kind']; label: string }[] = [
  { kind: 'this-month', label: 'This month' },
  { kind: 'last-month', label: 'Last month' },
  { kind: 'today', label: 'Today' },
  { kind: 'custom', label: 'Pick dates' },
];

/** Where the money went in a month, today or any dates you pick, compared with the period before. */
export default function ReportScreen() {
  const theme = useTheme();
  const db = useSQLiteContext();
  const { names, colors } = useAccounts();
  const [starts, setStarts] = useState<number[] | null>(null);
  const [now, setNow] = useState<number | null>(null);
  const [choice, setChoice] = useState<PeriodChoice>({ kind: 'this-month' });
  // Picking dates: first the start, then the end.
  const [picking, setPicking] = useState<null | { step: 'from' } | { step: 'to'; from: string }>(null);
  const [data, setData] = useState<{ now: Report; before: Report | null } | null>(null);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [making, setMaking] = useState(false);
  const [pdfDone, setPdfDone] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      // "Now" is read when the page opens, not on every render.
      setNow(Date.now());
      getSalaryStarts(db).then(setStarts);
    }, [db]),
  );

  const period = starts && now !== null ? periodRange(choice, starts, now) : null;
  const month = period;
  const previous = period?.previous ?? null;

  useFocusEffect(
    useCallback(() => {
      if (!period) return setData(null);
      Promise.all([
        getMovementsBetween(db, period.from, period.to),
        previous ? getMovementsBetween(db, previous.from, previous.to) : Promise.resolve(null),
      ]).then(([now, before]) => setData({ now: summarize(now), before: before ? summarize(before) : null }));
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [db, period?.from, period?.to, previous?.from, previous?.to]),
  );

  if (!starts) return null;

  /** The report as a designed A4 PDF: share sheet on phones, print dialog ("Save as PDF") in a browser. */
  async function downloadPdf() {
    if (!data || !month) return;
    setPdfError(null);
    setPdfDone(null);
    setMaking(true);
    try {
      const html = reportHtml({
        period: range(month.from, month.to - 1),
        generatedOn: new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }),
        report: data.now,
        changePercent: data.before ? change(data.now.spent, data.before.spent) : null,
        names,
        colors,
      });
      const saved = await savePdf(html, `my-pocket-report-${new Date(month.from).toISOString().slice(0, 10)}.pdf`);
      setPdfDone(saved ? 'Saved' : null);
    } catch {
      setPdfError('Could not make the PDF. Try again.');
    } finally {
      setMaking(false);
    }
  }

  const diff = data?.before ? change(data.now.spent, data.before.spent) : null;
  const than =
    choice.kind === 'today' ? 'yesterday' : choice.kind === 'custom' ? 'the days before' : 'the month before';
  const maxAccount = Math.max(1, ...(data?.now.byAccount.map((a) => a.spent) ?? [1]));

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <SubHeader title="Report" subtitle={month ? range(month.from, month.to - 1) : 'Pick a period'} />
      <View style={styles.body}>
        {/* One bar, four equal parts: nothing to scroll. Dates is an icon; the range shows below. */}
        <View style={[styles.segments, { backgroundColor: theme.raised, borderColor: theme.line }]}>
          {chips.map((c) => {
            const selected = choice.kind === c.kind;
            return (
              <Pressable
                key={c.kind}
                onPress={() =>
                  c.kind === 'custom' ? setPicking({ step: 'from' }) : setChoice({ kind: c.kind } as PeriodChoice)
                }
                accessibilityRole="tab"
                accessibilityLabel={c.label}
                accessibilityState={{ selected }}
                style={[
                  styles.segment,
                  c.kind === 'custom' && styles.segmentIcon,
                  selected && { backgroundColor: theme.text },
                ]}
              >
                {c.kind === 'custom' ? (
                  <CalendarRange color={selected ? theme.background : theme.muted} size={18} />
                ) : (
                  <Text
                    style={[styles.segmentText, { color: selected ? theme.background : theme.muted }]}
                    numberOfLines={1}
                  >
                    {c.label}
                  </Text>
                )}
              </Pressable>
            );
          })}
        </View>
        {choice.kind === 'custom' && period && (
          <Pressable
            onPress={() => setPicking({ step: 'from' })}
            accessibilityRole="button"
            style={({ pressed }) => [styles.rangeRow, { opacity: pressed ? 0.6 : 1 }]}
          >
            <CalendarRange color={theme.muted} size={15} />
            <Text style={[styles.rangeText, { color: theme.text }]}>{range(period.from, period.to - 1)}</Text>
            <Text style={[styles.rangeChange, { color: theme.info }]}>Change</Text>
          </Pressable>
        )}

        {!month && (choice.kind === 'this-month' || choice.kind === 'last-month') && (
          <EmptyState
            Icon={ChartColumn}
            color={theme.info}
            title={choice.kind === 'last-month' ? 'No last month yet' : 'No report yet'}
            body={
              choice.kind === 'last-month'
                ? 'Last month appears after your second salary. Pick dates to see any days you like.'
                : 'Your report starts with your first salary. Add it, and every month gets its own report.'
            }
            action="I got my salary"
            onAction={() => router.push('/income?type=salary')}
          />
        )}

        {data && month && (
          <>
            <Appear index={0} style={styles.totals}>
              <View style={[styles.total, { backgroundColor: theme.card, borderColor: theme.line }]}>
                <ArrowUpRight color={theme.text} size={18} />
                <Text style={[styles.totalLabel, { color: theme.muted }]}>Spent</Text>
                <Text style={[styles.totalValue, { color: theme.text }]}>
                  {formatEgp(data.now.spent)}
                  <Text style={[styles.unit, { color: theme.muted }]}> EGP</Text>
                </Text>
                {diff !== null && (
                  <Text style={[styles.change, { color: diff > 0 ? theme.warning : theme.success }]}>
                    {diff > 0
                      ? `${diff}% more than ${than}`
                      : diff < 0
                        ? `${-diff}% less than ${than}`
                        : `Same as ${than}`}
                  </Text>
                )}
              </View>
              <View style={[styles.total, { backgroundColor: theme.card, borderColor: theme.line }]}>
                <ArrowDownLeft color={theme.success} size={18} />
                <Text style={[styles.totalLabel, { color: theme.muted }]}>Came in</Text>
                <Text style={[styles.totalValue, { color: theme.success }]}>
                  {formatEgp(data.now.income)}
                  <Text style={[styles.unit, { color: theme.muted }]}> EGP</Text>
                </Text>
              </View>
            </Appear>

            <Section title="By account" hint="What you spent from each one.">
              {data.now.byAccount.length === 0 ? (
                <Card plain>
                  <Text style={[styles.none, { color: theme.muted }]}>No spending yet.</Text>
                </Card>
              ) : (
                <Card>
                  {data.now.byAccount.map((a, i) => (
                    <Appear key={a.key} index={i + 1} style={styles.accountRow}>
                      <View style={styles.accountHead}>
                        <View style={[styles.dot, { backgroundColor: colors[a.key] }]} />
                        <Text style={[styles.accountName, { color: theme.text }]}>{names[a.key]}</Text>
                        <Text style={[styles.share, { color: theme.muted }]}>
                          {Math.round((a.spent / Math.max(1, data.now.spent)) * 100)}%
                        </Text>
                        <Text style={[styles.amount, { color: theme.text }]}>{formatEgp(a.spent)} EGP</Text>
                      </View>
                      <ProgressBar progress={a.spent / maxAccount} color={colors[a.key]} track={theme.line} />
                    </Appear>
                  ))}
                </Card>
              )}
            </Section>

            {data.now.topPlaces.length > 0 && (
              <Section title="Biggest spending" hint="Who you paid the most.">
                <Card>
                  {data.now.topPlaces.map((p, i) => (
                    <Appear key={p.name} index={i + 1} style={styles.placeRow}>
                      <ServiceIcon iconKey={matchService(p.name)} name={p.name} size={38} />
                      <View style={{ flex: 1, gap: 2 }}>
                        <Text style={[styles.placeName, { color: theme.text }]} numberOfLines={1}>
                          {p.name}
                        </Text>
                        <Text style={[styles.share, { color: theme.muted }]}>
                          {p.count} {p.count === 1 ? 'payment' : 'payments'}
                        </Text>
                      </View>
                      <Text style={[styles.amount, { color: theme.text }]}>{formatEgp(p.spent)} EGP</Text>
                    </Appear>
                  ))}
                </Card>
              </Section>
            )}

            <Pressable
              onPress={downloadPdf}
              disabled={making}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.pdfButton,
                { backgroundColor: theme.text, opacity: pressed || making ? 0.8 : 1 },
              ]}
            >
              <FileDown color={theme.background} size={18} />
              <Text style={[styles.pdfText, { color: theme.background }]}>
                {making
                  ? 'Making your PDF…'
                  : Platform.OS !== 'web'
                    ? 'Open PDF'
                    : pdfDone
                      ? 'Saved · download again'
                      : 'Download PDF'}
              </Text>
            </Pressable>
            <FieldError message={pdfError} />
          </>
        )}
      </View>
      <CalendarPicker
        visible={picking !== null}
        title={picking?.step === 'to' ? 'To (pick the same day for one day)' : 'From'}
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
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  pdfButton: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 16,
    paddingVertical: 16,
    marginTop: 24,
  },
  pdfText: { fontFamily: fonts.bold, fontSize: 16 },
  page: { paddingBottom: 40 },
  body: { paddingHorizontal: PAGE_PADDING, gap: 4 },
  segments: { flexDirection: 'row', borderWidth: 1, borderRadius: 14, padding: 3, gap: 3, marginTop: 8 },
  segment: { flex: 1, alignItems: 'center', justifyContent: 'center', borderRadius: 11, paddingVertical: 9 },
  segmentIcon: { flex: 0, width: 48 },
  segmentText: { fontFamily: fonts.medium, fontSize: 13 },
  rangeRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12 },
  rangeText: { flex: 1, fontFamily: fonts.medium, fontSize: 14 },
  rangeChange: { fontFamily: fonts.medium, fontSize: 13.5 },
  totals: { flexDirection: 'row', gap: 10, marginTop: 16 },
  total: { flex: 1, borderWidth: 1, borderRadius: 18, padding: 14, gap: 4 },
  totalLabel: { fontFamily: fonts.medium, fontSize: 13, marginTop: 4 },
  totalValue: { fontFamily: fonts.bold, fontSize: 24 },
  change: { fontFamily: fonts.medium, fontSize: 12 },
  none: { fontFamily: fonts.regular, fontSize: 14 },
  accountRow: { paddingVertical: 12, gap: 8 },
  accountHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  accountName: { flex: 1, fontFamily: fonts.medium, fontSize: 15 },
  share: { fontFamily: fonts.regular, fontSize: 12.5 },
  amount: { fontFamily: fonts.bold, fontSize: 15 },
  placeRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  placeName: { fontFamily: fonts.medium, fontSize: 15 },
  unit: { fontFamily: fonts.medium, fontSize: 13 },
});
