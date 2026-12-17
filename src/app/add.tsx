import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { MapPin, X } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { AccountKey } from '../core/budget';
import { formatEgp } from '../core/money';
import { checkAmount, checkName } from '../core/validation';
import { amountWidth } from '../components/ui';
import { FieldError } from '../components/FieldError';
import { getBalances, recordSpend } from '../db/repo';
import { accountNames } from '../db/schema';
import { accountColors, fonts, useTheme } from '../theme';

// Most spending comes from these, so they come first.
const spendAccounts: AccountKey[] = ['daily', 'personal', 'growth', 'family', 'buffer', 'savings'];

export default function AddSpending() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const db = useSQLiteContext();
  const [amountText, setAmountText] = useState('');
  const [account, setAccount] = useState<AccountKey>('daily');
  const [place, setPlace] = useState('');
  const [left, setLeft] = useState<Partial<Record<AccountKey, number>>>({});
  const amountCheck = checkAmount(amountText);
  const amount = amountCheck.ok ? amountCheck.value : null;
  const placeCheck = checkName(place, 'Place', { optional: true });
  const canSave = amount !== null && placeCheck.ok;
  const color = accountColors[account];

  useEffect(() => {
    getBalances(db).then((rows) => setLeft(Object.fromEntries(rows.map((r) => [r.key, r.left]))));
  }, [db]);

  function close() {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  }

  async function save() {
    if (amount === null || !placeCheck.ok) return;
    await recordSpend(db, { accountKey: account, amount, merchant: placeCheck.value });
    if (Platform.OS !== 'web') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    close();
  }

  const remaining = left[account];
  const after = remaining !== undefined && amount !== null ? remaining - amount : null;

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={[styles.sheet, { backgroundColor: theme.background }]}
    >
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.header}>
          <Text style={[styles.title, { color: theme.text }]}>Add spending</Text>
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

        {/* Amount: big and centred, no box */}
        <Animated.View entering={FadeInDown.delay(40).springify()} style={styles.amountBlock}>
          <View style={styles.amountRow}>
            <TextInput
              value={amountText}
              onChangeText={setAmountText}
              placeholder="0"
              placeholderTextColor={theme.muted}
              keyboardType="decimal-pad"
              autoFocus
              style={[styles.amountInput, { color: theme.text, width: amountWidth(amountText) }]}
              accessibilityLabel="Amount in EGP"
            />
            <Text style={[styles.currency, { color: theme.muted }]}>EGP</Text>
          </View>
          <FieldError message={amountCheck.ok ? null : amountCheck.error} />
          <Text
            style={[
              styles.left,
              {
                color:
                  after !== null && after < 0
                    ? theme.danger
                    : after !== null && remaining !== undefined && after < remaining * 0.1
                      ? theme.warning
                      : theme.muted,
              },
            ]}
          >
            {remaining === undefined
              ? ' '
              : after === null
                ? `${formatEgp(remaining)} EGP left in ${accountNames[account]}`
                : after >= 0
                  ? `${formatEgp(after)} EGP left in ${accountNames[account]} after this`
                  : `${formatEgp(-after)} EGP more than ${accountNames[account]} has`}
          </Text>
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(100).springify()} style={{ gap: 10 }}>
          <Text style={[styles.label, { color: theme.muted }]}>From</Text>
          <View style={styles.chips}>
            {spendAccounts.map((key) => {
              const selected = key === account;
              return (
                <Pressable
                  key={key}
                  onPress={() => {
                    if (Platform.OS !== 'web') Haptics.selectionAsync();
                    setAccount(key);
                  }}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                  style={({ pressed }) => [
                    styles.chip,
                    {
                      borderColor: selected ? accountColors[key] : theme.line,
                      backgroundColor: selected ? accountColors[key] : theme.card,
                      transform: [{ scale: pressed ? 0.95 : 1 }],
                    },
                  ]}
                >
                  {!selected && <View style={[styles.chipDot, { backgroundColor: accountColors[key] }]} />}
                  <Text style={[styles.chipText, { color: selected ? theme.background : theme.text }]}>
                    {accountNames[key]}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(160).springify()} style={{ gap: 10 }}>
          <Text style={[styles.label, { color: theme.muted }]}>Where (optional)</Text>
          <View style={[styles.placeField, { backgroundColor: theme.card, borderColor: theme.line }]}>
            <MapPin color={theme.muted} size={18} />
            <TextInput
              value={place}
              onChangeText={setPlace}
              placeholder="e.g. Koshary El Tahrir"
              placeholderTextColor={theme.muted}
              style={[styles.placeInput, { color: theme.text }]}
              returnKeyType="done"
              onSubmitEditing={save}
              accessibilityLabel="Where"
              maxLength={60}
            />
          </View>
          <FieldError message={placeCheck.ok ? null : placeCheck.error} />
        </Animated.View>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16), borderTopColor: theme.line }]}>
        <Pressable
          onPress={save}
          disabled={!canSave}
          accessibilityRole="button"
          style={({ pressed }) => [
            styles.button,
            {
              backgroundColor: canSave ? color : theme.raised,
              transform: [{ scale: pressed ? 0.98 : 1 }],
            },
          ]}
        >
          <Text style={[styles.buttonText, { color: canSave ? theme.background : theme.muted }]}>
            {canSave && amount !== null
              ? `Save ${formatEgp(amount)} EGP`
              : amountText.trim()
                ? 'Check the fields'
                : 'Enter an amount'}
          </Text>
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  sheet: { flex: 1 },
  content: { padding: 24, gap: 24 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontFamily: fonts.bold, fontSize: 20 },
  close: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  amountBlock: { alignItems: 'center', gap: 8, paddingVertical: 12 },
  amountRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'center', gap: 8 },
  amountInput: {
    fontFamily: fonts.bold,
    fontSize: 56,
    padding: 0,
    maxWidth: 280,
    textAlign: 'center',
    borderWidth: 0,
  },
  currency: { fontFamily: fonts.medium, fontSize: 18 },
  left: { fontFamily: fonts.regular, fontSize: 13 },
  label: { fontFamily: fonts.medium, fontSize: 13 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  chipDot: { width: 7, height: 7, borderRadius: 4 },
  chipText: { fontFamily: fonts.medium, fontSize: 14 },
  placeField: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
  },
  placeInput: { flex: 1, minWidth: 0, paddingVertical: 13, fontFamily: fonts.regular, fontSize: 15, borderWidth: 0 },
  footer: { paddingHorizontal: 24, paddingTop: 12, borderTopWidth: 1 },
  button: { borderRadius: 16, paddingVertical: 16, alignItems: 'center' },
  buttonText: { fontFamily: fonts.bold, fontSize: 16 },
});
