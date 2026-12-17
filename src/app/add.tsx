import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import type { AccountKey } from '../core/budget';
import { parseAmount } from '../core/money';
import { recordSpend } from '../db/repo';
import { accountNames } from '../db/schema';
import { accountColors, fonts, useTheme } from '../theme';

// Most spending comes from these, so they come first.
const spendAccounts: AccountKey[] = ['daily', 'personal', 'growth', 'family', 'buffer', 'savings'];

export default function AddSpending() {
  const theme = useTheme();
  const db = useSQLiteContext();
  const [amountText, setAmountText] = useState('');
  const [account, setAccount] = useState<AccountKey>('daily');
  const [place, setPlace] = useState('');
  const amount = parseAmount(amountText);

  async function save() {
    if (amount === null) return;
    await recordSpend(db, { accountKey: account, amount, merchant: place.trim() || null });
    if (Platform.OS !== 'web') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    if (router.canGoBack()) router.back();
    else router.replace('/');
  }

  return (
    <View style={[styles.sheet, { backgroundColor: theme.background }]}>
      <Text style={[styles.title, { color: theme.text }]}>Add spending</Text>

      <View style={styles.amountRow}>
        <TextInput
          value={amountText}
          onChangeText={setAmountText}
          placeholder="0"
          placeholderTextColor={theme.line}
          keyboardType="decimal-pad"
          autoFocus
          style={[styles.amountInput, { color: theme.text }]}
          accessibilityLabel="Amount in EGP"
        />
        <Text style={[styles.currency, { color: theme.muted }]}>EGP</Text>
      </View>

      <Text style={[styles.label, { color: theme.muted }]}>From</Text>
      <View style={styles.chips}>
        {spendAccounts.map((key) => {
          const selected = key === account;
          return (
            <Pressable
              key={key}
              onPress={() => setAccount(key)}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              style={[
                styles.chip,
                { borderColor: selected ? accountColors[key] : theme.line },
                selected && { backgroundColor: accountColors[key] },
              ]}
            >
              <Text style={[styles.chipText, { color: selected ? '#FFFFFF' : theme.text }]}>{accountNames[key]}</Text>
            </Pressable>
          );
        })}
      </View>

      <Text style={[styles.label, { color: theme.muted }]}>Where (optional)</Text>
      <TextInput
        value={place}
        onChangeText={setPlace}
        placeholder="e.g. Koshary El Tahrir"
        placeholderTextColor={theme.muted}
        style={[styles.placeInput, { color: theme.text, backgroundColor: theme.card, borderColor: theme.line }]}
        returnKeyType="done"
        onSubmitEditing={save}
      />

      <Pressable
        onPress={save}
        disabled={amount === null}
        style={({ pressed }) => [
          styles.button,
          { backgroundColor: theme.text, opacity: amount === null ? 0.35 : pressed ? 0.85 : 1 },
        ]}
      >
        <Text style={[styles.buttonText, { color: theme.background }]}>Save</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: { flex: 1, padding: 24, gap: 12 },
  title: { fontFamily: fonts.bold, fontSize: 22 },
  amountRow: { flexDirection: 'row', alignItems: 'baseline', gap: 8, marginVertical: 8 },
  amountInput: { flex: 1, minWidth: 0, fontFamily: fonts.bold, fontSize: 48, padding: 0 },
  currency: { fontFamily: fonts.medium, fontSize: 18 },
  label: { fontFamily: fonts.medium, fontSize: 13, marginTop: 4 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderWidth: 1.5, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 },
  chipText: { fontFamily: fonts.medium, fontSize: 14 },
  placeInput: {
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontFamily: fonts.regular,
    fontSize: 15,
  },
  button: { borderRadius: 16, paddingVertical: 16, alignItems: 'center', marginTop: 12 },
  buttonText: { fontFamily: fonts.medium, fontSize: 16 },
});
