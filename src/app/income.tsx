import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { BriefcaseBusiness, Coins, X, type LucideIcon } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useKeyboardScroll } from '../components/useKeyboardScroll';
import { useBottomInset } from '../components/useBottomInset';
import { FieldError } from '../components/FieldError';
import { ModeSwitch } from '../components/ModeSwitch';
import { Appear } from '../components/motion';
import { amountStyle, Card } from '../components/ui';
import { fixedTotal, splitIncome, type AccountKey, type Plan } from '../core/budget';
import { formatEgp } from '../core/money';
import { checkAmount, checkName } from '../core/validation';
import { useAccounts } from '../db/accounts';
import { getPlan, ignoreReview, markExpectedReceived, recordExtra, recordSalary } from '../db/repo';
import { fonts, useTheme } from '../theme';

type Kind = 'salary' | 'extra';
const kinds: { kind: Kind; label: string; hint: string; Icon: LucideIcon }[] = [
  { kind: 'salary', label: 'Salary', hint: 'Starts a new month', Icon: BriefcaseBusiness },
  { kind: 'extra', label: 'Extra money', hint: 'Freelance, bonus, gift', Icon: Coins },
];

/** Record money coming in, with a live preview of where it goes. */
export default function Income() {
  const theme = useTheme();
  const keyboard = useKeyboardScroll();
  const insets = useSafeAreaInsets();
  const bottomInset = useBottomInset();
  const db = useSQLiteContext();
  const { names, colors } = useAccounts();
  // From an expected payment: ?type=extra&amount=9500&from=Scori&expected=3
  const params = useLocalSearchParams<{
    type?: string;
    amount?: string;
    from?: string;
    expected?: string;
    review?: string;
  }>();
  const [kind, setKind] = useState<Kind>(params.type === 'extra' ? 'extra' : 'salary');
  const [amountText, setAmountText] = useState(params.amount ?? '');
  const [from, setFrom] = useState(params.from ?? '');
  const [plan, setPlan] = useState<Plan | null>(null);
  // null: split it; otherwise all of it goes to this account.
  const [to, setTo] = useState<AccountKey | null>(null);

  useEffect(() => {
    // The salary changes month to month, so the field starts empty.
    getPlan(db).then(setPlan);
  }, [db]);

  const amountCheck = checkAmount(amountText);
  const amount = amountCheck.ok ? amountCheck.value : null;
  const fromCheck = checkName(from, 'Source', { optional: true });
  const canSave = amount !== null && fromCheck.ok && plan !== null;

  const preview: Partial<Record<AccountKey, number>> =
    plan && amount !== null ? splitIncome(kind, amount, plan, to) : {};
  // A split salary below the fixed amounts: say which fixed accounts got less than usual.
  const short = plan && amount !== null && kind === 'salary' && !to ? fixedTotal(plan) - amount : 0;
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
    if (!canSave || amount === null || !fromCheck.ok) return;
    if (kind === 'salary') await recordSalary(db, amount, null, undefined, fromCheck.value, to);
    else await recordExtra(db, amount, null, undefined, fromCheck.value, to);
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

        <Appear index={0} style={styles.amountBlock}>
          <View style={styles.amountRow}>
            <Text style={[styles.plus, { color: theme.success }]}>+</Text>
            <TextInput
              onFocus={keyboard.onFocus}
              value={amountText}
              onChangeText={setAmountText}
              placeholder="0"
              placeholderTextColor={theme.muted}
              keyboardType="decimal-pad"
              autoFocus={params.type === 'extra' && !params.amount}
              style={[styles.amountInput, { color: theme.text, ...amountStyle(amountText, 52) }]}
              accessibilityLabel="Amount received in EGP"
            />
            <Text style={[styles.currency, { color: theme.muted }]}>EGP</Text>
          </View>
          <FieldError message={amountCheck.ok ? null : amountCheck.error} />
        </Appear>

        <Appear index={1} style={{ gap: 10 }}>
          <Text style={[styles.label, { color: theme.muted }]}>What is it</Text>
          {/* Two tiles side by side; the chosen one is green. */}
          <View style={styles.tiles}>
            {kinds.map(({ kind: k, label, hint, Icon }) => {
              const selected = k === kind;
              return (
                <Pressable
                  key={k}
                  onPress={() => setKind(k)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                  accessibilityLabel={`${label}: ${hint}`}
                  style={({ pressed }) => [
                    styles.tile,
                    {
                      backgroundColor: selected ? theme.raised : theme.card,
                      borderColor: selected ? theme.success : theme.line,
                      transform: [{ scale: pressed ? 0.98 : 1 }],
                    },
                  ]}
                >
                  <View style={[styles.icon, { backgroundColor: selected ? theme.success : theme.raised }]}>
                    <Icon color={selected ? theme.background : theme.muted} size={20} />
                  </View>
                  <Text style={[styles.kindTitle, { color: theme.text }]}>{label}</Text>
                  <Text style={[styles.kindHint, { color: theme.muted }]}>{hint}</Text>
                </Pressable>
              );
            })}
          </View>
        </Appear>

        <Appear index={2} style={{ gap: 10 }}>
          <Text style={[styles.label, { color: theme.muted }]}>Goes to</Text>
          <View style={styles.chips}>
            {([null, ...(Object.keys(names) as AccountKey[])] as (AccountKey | null)[]).map((key) => {
              const selected = key === to;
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

        <Appear index={3} style={{ gap: 10 }}>
          <Text style={[styles.label, { color: theme.muted }]}>From (optional)</Text>
          <TextInput
            onFocus={keyboard.onFocus}
            value={from}
            onChangeText={setFrom}
            placeholder={kind === 'salary' ? 'e.g. Company name' : 'e.g. Scori'}
            placeholderTextColor={theme.muted}
            style={[styles.input, { color: theme.text, backgroundColor: theme.card, borderColor: theme.line }]}
            maxLength={60}
            accessibilityLabel="Where the money came from"
          />
          <FieldError message={fromCheck.ok ? null : fromCheck.error} />
        </Appear>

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
              ? `Add ${formatEgp(amount)} EGP ${kind === 'salary' ? 'salary' : 'extra money'}${to ? ` to ${names[to]}` : ''}`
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
  tiles: { flexDirection: 'row', gap: 10 },
  tile: { flex: 1, borderWidth: 1.5, borderRadius: 16, padding: 14, gap: 4 },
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
  icon: { width: 38, height: 38, borderRadius: 11, alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  kindTitle: { fontFamily: fonts.medium, fontSize: 15 },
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
