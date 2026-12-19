import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import {
  Award,
  BriefcaseBusiness,
  Gift,
  HandCoins,
  Laptop,
  ReceiptText,
  UserRoundCheck,
  X,
  type LucideIcon,
} from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { checkDebtPayment, debtLeft, type Debt } from '../core/debts';
import { incomeTypeOrder, incomeTypes, type IncomeType } from '../core/incomeTypes';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { AmountCard } from '../components/AmountCard';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useKeyboardScroll } from '../components/useKeyboardScroll';
import { useBottomInset } from '../components/useBottomInset';
import { FieldError } from '../components/FieldError';
import { ModeSwitch } from '../components/ModeSwitch';
import { Appear } from '../components/motion';
import { Card } from '../components/ui';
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
import { fonts, useTheme } from '../theme';

// Each icon shows what the money is: a job, side work on a laptop, a reward, a present, a receipt
// paid back, money handed to you, and a person who has settled up.
const icons: Record<IncomeType, LucideIcon> = {
  salary: BriefcaseBusiness,
  freelance: Laptop,
  bonus: Award,
  gift: Gift,
  refund: ReceiptText,
  borrowed: HandCoins,
  payback: UserRoundCheck,
};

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
  // Refunds, borrowed money and debts paid back always go to one account.
  const target = info.destination === 'account' ? (to ?? 'daily') : to;

  useEffect(() => {
    // The salary changes month to month, so the field starts empty.
    getPlan(db).then(setPlan);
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
  const fromCheck = checkName(from, type === 'borrowed' ? 'Who lent you' : 'Source', { optional: type !== 'borrowed' });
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
            accessibilityLabel="Close"
            hitSlop={10}
            style={({ pressed }) => [styles.close, { backgroundColor: theme.raised, opacity: pressed ? 0.7 : 1 }]}
          >
            <X color={theme.muted} size={18} strokeWidth={2.2} />
          </Pressable>
        </View>

        <Appear index={0}>
          <AmountCard
            label="Money in"
            tone="in"
            value={amountText}
            onChangeText={setAmountText}
            onFocus={keyboard.onFocus}
            autoFocus={params.type === 'extra' && !params.amount}
            error={amountCheck.ok ? null : amountCheck.error}
          />
        </Appear>

        <Appear index={1} style={{ gap: 10 }}>
          <Text style={[styles.label, { color: theme.muted }]}>What is it</Text>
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
                  accessibilityLabel={`${incomeTypes[t].label}: ${incomeTypes[t].hint}`}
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
                    {incomeTypes[t].label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <Text style={[styles.kindHint, { color: theme.muted }]}>{info.hint}</Text>
        </Appear>

        {type === 'payback' && (
          <Appear index={2} style={{ gap: 10 }}>
            <Text style={[styles.label, { color: theme.muted }]}>Who paid you back</Text>
            {owed.length === 0 ? (
              <Text style={[styles.kindHint, { color: theme.muted }]}>
                No one owes you money. Add it first from Debts on Home.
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
          <Text style={[styles.label, { color: theme.muted }]}>Goes to</Text>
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
                  accessibilityLabel={key ? `All to ${names[key]}` : 'Split it across your accounts'}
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
                    {key ? names[key] : 'Split it'}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </Appear>

        {type !== 'payback' && (
        <Appear index={3} style={{ gap: 10 }}>
          <Text style={[styles.label, { color: theme.muted }]}>
            {type === 'borrowed' ? 'Who lent you' : 'From (optional)'}
          </Text>
          <TextInput
            onFocus={keyboard.onFocus}
            value={from}
            onChangeText={setFrom}
            placeholder={type === 'salary' ? 'e.g. Company name' : type === 'borrowed' ? 'e.g. Ahmed' : 'e.g. Scori'}
            placeholderTextColor={theme.muted}
            style={[styles.input, { color: theme.text, backgroundColor: theme.card, borderColor: theme.line }]}
            maxLength={60}
            accessibilityLabel="Where the money came from"
          />
          <FieldError message={fromCheck.ok ? null : fromCheck.error} />
        </Appear>
        )}

        {parts.length > 0 && (
          <Appear index={4} style={{ gap: 10 }}>
            <Text style={[styles.label, { color: theme.muted }]}>Where it goes</Text>
            <Card>
              {parts.map(([key, value]) => (
                <View key={key} style={styles.partRow}>
                  <View style={[styles.dot, { backgroundColor: colors[key] }]} />
                  <Text style={[styles.partName, { color: theme.text }]}>{names[key]}</Text>
                  <Text style={[styles.partShare, { color: theme.muted }]}>{Math.round((value / amount!) * 100)}%</Text>
                  <Text style={[styles.partValue, { color: theme.text }]}>+{formatEgp(value)}</Text>
                </View>
              ))}
            </Card>
            {short > 0 && (
              <Text style={[styles.label, { color: theme.warning }]}>
                {formatEgp(short)} EGP short of your fixed amounts, so {cut.map((k) => names[k]).join(' and ')}{' '}
                {cut.length > 1 ? 'get' : 'gets'} less and the shares get nothing.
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
              ? `Add ${formatEgp(amount)} EGP ${info.label.toLowerCase()}${target ? ` to ${names[target]}` : ''}`
              : amountText.trim()
                ? 'Check the amount'
                : 'Enter an amount'}
          </Text>
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  sheet: { flex: 1 },
  content: { padding: 24, gap: 22 },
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
  footer: { paddingHorizontal: 24, paddingTop: 12, borderTopWidth: 1 },
  button: { borderRadius: 16, paddingVertical: 16, alignItems: 'center' },
  buttonText: { fontFamily: fonts.bold, fontSize: 16 },
});
