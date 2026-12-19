import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { ArrowDown, X } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useKeyboardScroll } from '../components/useKeyboardScroll';
import { useBottomInset } from '../components/useBottomInset';
import { amountStyle } from '../components/ui';
import { FieldError } from '../components/FieldError';
import type { AccountKey } from '../core/budget';
import { formatEgp } from '../core/money';
import { checkAmount } from '../core/validation';
import { getBalances, transfer } from '../db/repo';
import { fonts, useTheme } from '../theme';
import { useAccounts } from '../db/accounts';
import { Appear } from '../components/motion';

/** Move money from one account to another, e.g. Buffer → Daily when the week runs short. */
export default function Transfer() {
  const theme = useTheme();
  const keyboard = useKeyboardScroll();
  const { names: accountNames, colors: accountColors, spendKeys: accounts } = useAccounts();
  const insets = useSafeAreaInsets();
  const bottomInset = useBottomInset();
  const db = useSQLiteContext();
  // Buffer can be deleted; Savings can't.
  const [from, setFrom] = useState<AccountKey>(accounts.includes('buffer') ? 'buffer' : 'savings');
  const [to, setTo] = useState<AccountKey>('daily');
  const [amountText, setAmountText] = useState('');
  const [left, setLeft] = useState<Partial<Record<AccountKey, number>>>({});

  useEffect(() => {
    getBalances(db).then((rows) => setLeft(Object.fromEntries(rows.map((r) => [r.key, r.left]))));
  }, [db]);

  const amountCheck = checkAmount(amountText);
  const amount = amountCheck.ok ? amountCheck.value : null;
  const available = left[from] ?? 0;
  const error = !amountCheck.ok
    ? amountCheck.error
    : amount !== null && amount > available
      ? `${accountNames[from]} only has ${formatEgp(available)} EGP`
      : null;
  const canSave = amount !== null && error === null && from !== to;

  function close() {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  }

  async function save() {
    if (!canSave || amount === null) return;
    await transfer(db, { from, to, amount, note: `To ${accountNames[to]}` });
    if (Platform.OS !== 'web') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    close();
  }

  const picker = (value: AccountKey, onPick: (k: AccountKey) => void, disabled: AccountKey) => (
    <View style={styles.chips}>
      {accounts.map((key) => {
        const selected = key === value;
        const off = key === disabled;
        return (
          <Pressable
            key={key}
            onPress={() => !off && onPick(key)}
            disabled={off}
            accessibilityRole="radio"
            accessibilityState={{ selected, disabled: off }}
            style={[
              styles.chip,
              {
                borderColor: selected ? accountColors[key] : theme.line,
                backgroundColor: selected ? accountColors[key] : theme.card,
                opacity: off ? 0.3 : 1,
              },
            ]}
          >
            {!selected && <View style={[styles.dot, { backgroundColor: accountColors[key] }]} />}
            <Text style={[styles.chipText, { color: selected ? theme.background : theme.text }]}>
              {accountNames[key]}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );

  return (
    <View style={[styles.sheet, { backgroundColor: theme.background, paddingTop: insets.top }]}>
      <ScrollView {...keyboard.scrollProps} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.header}>
          <Text style={[styles.title, { color: theme.text }]}>Move money</Text>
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
            <TextInput
              onFocus={keyboard.onFocus}
              value={amountText}
              onChangeText={setAmountText}
              placeholder="0"
              placeholderTextColor={theme.muted}
              keyboardType="decimal-pad"
              autoFocus
              style={[styles.amountInput, { color: theme.text, ...amountStyle(amountText, 52) }]}
              accessibilityLabel="Amount to move in EGP"
            />
            <Text style={[styles.currency, { color: theme.muted }]}>EGP</Text>
          </View>
          <FieldError message={error} />
        </Appear>

        <Appear index={1} style={{ gap: 10 }}>
          <Text style={[styles.label, { color: theme.muted }]}>
            From · {formatEgp(available)} EGP in {accountNames[from]}
          </Text>
          {picker(from, setFrom, to)}
        </Appear>

        <View style={[styles.arrow, { backgroundColor: theme.raised }]}>
          <ArrowDown color={theme.muted} size={18} />
        </View>

        <Appear index={2} style={{ gap: 10 }}>
          <Text style={[styles.label, { color: theme.muted }]}>To</Text>
          {picker(to, setTo, from)}
        </Appear>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: Math.max(bottomInset, 16), borderTopColor: theme.line }]}>
        <Pressable
          onPress={save}
          disabled={!canSave}
          accessibilityRole="button"
          style={({ pressed }) => [
            styles.button,
            { backgroundColor: canSave ? theme.text : theme.raised, transform: [{ scale: pressed ? 0.98 : 1 }] },
          ]}
        >
          <Text style={[styles.buttonText, { color: canSave ? theme.background : theme.muted }]}>
            {canSave && amount !== null ? `Move ${formatEgp(amount)} EGP to ${accountNames[to]}` : 'Enter an amount'}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: { flex: 1 },
  content: { padding: 24, gap: 20 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontFamily: fonts.bold, fontSize: 20 },
  close: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  amountBlock: { alignItems: 'center', gap: 8, paddingVertical: 8 },
  amountRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'center', gap: 8 },
  amountInput: { fontFamily: fonts.bold, fontSize: 52, padding: 0, textAlign: 'center' },
  currency: { fontFamily: fonts.medium, fontSize: 18 },
  label: { fontFamily: fonts.medium, fontSize: 13 },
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
  dot: { width: 8, height: 8, borderRadius: 4 },
  chipText: { fontFamily: fonts.medium, fontSize: 14 },
  arrow: {
    alignSelf: 'center',
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footer: { paddingHorizontal: 24, paddingTop: 12, borderTopWidth: 1 },
  button: { borderRadius: 16, paddingVertical: 16, alignItems: 'center' },
  buttonText: { fontFamily: fonts.bold, fontSize: 16 },
});
