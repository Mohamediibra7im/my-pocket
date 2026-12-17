import { router, useFocusEffect } from 'expo-router';
import { EmptyState } from '../components/EmptyState';
import { useSQLiteContext } from 'expo-sqlite';
import { ArrowDownLeft, ArrowUpRight, ChartColumn, FileDown } from 'lucide-react-native';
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
import { change, summarize, type Report } from '../core/report';
import { useAccounts } from '../db/accounts';
import { getMovementsBetween, getSalaryStarts } from '../db/repo';
import { fonts, useTheme } from '../theme';

type Month = { label: string; from: number; to: number };

const range = (from: number, to: number) =>
  `${new Date(from).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} – ${new Date(to).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}`;

/** Where the money went this month (salary to now) or last month, compared with the month before. */
export default function ReportScreen() {
  const theme = useTheme();
  const db = useSQLiteContext();
  const { names, colors } = useAccounts();
  const [months, setMonths] = useState<Month[] | null>(null);
  const [which, setWhich] = useState(0);
  const [data, setData] = useState<{ now: Report; before: Report | null } | null>(null);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [making, setMaking] = useState(false);
  const [pdfDone, setPdfDone] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      getSalaryStarts(db).then((starts) => {
        const m: Month[] = starts.slice(0, 3).map((from, i) => ({
          label: i === 0 ? 'This month' : i === 1 ? 'Last month' : 'Before',
          from,
          to: i === 0 ? Date.now() + 1 : starts[i - 1],
        }));
        setMonths(m);
      });
    }, [db]),
  );

  const month = months?.[which];
  const previous = months?.[which + 1];

  useFocusEffect(
    useCallback(() => {
      if (!month) return;
      Promise.all([
        getMovementsBetween(db, month.from, month.to),
        previous ? getMovementsBetween(db, previous.from, previous.to) : Promise.resolve(null),
      ]).then(([now, before]) => setData({ now: summarize(now), before: before ? summarize(before) : null }));
    }, [db, month, previous]),
  );

  if (!months) return null;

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

  const tabs = months.slice(0, 2);
  const diff = data?.before ? change(data.now.spent, data.before.spent) : null;
  const maxAccount = Math.max(1, ...(data?.now.byAccount.map((a) => a.spent) ?? [1]));

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <SubHeader title="Report" subtitle={month ? range(month.from, month.to - 1) : 'Starts with your first salary'} />
      <View style={styles.body}>
        {tabs.length > 1 && (
          <View style={[styles.switch, { backgroundColor: theme.raised, borderColor: theme.line }]}>
            {tabs.map((m, i) => (
              <Pressable
                key={m.label}
                onPress={() => setWhich(i)}
                accessibilityRole="tab"
                accessibilityState={{ selected: i === which }}
                style={[styles.switchItem, i === which && { backgroundColor: theme.text }]}
              >
                <Text style={[styles.switchText, { color: i === which ? theme.background : theme.muted }]}>
                  {m.label}
                </Text>
              </Pressable>
            ))}
          </View>
        )}

        {!month && (
          <EmptyState
            Icon={ChartColumn}
            color={theme.info}
            title="No report yet"
            body="Your report starts with your first salary. Add it, and every month gets its own report."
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
                    {diff > 0 ? `${diff}% more` : diff < 0 ? `${-diff}% less` : 'Same'} than before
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
  switch: {
    flexDirection: 'row',
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderRadius: 12,
    padding: 3,
    gap: 3,
    marginTop: 8,
  },
  switchItem: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 9 },
  switchText: { fontFamily: fonts.medium, fontSize: 13 },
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
