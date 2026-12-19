import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { ArrowRight, MapPin, Trash2, X } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useKeyboardScroll } from '../../components/useKeyboardScroll';
import { useBottomInset } from '../../components/useBottomInset';
import { FieldError } from '../../components/FieldError';
import { amountStyle, Card } from '../../components/ui';
import { fixedTotal, splitIncome, type AccountKey, type Plan } from '../../core/budget';
import { formatEgp, toInputAmount } from '../../core/money';
import { checkAmount, checkName } from '../../core/validation';
import {
  deleteTransaction,
  getPlan,
  getTransaction,
  updateIncome,
  updateSpend,
  type TransactionDetail,
} from '../../db/repo';
import { fonts, useTheme } from '../../theme';
import { useAccounts } from '../../db/accounts';
import { Appear } from '../../components/motion';
import { ConfirmDialog } from '../../components/ConfirmDialog';

const spendAccounts: AccountKey[] = ['daily', 'personal', 'growth', 'family', 'buffer', 'savings'];

const kindTitle: Record<TransactionDetail['kind'], string> = {
  spend: 'Spending',
  salary: 'Salary',
  extra: 'Extra money',
  transfer: 'Moved money',
};

export default function TransactionScreen() {
  const theme = useTheme();
  const keyboard = useKeyboardScroll();
  const { names: accountNames, colors: accountColors } = useAccounts();
  const insets = useSafeAreaInsets();
  const bottomInset = useBottomInset();
  const db = useSQLiteContext();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [t, setT] = useState<TransactionDetail | null | undefined>(undefined);
  const [amountText, setAmountText] = useState('');
  const [account, setAccount] = useState<AccountKey>('daily');
  const [place, setPlace] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [plan, setPlan] = useState<Plan | null>(null);

  useEffect(() => {
    getTransaction(db, Number(id)).then((row) => {
      setT(row);
      if (row) {
        setAmountText(row.amount === null ? '' : toInputAmount(row.amount));
        if (row.account_key) setAccount(row.account_key);
        setPlace(row.merchant ?? '');
      }
    });
    getPlan(db).then(setPlan);
  }, [db, id]);

  function close() {
    if (router.canGoBack()) router.back();
    else router.replace('/activity');
  }

  if (t === undefined) return null;
  if (t === null) {
    return (
      <View style={[styles.missing, { backgroundColor: theme.background }]}>
        <Text style={[styles.title, { color: theme.text }]}>This movement no longer exists</Text>
        <Pressable onPress={close} style={[styles.button, { backgroundColor: theme.text }]}>
          <Text style={[styles.buttonText, { color: theme.background }]}>Back</Text>
        </Pressable>
      </View>
    );
  }

  const isIncome = t.kind === 'salary' || t.kind === 'extra';
  const editable = t.kind !== 'transfer';
  const amountCheck = checkAmount(amountText);
  const placeCheck = checkName(place, 'Place', { optional: true });
  const changed = isIncome
    ? amountCheck.ok && amountCheck.value !== t.amount
    : editable &&
      amountCheck.ok &&
      placeCheck.ok &&
      (amountCheck.value !== t.amount || account !== t.account_key || (placeCheck.value ?? null) !== t.merchant);

  // Where a salary or extra money goes: the stored split until the amount changes, then today's split.
  let split = t.children;
  if (isIncome && changed && amountCheck.ok && plan) {
    // Income sent to one account (or paid back on a debt) stays in that account.
    const parts = splitIncome(t.kind as 'salary' | 'extra', amountCheck.value, plan, t.one_account);
    split = Object.entries(parts).map(([key, amount]) => ({ account_key: key as AccountKey, amount }));
  }
  split = split.filter((c) => c.amount > 0);
  const short =
    t.kind === 'salary' && !t.one_account && changed && amountCheck.ok && plan
      ? fixedTotal(plan) - amountCheck.value
      : 0;

  async function save() {
    if (!changed || !amountCheck.ok) return;
    if (isIncome) await updateIncome(db, t!.id, amountCheck.value);
    else if (placeCheck.ok)
      await updateSpend(db, t!.id, { accountKey: account, amount: amountCheck.value, merchant: placeCheck.value });
    else return;
    if (Platform.OS !== 'web') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    close();
  }

  async function remove() {
    setConfirming(false);
    await deleteTransaction(db, t!.id);
    if (Platform.OS !== 'web') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    close();
  }

  const when = new Date(t.created_at).toLocaleString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  });

  return (
    <View style={[styles.sheet, { backgroundColor: theme.background, paddingTop: insets.top }]}>
      <ScrollView {...keyboard.scrollProps} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.header}>
          <View>
            <Text style={[styles.title, { color: theme.text }]}>{kindTitle[t.kind]}</Text>
            <Text style={[styles.when, { color: theme.muted }]}>{when}</Text>
          </View>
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

        {t.kind === 'spend' ? (
          <>
            <Appear index={0} style={styles.amountBlock}>
              <View style={styles.amountRow}>
                <TextInput
                  onFocus={keyboard.onFocus}
                  value={amountText}
                  onChangeText={setAmountText}
                  keyboardType="decimal-pad"
                  style={[styles.amountInput, { color: theme.text, ...amountStyle(amountText, 48) }]}
                  accessibilityLabel="Amount in EGP"
                />
                <Text style={[styles.currency, { color: theme.muted }]}>EGP</Text>
              </View>
              <FieldError message={amountCheck.ok ? null : (amountCheck.error ?? 'Enter an amount')} />
            </Appear>

            <View style={{ gap: 10 }}>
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
                        {
                          borderColor: selected ? accountColors[key] : theme.line,
                          backgroundColor: selected ? accountColors[key] : theme.card,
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
            </View>

            <View style={{ gap: 10 }}>
              <Text style={[styles.label, { color: theme.muted }]}>Where</Text>
              <View style={[styles.placeField, { backgroundColor: theme.card, borderColor: theme.line }]}>
                <MapPin color={theme.muted} size={18} />
                <TextInput
                  onFocus={keyboard.onFocus}
                  value={place}
                  onChangeText={setPlace}
                  placeholder="Optional"
                  placeholderTextColor={theme.muted}
                  style={[styles.placeInput, { color: theme.text }]}
                  maxLength={60}
                  accessibilityLabel="Where"
                />
              </View>
              <FieldError message={placeCheck.ok ? null : placeCheck.error} />
            </View>
          </>
        ) : isIncome ? (
          <>
            <Appear index={0} style={styles.amountBlock}>
              <View style={styles.amountRow}>
                <Text
                  style={[styles.amountInput, { color: theme.success, fontSize: amountStyle(amountText, 48).fontSize }]}
                >
                  +
                </Text>
                <TextInput
                  onFocus={keyboard.onFocus}
                  value={amountText}
                  onChangeText={setAmountText}
                  keyboardType="decimal-pad"
                  style={[styles.amountInput, { color: theme.success, ...amountStyle(amountText, 48) }]}
                  accessibilityLabel="Amount in EGP"
                />
                <Text style={[styles.currency, { color: theme.muted }]}>EGP</Text>
              </View>
              <FieldError message={amountCheck.ok ? null : (amountCheck.error ?? 'Enter an amount')} />
            </Appear>

            {amountCheck.ok && split.length > 0 && (
              <View style={{ gap: 10 }}>
                <Text style={[styles.label, { color: theme.muted }]}>Where it goes</Text>
                <Card>
                  {split.map((c) => (
                    <View key={c.account_key} style={styles.splitRow}>
                      <View style={[styles.chipDot, { backgroundColor: accountColors[c.account_key] }]} />
                      <Text style={[styles.splitName, { color: theme.text }]}>{accountNames[c.account_key]}</Text>
                      <Text style={[styles.splitAmount, { color: theme.text }]}>{formatEgp(c.amount)}</Text>
                    </View>
                  ))}
                </Card>
                {short > 0 && (
                  <Text style={[styles.note, { color: theme.warning }]}>
                    {`${formatEgp(short)} EGP short of your fixed amounts, so the shares get nothing.`}
                  </Text>
                )}
              </View>
            )}

            <Text style={[styles.note, { color: theme.muted }]}>
              {t.debt_id !== null
                ? 'This was paid back on a debt: changing it changes what is left on that debt.'
                : t.one_account
                  ? `Changing the amount keeps all of it in ${accountNames[t.one_account]}. Spending you already recorded stays.`
                  : 'Changing the amount splits it again with your current split. Spending you already recorded stays.'}
            </Text>
          </>
        ) : (
          <Appear index={0} style={{ gap: 16 }}>
            <Text style={[styles.bigAmount, { color: t.direction === 'in' ? theme.success : theme.text }]}>
              {t.direction === 'out' ? '−' : '+'}
              {formatEgp(t.amount ?? 0)} <Text style={[styles.currency, { color: theme.muted }]}>EGP</Text>
            </Text>
            {t.kind === 'transfer' && t.account_key && t.children[0] && (
              <View style={styles.transferRow}>
                <AccountTag keyName={t.account_key} />
                <ArrowRight color={theme.muted} size={18} />
                <AccountTag keyName={t.children[0].account_key} />
              </View>
            )}
            <Text style={[styles.note, { color: theme.muted }]}>
              To change a transfer, delete it and move the money again.
            </Text>
          </Appear>
        )}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: Math.max(bottomInset, 16), borderTopColor: theme.line }]}>
        <Pressable
          onPress={() => setConfirming(true)}
          accessibilityRole="button"
          style={({ pressed }) => [
            styles.deleteButton,
            !editable && { flex: 1 },
            {
              borderColor: theme.danger,
              opacity: pressed ? 0.8 : 1,
            },
          ]}
        >
          <Trash2 color={theme.danger} size={16} />
          <Text style={[styles.deleteText, { color: theme.danger }]}>Delete</Text>
        </Pressable>
        {editable && (
          <Pressable
            onPress={save}
            disabled={!changed}
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.button,
              { flex: 1, backgroundColor: changed ? theme.text : theme.raised, opacity: pressed ? 0.85 : 1 },
            ]}
          >
            <Text style={[styles.buttonText, { color: changed ? theme.background : theme.muted }]}>
              {changed ? 'Save changes' : 'No changes'}
            </Text>
          </Pressable>
        )}
      </View>
      <ConfirmDialog
        visible={confirming}
        Icon={Trash2}
        title={`Delete ${t.kind === 'salary' ? 'this salary' : t.kind === 'extra' ? 'this money in' : t.kind === 'transfer' ? 'this move' : 'this spending'}?`}
        body={
          t.kind === 'salary' || t.kind === 'extra'
            ? 'It and its split across your accounts are removed for good.'
            : t.kind === 'transfer'
              ? 'Both sides of the move are undone: the money goes back where it came from.'
              : 'It’s removed for good, and the money goes back to its account.'
        }
        confirmLabel="Delete"
        onCancel={() => setConfirming(false)}
        onConfirm={remove}
      />
    </View>
  );
}

function AccountTag({ keyName }: { keyName: AccountKey }) {
  const theme = useTheme();
  const { names: accountNames, colors: accountColors } = useAccounts();
  return (
    <View style={[styles.tag, { backgroundColor: theme.card, borderColor: theme.line }]}>
      <View style={[styles.chipDot, { backgroundColor: accountColors[keyName] }]} />
      <Text style={[styles.chipText, { color: theme.text }]}>{accountNames[keyName]}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: { flex: 1 },
  missing: { flex: 1, padding: 24, justifyContent: 'center', gap: 16 },
  content: { padding: 24, gap: 24 },
  header: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
  title: { fontFamily: fonts.bold, fontSize: 20 },
  when: { fontFamily: fonts.regular, fontSize: 13, marginTop: 2 },
  close: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  amountBlock: { alignItems: 'center', gap: 8 },
  amountRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'center', gap: 8 },
  amountInput: { fontFamily: fonts.bold, fontSize: 48, padding: 0, textAlign: 'center' },
  bigAmount: { fontFamily: fonts.bold, fontSize: 44, textAlign: 'center' },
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
  chipDot: { width: 8, height: 8, borderRadius: 4 },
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
  transferRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12 },
  tag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  splitRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48 },
  splitName: { flex: 1, fontFamily: fonts.medium, fontSize: 15 },
  splitAmount: { fontFamily: fonts.bold, fontSize: 15 },
  note: { fontFamily: fonts.regular, fontSize: 13, textAlign: 'center', lineHeight: 19 },
  footer: { flexDirection: 'row', gap: 10, paddingHorizontal: 24, paddingTop: 12, borderTopWidth: 1 },
  deleteButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1.5,
    borderRadius: 16,
    paddingVertical: 15,
    paddingHorizontal: 18,
  },
  deleteText: { fontFamily: fonts.bold, fontSize: 15 },
  button: { borderRadius: 16, paddingVertical: 16, alignItems: 'center' },
  buttonText: { fontFamily: fonts.bold, fontSize: 16 },
});
