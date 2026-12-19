import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { X } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { checkDebtPayment, debtLeft, type Debt } from '../core/debts';
import { incomeTypeOrder, incomeTypes, type IncomeType } from '../core/incomeTypes';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { incomeIcons } from '../components/incomeIcons';
import { AmountCard } from '../components/AmountCard';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useKeyboardScroll } from '../components/useKeyboardScroll';
import { useBottomInset } from '../components/useBottomInset';
import { FieldError } from '../components/FieldError';
import { ModeSwitch } from '../components/ModeSwitch';
import { Appear } from '../components/motion';
import { Card, SPACE } from '../components/ui';
import { fixedTotal, splitIncome, type AccountKey, type Plan } from '../core/budget';
import { formatEgp } from '../core/money';
import { checkAmount, checkName } from '../core/validation';
import { useAccounts } from '../db/accounts';
import {
  addDebt,
  getDebts,
  getPlan,
  ignoreReview,
  markExpectedReceived,
  payDebt,
  recordExtra,
  recordSalary,
} from '../db/repo';
import { getPayType, type PayType } from '../db/flags';
import { fonts, useTheme } from '../theme';
import { defineStrings } from '../i18n/lang';
import { common, withCurrency } from '../i18n/common';

const s = defineStrings({
  en: {
    moneyIn: 'Money in',
    mainIncome: 'Main income',
    whatIsIt: 'What is it',
    whoPaidBack: 'Who paid you back',
    noOneOwes: 'No one owes you money. Add it first from Debts on Home.',
    goesTo: 'Goes to',
    allTo: (account: string) => `All to ${account}`,
    splitLabel: 'Split it across your accounts',
    split: 'Split it',
    whoLent: 'Who lent you',
    source: 'Source',
    noteOptional: 'Note (optional)',
    fromOptional: 'From (optional)',
    egSalary: 'e.g. Company name',
    egBorrowed: 'e.g. Ahmed',
    egOpening: 'e.g. Cash at home',
    egOther: 'e.g. A client',
    fromLabel: 'Where the money came from',
    whereItGoes: 'Where it goes',
    percent: (n: number) => `${n}%`,
    short: (amount: string, accounts: string[]) =>
      `${amount} short of your fixed amounts, so ${accounts.join(' and ')} ${accounts.length > 1 ? 'get' : 'gets'} less and the shares get nothing.`,
    add: (amount: string, label: string, to: string | null) =>
      `Add ${amount} ${label.toLowerCase()}${to ? ` to ${to}` : ''}`,
    checkAmount: 'Check the amount',
    enterAmount: 'Enter an amount',
  },
  ar: {
    moneyIn: 'أموال واردة',
    mainIncome: 'الدخل الأساسي',
    whatIsIt: 'ما نوعها',
    whoPaidBack: 'من ردّ لك المال',
    noOneOwes: 'لا أحد مدين لك. أضف الدَّين أولًا من الديون في الرئيسية.',
    goesTo: 'تذهب إلى',
    allTo: (account: string) => `كلها إلى ${account}`,
    splitLabel: 'قسّمها على حساباتك',
    split: 'قسّمها',
    whoLent: 'من أقرضك',
    source: 'المصدر',
    noteOptional: 'ملاحظة (اختياري)',
    fromOptional: 'من (اختياري)',
    egSalary: 'مثال: اسم الشركة',
    egBorrowed: 'مثال: أحمد',
    egOpening: 'مثال: نقدي في البيت',
    egOther: 'مثال: اسم العميل',
    fromLabel: 'مصدر المال',
    whereItGoes: 'أين تذهب',
    percent: (n: number) => `${n}٪`,
    short: (amount: string, accounts: string[]) =>
      `ينقص ${amount} عن مبالغك الثابتة، لذا ${accounts.length > 1 ? 'تحصل' : 'يحصل'} ${accounts.join(' و')} على أقل، والنسب لا تحصل على شيء.`,
    add: (amount: string, label: string, to: string | null) => `إضافة ${amount} ${label}${to ? ` إلى ${to}` : ''}`,
    checkAmount: 'راجع المبلغ',
    enterAmount: 'أدخل المبلغ',
  },
});

const icons = incomeIcons;

/** "?type=" from other screens: an income type, or the old "extra" (expected money, a bank message). */
const typeFromParam = (p?: string): IncomeType =>
  p && p in incomeTypes ? (p as IncomeType) : p === 'extra' ? 'freelance' : 'salary';

/** Record money coming in, with a live preview of where it goes. */
export default function Income() {
  const theme = useTheme();
  const keyboard = useKeyboardScroll();
  const insets = useSafeAreaInsets();
  const bottomInset = useBottomInset();
  const db = useSQLiteContext();
  const { names, colors, keys } = useAccounts();
  // From an expected payment: ?type=extra&amount=9500&from=Scori&expected=3
  const params = useLocalSearchParams<{
    type?: string;
    amount?: string;
    from?: string;
    expected?: string;
    review?: string;
  }>();
  const [type, setType] = useState<IncomeType>(typeFromParam(params.type));
  const info = incomeTypes[type];
  const kind = info.kind;
  // Paid back: which of the debts owed to you.
  const [owed, setOwed] = useState<Debt[]>([]);
  const [debtId, setDebtId] = useState<number | null>(null);
  const debt = owed.find((d) => d.id === debtId) ?? null;
  const [amountText, setAmountText] = useState(params.amount ?? '');
  const [from, setFrom] = useState(params.from ?? '');
  const [plan, setPlan] = useState<Plan | null>(null);
  // null: split it; otherwise all of it goes to this account.
  const [to, setTo] = useState<AccountKey | null>(null);
  // When pay varies, "Salary" is just the month's main income (it still starts the month).
  const [pay, setPay] = useState<PayType>('salary');
  const labelOf = (t: IncomeType) => (t === 'salary' && pay === 'varies' ? s.mainIncome : incomeTypes[t].label);
  // Refunds, borrowed money and debts paid back always go to one account.
  const target = info.destination === 'account' ? (to ?? 'daily') : to;

  useEffect(() => {
    // The salary changes month to month, so the field starts empty.
    getPlan(db).then(setPlan);
    getPayType().then(setPay);
    getDebts(db).then((all) => setOwed(all.filter((d) => d.direction === 'owed' && debtLeft(d) > 0)));
  }, [db]);

  function pickType(next: IncomeType) {
    if (Platform.OS !== 'web') Haptics.selectionAsync();
    setType(next);
    if (incomeTypes[next].destination === 'split' && incomeTypes[type].destination === 'account') setTo(null);
  }

  const amountCheck = checkAmount(amountText);
  const amount = amountCheck.ok ? amountCheck.value : null;
  // Borrowed: who lent it is the debt's name, so it's needed.
  const fromCheck = checkName(from, type === 'borrowed' ? s.whoLent : s.source, { optional: type !== 'borrowed' });
  const debtError =
    type !== 'payback' ? null : !debt ? null : amount !== null ? checkDebtPayment(amount, debt) : null;
  const canSave =
    amount !== null &&
    plan !== null &&
    (type === 'payback' ? debt !== null && debtError === null : fromCheck.ok && !(type === 'borrowed' && !fromCheck.value));

  const preview: Partial<Record<AccountKey, number>> =
    plan && amount !== null ? splitIncome(kind, amount, plan, target) : {};
  // A split salary below the fixed amounts: say which fixed accounts got less than usual.
  const short = plan && amount !== null && kind === 'salary' && !target ? fixedTotal(plan) - amount : 0;
  const cut =
    plan && short > 0
      ? (Object.keys(plan.amounts) as AccountKey[]).filter(
          (k) => !(k in plan.shares) && (preview[k] ?? 0) < plan.amounts[k],
        )
      : [];
  const parts = (Object.entries(preview) as [AccountKey, number][])
    .filter(([, v]) => v > 0)
    .sort((a, b) => b[1] - a[1]);

  function close() {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  }

  async function save() {
    if (!canSave || amount === null) return;
    if (type === 'payback') {
      if (!debt || !target) return;
      await payDebt(db, debt, amount, target);
    } else {
      if (!fromCheck.ok) return;
      if (type === 'salary') await recordSalary(db, amount, null, undefined, fromCheck.value, target);
      else await recordExtra(db, amount, null, undefined, fromCheck.value, target, type);
      // Borrowed money is now a debt you owe.
      if (type === 'borrowed' && fromCheck.value) {
        await addDebt(db, { name: fromCheck.value, direction: 'owe', total: amount, dueOn: null, note: null });
      }
    }
    if (params.expected) await markExpectedReceived(db, Number(params.expected));
    // Recorded from a bank message: it's now real money in, so the message leaves the review list.
    if (params.review) await ignoreReview(db, Number(params.review));
    if (Platform.OS !== 'web') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    close();
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={[styles.sheet, { backgroundColor: theme.background, paddingTop: insets.top }]}
    >
      <ScrollView {...keyboard.scrollProps} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.header}>
          <ModeSwitch mode="income" />
          <Pressable
            onPress={close}
            accessibilityRole="button"
            accessibilityLabel={common.close}
            hitSlop={10}
            style={({ pressed }) => [styles.close, { backgroundColor: theme.raised, opacity: pressed ? 0.7 : 1 }]}
          >
            <X color={theme.muted} size={18} strokeWidth={2.2} />
          </Pressable>
        </View>

        <Appear index={0}>
          <AmountCard
            label={s.moneyIn}
            tone="in"
            value={amountText}
            onChangeText={setAmountText}
            onFocus={keyboard.onFocus}
            autoFocus={params.type === 'extra' && !params.amount}
            error={amountCheck.ok ? null : amountCheck.error}
          />
        </Appear>

        <Appear index={1} style={{ gap: 10 }}>
          <Text style={[styles.label, { color: theme.muted }]}>{s.whatIsIt}</Text>
          {/* Four to a row; the chosen one is green, and its hint shows under the grid. */}
          <View style={styles.tiles}>
            {incomeTypeOrder.map((t) => {
              const selected = t === type;
              const Icon = icons[t];
              return (
                <Pressable
                  key={t}
                  onPress={() => pickType(t)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                  accessibilityLabel={`${labelOf(t)}: ${incomeTypes[t].hint}`}
                  style={({ pressed }) => [
                    styles.tile,
                    {
                      backgroundColor: selected ? theme.raised : theme.card,
                      borderColor: selected ? theme.success : theme.line,
                      transform: [{ scale: pressed ? 0.97 : 1 }],
                    },
                  ]}
                >
                  <View style={[styles.icon, { backgroundColor: selected ? theme.success : theme.raised }]}>
                    <Icon color={selected ? theme.background : theme.muted} size={18} />
                  </View>
                  <Text style={[styles.kindTitle, { color: theme.text }]} numberOfLines={1}>
                    {labelOf(t)}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <Text style={[styles.kindHint, { color: theme.muted }]}>{info.hint}</Text>
        </Appear>

        {type === 'payback' && (
          <Appear index={2} style={{ gap: 10 }}>
            <Text style={[styles.label, { color: theme.muted }]}>{s.whoPaidBack}</Text>
            {owed.length === 0 ? (
              <Text style={[styles.kindHint, { color: theme.muted }]}>
                {s.noOneOwes}
              </Text>
            ) : (
              <View style={styles.chips}>
                {owed.map((d) => {
                  const selected = d.id === debtId;
                  return (
                    <Pressable
                      key={d.id}
                      onPress={() => setDebtId(d.id)}
                      accessibilityRole="radio"
                      accessibilityState={{ selected }}
                      style={[
                        styles.chip,
                        {
                          borderColor: selected ? theme.success : theme.line,
                          backgroundColor: selected ? theme.success : theme.card,
                        },
                      ]}
                    >
                      <Text style={[styles.chipText, { color: selected ? theme.background : theme.text }]}>
                        {d.name} · {formatEgp(debtLeft(d))}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            )}
            <FieldError message={debtError} />
          </Appear>
        )}

        <Appear index={2} style={{ gap: 10 }}>
          <Text style={[styles.label, { color: theme.muted }]}>{s.goesTo}</Text>
          <View style={styles.chips}>
            {[...(info.destination === 'split' ? [null] : []), ...keys].map((key) => {
              const selected = key === target;
              const color = key ? colors[key] : theme.success;
              return (
                <Pressable
                  key={key ?? 'split'}
                  onPress={() => {
                    if (Platform.OS !== 'web') Haptics.selectionAsync();
                    setTo(key);
                  }}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                  accessibilityLabel={key ? s.allTo(names[key]) : s.splitLabel}
                  style={({ pressed }) => [
                    styles.chip,
                    {
                      borderColor: selected ? color : theme.line,
                      backgroundColor: selected ? color : theme.card,
                      transform: [{ scale: pressed ? 0.95 : 1 }],
                    },
                  ]}
                >
                  {!selected && key && <View style={[styles.chipDot, { backgroundColor: color }]} />}
                  <Text style={[styles.chipText, { color: selected ? theme.background : theme.text }]}>
                    {key ? names[key] : s.split}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </Appear>

        {type !== 'payback' && (
        <Appear index={3} style={{ gap: 10 }}>
          <Text style={[styles.label, { color: theme.muted }]}>
            {type === 'borrowed' ? s.whoLent : type === 'opening' ? s.noteOptional : s.fromOptional}
          </Text>
          <TextInput
            onFocus={keyboard.onFocus}
            value={from}
            onChangeText={setFrom}
            placeholder={
              type === 'salary'
                ? s.egSalary
                : type === 'borrowed'
                  ? s.egBorrowed
                  : type === 'opening'
                    ? s.egOpening
                    : s.egOther
            }
            placeholderTextColor={theme.muted}
            style={[styles.input, { color: theme.text, backgroundColor: theme.card, borderColor: theme.line }]}
            maxLength={60}
            accessibilityLabel={s.fromLabel}
          />
          <FieldError message={fromCheck.ok ? null : fromCheck.error} />
        </Appear>
        )}

        {parts.length > 0 && (
          <Appear index={4} style={{ gap: 10 }}>
            <Text style={[styles.label, { color: theme.muted }]}>{s.whereItGoes}</Text>
            <Card>
              {parts.map(([key, value]) => (
                <View key={key} style={styles.partRow}>
                  <View style={[styles.dot, { backgroundColor: colors[key] }]} />
                  <Text style={[styles.partName, { color: theme.text }]}>{names[key]}</Text>
                  <Text style={[styles.partShare, { color: theme.muted }]}>{s.percent(Math.round((value / amount!) * 100))}</Text>
                  <Text style={[styles.partValue, { color: theme.text }]}>+{formatEgp(value)}</Text>
                </View>
              ))}
            </Card>
            {short > 0 && (
              <Text style={[styles.label, { color: theme.warning }]}>
                {s.short(withCurrency(formatEgp(short)), cut.map((k) => names[k]))}
              </Text>
            )}
          </Appear>
        )}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: Math.max(bottomInset, 16), borderTopColor: theme.line }]}>
        <Pressable
          onPress={save}
          disabled={!canSave}
          accessibilityRole="button"
          style={({ pressed }) => [
            styles.button,
            { backgroundColor: canSave ? theme.success : theme.raised, transform: [{ scale: pressed ? 0.98 : 1 }] },
          ]}
        >
          <Text style={[styles.buttonText, { color: canSave ? theme.background : theme.muted }]}>
            {canSave && amount !== null
              ? s.add(withCurrency(formatEgp(amount)), labelOf(type), target ? names[target] : null)
              : amountText.trim()
                ? s.checkAmount
                : s.enterAmount}
          </Text>
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  sheet: { flex: 1 },
  content: { padding: SPACE.page, gap: SPACE.block },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  close: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  amountBlock: { alignItems: 'center', gap: 8, paddingVertical: 8 },
  amountRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'center', gap: 6 },
  plus: { fontFamily: fonts.bold, fontSize: 40 },
  amountInput: { fontFamily: fonts.bold, fontSize: 52, padding: 0, textAlign: 'center' },
  currency: { fontFamily: fonts.medium, fontSize: 18 },
  label: { fontFamily: fonts.medium, fontSize: 13 },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  // Four per row: (100% - 3 gaps) / 4.
  tile: { width: '23.2%', borderWidth: 1.5, borderRadius: 14, paddingVertical: 12, alignItems: 'center', gap: 6 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  chipDot: { width: 7, height: 7, borderRadius: 4 },
  chipText: { fontFamily: fonts.medium, fontSize: 14 },
  icon: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  kindTitle: { fontFamily: fonts.medium, fontSize: 13 },
  kindHint: { fontFamily: fonts.regular, fontSize: 12.5, lineHeight: 17 },
  input: {
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 13,
    fontFamily: fonts.regular,
    fontSize: 15,
  },
  partRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 46 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  partName: { flex: 1, fontFamily: fonts.medium, fontSize: 14 },
  partShare: { fontFamily: fonts.medium, fontSize: 12, width: 40, textAlign: 'right' },
  partValue: { fontFamily: fonts.bold, fontSize: 14, minWidth: 72, textAlign: 'right' },
  footer: { paddingHorizontal: SPACE.page, paddingTop: 12, borderTopWidth: 1 },
  button: { borderRadius: 16, paddingVertical: 16, alignItems: 'center' },
  buttonText: { fontFamily: fonts.bold, fontSize: 16 },
});
