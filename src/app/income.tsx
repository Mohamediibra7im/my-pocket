import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { Briefcase, Sparkles, X, type LucideIcon } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FieldError } from '../components/FieldError';
import { ModeSwitch } from '../components/ModeSwitch';
import { Appear } from '../components/motion';
import { amountWidth, Card } from '../components/ui';
import { baseSalary, splitExtra, splitSalary, type AccountKey, type ExtraKey, type Plan } from '../core/budget';
import { formatEgp } from '../core/money';
import { checkAmount, checkName } from '../core/validation';
import { useAccounts } from '../db/accounts';
import { getPlan, recordExtra, recordSalary } from '../db/repo';
import { fonts, useTheme } from '../theme';

type Kind = 'salary' | 'extra';
const kinds: { kind: Kind; label: string; hint: string; Icon: LucideIcon }[] = [
  { kind: 'salary', label: 'Salary', hint: 'Starts a new month and fills every account', Icon: Briefcase },
  {
    kind: 'extra',
    label: 'Extra money',
    hint: 'Freelance, bonus or a gift, split by your percentages',
    Icon: Sparkles,
  },
];

/** Record money coming in, with a live preview of where it goes. */
export default function Income() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const db = useSQLiteContext();
  const { names, colors } = useAccounts();
  const params = useLocalSearchParams<{ type?: string }>();
  const [kind, setKind] = useState<Kind>(params.type === 'extra' ? 'extra' : 'salary');
  const [amountText, setAmountText] = useState('');
  const [from, setFrom] = useState('');
  const [plan, setPlan] = useState<Plan | null>(null);

  useEffect(() => {
    getPlan(db).then((p) => {
      setPlan(p);
      // Salary starts filled with your usual amount.
      if (params.type !== 'extra') setAmountText(String(baseSalary(p) / 100));
    });
  }, [db, params.type]);

  const amountCheck = checkAmount(amountText);
  const amount = amountCheck.ok ? amountCheck.value : null;
  const fromCheck = checkName(from, 'Source', { optional: true });
  const canSave = amount !== null && fromCheck.ok && plan !== null;

  const preview: Partial<Record<AccountKey, number>> =
    plan && amount !== null
      ? kind === 'salary'
        ? splitSalary(amount, plan)
        : splitExtra(amount, plan.extraPercents as Record<ExtraKey, number>)
      : {};
  const parts = (Object.entries(preview) as [AccountKey, number][]).filter(([, v]) => v > 0);

  function close() {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  }

  async function save() {
    if (!canSave || amount === null || !fromCheck.ok) return;
    if (kind === 'salary') await recordSalary(db, amount, null, Date.now(), fromCheck.value);
    else await recordExtra(db, amount, null, Date.now(), fromCheck.value);
    if (Platform.OS !== 'web') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    close();
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={[styles.sheet, { backgroundColor: theme.background }]}
    >
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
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
              value={amountText}
              onChangeText={setAmountText}
              placeholder="0"
              placeholderTextColor={theme.muted}
              keyboardType="decimal-pad"
              autoFocus
              style={[styles.amountInput, { color: theme.text, width: amountWidth(amountText) }]}
              accessibilityLabel="Amount received in EGP"
            />
            <Text style={[styles.currency, { color: theme.muted }]}>EGP</Text>
          </View>
          <FieldError message={amountCheck.ok ? null : amountCheck.error} />
        </Appear>

        <Appear index={1} style={{ gap: 10 }}>
          <Text style={[styles.label, { color: theme.muted }]}>What is it</Text>
          <Card>
            {kinds.map(({ kind: k, label, hint, Icon }) => {
              const selected = k === kind;
              return (
                <Pressable
                  key={k}
                  onPress={() => setKind(k)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                  style={({ pressed }) => [styles.kindRow, { opacity: pressed ? 0.7 : 1 }]}
                >
                  <View style={[styles.icon, { backgroundColor: selected ? theme.success : theme.raised }]}>
                    <Icon color={selected ? theme.background : theme.muted} size={18} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.kindTitle, { color: theme.text }]}>{label}</Text>
                    <Text style={[styles.kindHint, { color: theme.muted }]}>{hint}</Text>
                  </View>
                  <View style={[styles.radio, { borderColor: selected ? theme.success : theme.line }]}>
                    {selected && <View style={[styles.radioDot, { backgroundColor: theme.success }]} />}
                  </View>
                </Pressable>
              );
            })}
          </Card>
        </Appear>

        <Appear index={2} style={{ gap: 10 }}>
          <Text style={[styles.label, { color: theme.muted }]}>From (optional)</Text>
          <TextInput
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
          <Appear index={3} style={{ gap: 10 }}>
            <Text style={[styles.label, { color: theme.muted }]}>Where it goes</Text>
            <Card>
              {parts.map(([key, value]) => (
                <View key={key} style={styles.partRow}>
                  <View style={[styles.dot, { backgroundColor: colors[key] }]} />
                  <Text style={[styles.partName, { color: theme.text }]}>{names[key]}</Text>
                  <Text style={[styles.partValue, { color: theme.text }]}>+{formatEgp(value)}</Text>
                </View>
              ))}
            </Card>
          </Appear>
        )}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16), borderTopColor: theme.line }]}>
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
              ? `Add ${formatEgp(amount)} EGP ${kind === 'salary' ? 'salary' : 'extra money'}`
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
  amountInput: { fontFamily: fonts.bold, fontSize: 52, padding: 0, maxWidth: 280, textAlign: 'center' },
  currency: { fontFamily: fonts.medium, fontSize: 18 },
  label: { fontFamily: fonts.medium, fontSize: 13 },
  kindRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, paddingVertical: 8 },
  icon: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  kindTitle: { fontFamily: fonts.medium, fontSize: 15 },
  kindHint: { fontFamily: fonts.regular, fontSize: 12.5, lineHeight: 17 },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  radioDot: { width: 10, height: 10, borderRadius: 5 },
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
  partValue: { fontFamily: fonts.bold, fontSize: 14 },
  footer: { paddingHorizontal: 24, paddingTop: 12, borderTopWidth: 1 },
  button: { borderRadius: 16, paddingVertical: 16, alignItems: 'center' },
  buttonText: { fontFamily: fonts.bold, fontSize: 16 },
});
