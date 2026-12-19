import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { ClipboardPaste, MapPin, X } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useKeyboardScroll } from '../components/useKeyboardScroll';
import { useBottomInset } from '../components/useBottomInset';
import type { AccountKey } from '../core/budget';
import { formatEgp, toInputAmount } from '../core/money';
import { checkAmount, checkName } from '../core/validation';
import { amountStyle } from '../components/ui';
import { FieldError } from '../components/FieldError';
import { getBalances, getPlaceRules, getSources, placeKey, recordSpend, type Source } from '../db/repo';
import { readBankMessage } from '../core/paste';
import { fonts, useTheme } from '../theme';
import { useAccounts } from '../db/accounts';
import { Appear } from '../components/motion';
import { ModeSwitch } from '../components/ModeSwitch';

// Most spending comes from these, so they come first.
const spendAccounts: AccountKey[] = ['daily', 'personal', 'growth', 'family', 'buffer', 'savings'];

export default function AddSpending() {
  const theme = useTheme();
  const keyboard = useKeyboardScroll();
  const { names: accountNames, colors: accountColors } = useAccounts();
  const insets = useSafeAreaInsets();
  const bottomInset = useBottomInset();
  const db = useSQLiteContext();
  const [amountText, setAmountText] = useState('');
  // The account you picked, if you tapped one; otherwise the place's usual account, or Daily.
  const [picked, setPicked] = useState<AccountKey | null>(null);
  const [rules, setRules] = useState<Record<string, AccountKey>>({});
  const [sources, setSources] = useState<Source[]>([]);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [pasteNote, setPasteNote] = useState<{ tone: 'info' | 'error'; text: string; income?: string } | null>(null);
  const [sourceId, setSourceId] = useState<number | null>(null);
  const [place, setPlace] = useState('');
  const [left, setLeft] = useState<Partial<Record<AccountKey, number>>>({});
  const remembered = place.trim() ? rules[placeKey(place)] : undefined;
  const account: AccountKey = picked ?? remembered ?? 'daily';
  const amountCheck = checkAmount(amountText);
  const amount = amountCheck.ok ? amountCheck.value : null;
  const placeCheck = checkName(place, 'Place', { optional: true });
  const canSave = amount !== null && placeCheck.ok;
  const color = accountColors[account];

  useEffect(() => {
    getBalances(db).then((rows) => setLeft(Object.fromEntries(rows.map((r) => [r.key, r.left]))));
    getPlaceRules(db).then(setRules);
    getSources(db).then(setSources);
  }, [db]);

  function close() {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  }

  async function save() {
    if (amount === null || !placeCheck.ok) return;
    await recordSpend(db, { accountKey: account, amount, merchant: placeCheck.value, sourceId });
    if (Platform.OS !== 'web') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    close();
  }

  function readPasted() {
    const r = readBankMessage(pasteText, sources);
    if (r.kind === 'no-sources') {
      return setPasteNote({
        tone: 'error',
        text: 'Add your cards and wallets first (Settings → Cards & wallets), so the app knows which messages are yours.',
      });
    }
    if (r.kind === 'no-match') {
      return setPasteNote({ tone: 'error', text: 'This message doesn’t mention any card or wallet you added.' });
    }
    if (r.kind === 'income') {
      const params = new URLSearchParams({ type: 'extra' });
      if (r.amount !== null) params.set('amount', toInputAmount(r.amount));
      if (r.merchant) params.set('from', r.merchant);
      return setPasteNote({
        tone: 'info',
        text: 'This is money coming in, not spending.',
        income: `/income?${params}`,
      });
    }
    if (r.amount !== null) setAmountText(toInputAmount(r.amount));
    if (r.merchant) setPlace(r.merchant);
    if (r.account && !(r.merchant && rules[placeKey(r.merchant)])) setPicked(r.account);
    setSourceId(r.source.id);
    setPasteOpen(false);
    setPasteText('');
    setPasteNote(
      r.amount === null
        ? { tone: 'error', text: `Read ${r.source.name}, but couldn’t find the amount. Type it in.` }
        : {
            tone: r.unsure ? 'error' : 'info',
            text: r.unsure
              ? `Filled from ${r.source.name}. It didn’t clearly say money went out, so check it.`
              : `Filled from ${r.source.name}. Check it, then save.`,
          },
    );
  }

  const remaining = left[account];
  const after = remaining !== undefined && amount !== null ? remaining - amount : null;

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={[styles.sheet, { backgroundColor: theme.background, paddingTop: insets.top }]}
    >
      <ScrollView {...keyboard.scrollProps} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.header}>
          <ModeSwitch mode="spending" />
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

        {pasteOpen ? (
          <Appear style={[styles.pastePanel, { backgroundColor: theme.card, borderColor: theme.line }]}>
            <View style={styles.pasteHead}>
              <Text style={[styles.label, { color: theme.text }]}>Paste the bank message</Text>
              <Pressable
                onPress={() => {
                  setPasteOpen(false);
                  setPasteNote(null);
                }}
                accessibilityRole="button"
                accessibilityLabel="Close"
                hitSlop={10}
              >
                <X color={theme.muted} size={18} />
              </Pressable>
            </View>
            <TextInput
              onFocus={keyboard.onFocus}
              value={pasteText}
              onChangeText={(t) => {
                setPasteText(t);
                setPasteNote(null);
              }}
              placeholder="e.g. تم خصم مبلغ 150 جنيه من البطاقة المنتهية بـ 4821 لدى CARREFOUR"
              placeholderTextColor={theme.muted}
              multiline
              autoFocus
              style={[
                styles.pasteInput,
                { color: theme.text, backgroundColor: theme.background, borderColor: theme.line },
              ]}
              accessibilityLabel="Bank message"
            />
            <Pressable
              onPress={readPasted}
              disabled={!pasteText.trim()}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.pasteButton,
                { backgroundColor: pasteText.trim() ? theme.text : theme.raised, opacity: pressed ? 0.85 : 1 },
              ]}
            >
              <Text style={[styles.pasteButtonText, { color: pasteText.trim() ? theme.background : theme.muted }]}>
                Read it
              </Text>
            </Pressable>
          </Appear>
        ) : (
          <Pressable
            onPress={() => {
              setPasteOpen(true);
              setPasteNote(null);
            }}
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.pasteRow,
              { backgroundColor: theme.card, borderColor: theme.line, opacity: pressed ? 0.7 : 1 },
            ]}
          >
            <ClipboardPaste color={theme.muted} size={18} />
            <Text style={[styles.pasteRowText, { color: theme.text }]}>Paste a bank message</Text>
          </Pressable>
        )}
        {pasteNote && (
          <View style={styles.pasteNote}>
            <Text style={[styles.hint, { color: pasteNote.tone === 'error' ? theme.warning : theme.success, flex: 1 }]}>
              {pasteNote.text}
            </Text>
            {pasteNote.income && (
              <Pressable
                onPress={() => router.replace(pasteNote.income as never)}
                accessibilityRole="button"
                style={({ pressed }) => [styles.incomeLink, { borderColor: theme.success, opacity: pressed ? 0.7 : 1 }]}
              >
                <Text style={[styles.pasteRowText, { color: theme.success, fontSize: 13 }]}>Record as income</Text>
              </Pressable>
            )}
          </View>
        )}

        {/* Amount: big and centred, no box */}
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
              style={[styles.amountInput, { color: theme.text, ...amountStyle(amountText, 56) }]}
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
        </Appear>

        <Appear index={1} style={{ gap: 10 }}>
          <Text style={[styles.label, { color: theme.muted }]}>From</Text>
          <View style={styles.chips}>
            {spendAccounts.map((key) => {
              const selected = key === account;
              return (
                <Pressable
                  key={key}
                  onPress={() => {
                    if (Platform.OS !== 'web') Haptics.selectionAsync();
                    setPicked(key);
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
        </Appear>

        <Appear index={2} style={{ gap: 10 }}>
          <Text style={[styles.label, { color: theme.muted }]}>Where (optional)</Text>
          <View style={[styles.placeField, { backgroundColor: theme.card, borderColor: theme.line }]}>
            <MapPin color={theme.muted} size={18} />
            <TextInput
              onFocus={keyboard.onFocus}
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
          {remembered && !picked && (
            <Text style={[styles.hint, { color: theme.muted }]}>
              Picked {accountNames[remembered]}, like last time at this place.
            </Text>
          )}
        </Appear>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: Math.max(bottomInset, 16), borderTopColor: theme.line }]}>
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
    textAlign: 'center',
    borderWidth: 0,
  },
  currency: { fontFamily: fonts.medium, fontSize: 18 },
  left: { fontFamily: fonts.regular, fontSize: 13 },
  label: { fontFamily: fonts.medium, fontSize: 13 },
  hint: { fontFamily: fonts.regular, fontSize: 12.5 },
  pasteRow: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: 14, padding: 14 },
  pasteRowText: { fontFamily: fonts.medium, fontSize: 14 },
  pastePanel: { borderWidth: 1, borderRadius: 16, padding: 14, gap: 10 },
  pasteHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  pasteInput: {
    minHeight: 92,
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    fontFamily: fonts.regular,
    fontSize: 14,
    textAlignVertical: 'top',
  },
  pasteButton: { borderRadius: 12, paddingVertical: 12, alignItems: 'center' },
  pasteButtonText: { fontFamily: fonts.bold, fontSize: 14 },
  pasteNote: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: -12 },
  incomeLink: { borderWidth: 1.5, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6 },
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
