import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { ClipboardPaste, PenLine, X } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SPACE } from './ui';
import { AmountCard } from './AmountCard';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useKeyboardScroll } from './useKeyboardScroll';
import { useBottomInset } from './useBottomInset';
import type { AccountKey } from '../core/budget';
import { formatEgp, toInputAmount } from '../core/money';
import { checkAmount, checkName } from '../core/validation';
import { FieldError } from './FieldError';
import { getBalances, getPlaceRules, getSources, placeKey, recordSpend, type Source } from '../db/repo';
import { readBankMessage } from '../core/paste';
import { cardAccount } from '../core/smsImport';
import { fonts, useTheme } from '../theme';
import { useAccounts } from '../db/accounts';
import { Appear } from './motion';
import { ModeSwitch, type Mode } from './ModeSwitch';
import type { IncomeParams } from './IncomeForm';
import { defineStrings } from '../i18n/lang';
import { common, withCurrency } from '../i18n/common';

const s = defineStrings({
  en: {
    noSources: 'Add your cards and wallets first (Settings → Cards & wallets), so the app knows which messages are yours.',
    noMatch: 'This message doesn’t mention any card or wallet you added.',
    isIncome: 'This is money coming in, not spending.',
    noAmount: (source: string) => `Read ${source}, but couldn’t find the amount. Type it in.`,
    unsure: (source: string) => `Filled from ${source}. It didn’t clearly say money went out, so check it.`,
    filled: (source: string) => `Filled from ${source}. Check it, then save.`,
    pasteTitle: 'Paste the bank message',
    pastePlaceholder: 'e.g. تم خصم مبلغ 150 جنيه من البطاقة المنتهية بـ 3906 لدى CARREFOUR',
    bankMessage: 'Bank message',
    readIt: 'Read it',
    pasteRow: 'Paste a bank message',
    recordIncome: 'Record as income',
    spending: 'Spending',
    left: (amount: string, account: string) => `${amount} left in ${account}`,
    leftAfter: (amount: string, account: string) => `${amount} left in ${account} after this`,
    over: (amount: string, account: string) => `${amount} more than ${account} has`,
    from: 'From',
    description: 'Description',
    descriptionOptional: 'Description (optional)',
    placePlaceholder: 'e.g. Koshary, internet bill',
    remembered: (account: string) => `Picked ${account}, like last time at this place.`,
    saveAmount: (amount: string) => `Save ${amount}`,
    checkFields: 'Check the fields',
    enterAmount: 'Enter an amount',
  },
  ar: {
    noSources: 'أضف بطاقاتك ومحافظك أولًا (الإعدادات ← البطاقات والمحافظ) ليعرف التطبيق أي الرسائل تخصك.',
    noMatch: 'هذه الرسالة لا تذكر أي بطاقة أو محفظة أضفتها.',
    isIncome: 'هذه أموال واردة، وليست مصروفًا.',
    noAmount: (source: string) => `تمت قراءة ${source}، لكن لم نجد المبلغ. اكتبه بنفسك.`,
    unsure: (source: string) => `تم الملء من ${source}. الرسالة لم تقل بوضوح إن المال خرج، فراجعها.`,
    filled: (source: string) => `تم الملء من ${source}. راجعه ثم احفظ.`,
    pasteTitle: 'الصق رسالة البنك',
    pastePlaceholder: 'مثال: تم خصم مبلغ 150 جنيه من البطاقة المنتهية بـ 3906 لدى CARREFOUR',
    bankMessage: 'رسالة البنك',
    readIt: 'اقرأها',
    pasteRow: 'الصق رسالة من البنك',
    recordIncome: 'سجّلها كدخل',
    spending: 'مصروف',
    left: (amount: string, account: string) => `متبقٍ ${amount} في ${account}`,
    leftAfter: (amount: string, account: string) => `سيتبقى ${amount} في ${account} بعد هذا`,
    over: (amount: string, account: string) => `${amount} أكثر مما في ${account}`,
    from: 'من',
    description: 'الوصف',
    descriptionOptional: 'الوصف (اختياري)',
    placePlaceholder: 'مثال: كشري، فاتورة الإنترنت',
    remembered: (account: string) => `اخترنا ${account} مثل المرة السابقة في هذا المكان.`,
    saveAmount: (amount: string) => `حفظ ${amount}`,
    checkFields: 'راجع الحقول',
    enterAmount: 'أدخل المبلغ',
  },
});

export function SpendingForm({
  onMode,
  onIncome,
}: {
  onMode: (mode: Mode) => void;
  /** A pasted message turned out to be money in: carry on in the income form with what it said. */
  onIncome: (params: IncomeParams) => void;
}) {
  const theme = useTheme();
  const keyboard = useKeyboardScroll();
  const { names: accountNames, colors: accountColors, spendKeys, main } = useAccounts();
  const insets = useSafeAreaInsets();
  const bottomInset = useBottomInset();
  const db = useSQLiteContext();
  const [amountText, setAmountText] = useState('');
  // The account you picked, if you tapped one; otherwise the place's usual account, or your main one.
  const [picked, setPicked] = useState<AccountKey | null>(null);
  const [rules, setRules] = useState<Record<string, AccountKey>>({});
  const [sources, setSources] = useState<Source[]>([]);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [pasteNote, setPasteNote] = useState<{ tone: 'info' | 'error'; text: string; income?: IncomeParams } | null>(null);
  const [sourceId, setSourceId] = useState<number | null>(null);
  const [place, setPlace] = useState('');
  const [left, setLeft] = useState<Partial<Record<AccountKey, number>>>({});
  const remembered = place.trim() ? rules[placeKey(place)] : undefined;
  const account: AccountKey = picked ?? remembered ?? main ?? 'daily';
  const amountCheck = checkAmount(amountText);
  const amount = amountCheck.ok ? amountCheck.value : null;
  const placeCheck = checkName(place, s.description, { optional: true });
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
        text: s.noSources,
      });
    }
    if (r.kind === 'no-match') {
      return setPasteNote({ tone: 'error', text: s.noMatch });
    }
    if (r.kind === 'income') {
      return setPasteNote({
        tone: 'info',
        text: s.isIncome,
        income: {
          type: 'extra',
          amount: r.amount === null ? undefined : toInputAmount(r.amount),
          from: r.merchant ?? undefined,
        },
      });
    }
    if (r.amount !== null) setAmountText(toInputAmount(r.amount));
    if (r.merchant) setPlace(r.merchant);
    if (r.source.accounts.length > 0) {
      setPicked(cardAccount(r.source.accounts, r.merchant ? rules[placeKey(r.merchant)] : null, main ?? 'daily').account);
    }
    setSourceId(r.source.id);
    setPasteOpen(false);
    setPasteText('');
    setPasteNote(
      r.amount === null
        ? { tone: 'error', text: s.noAmount(r.source.name) }
        : {
            tone: r.unsure ? 'error' : 'info',
            text: r.unsure
              ? s.unsure(r.source.name)
              : s.filled(r.source.name),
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
          <ModeSwitch mode="spending" onChange={onMode} />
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

        {pasteOpen ? (
          <Appear style={[styles.pastePanel, { backgroundColor: theme.card, borderColor: theme.line }]}>
            <View style={styles.pasteHead}>
              <Text style={[styles.label, { color: theme.text }]}>{s.pasteTitle}</Text>
              <Pressable
                onPress={() => {
                  setPasteOpen(false);
                  setPasteNote(null);
                }}
                accessibilityRole="button"
                accessibilityLabel={common.close}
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
              placeholder={s.pastePlaceholder}
              placeholderTextColor={theme.muted}
              multiline
              autoFocus
              style={[
                styles.pasteInput,
                { color: theme.text, backgroundColor: theme.background, borderColor: theme.line },
              ]}
              accessibilityLabel={s.bankMessage}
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
                {s.readIt}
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
            <Text style={[styles.pasteRowText, { color: theme.text }]}>{s.pasteRow}</Text>
          </Pressable>
        )}
        {pasteNote && (
          <View style={styles.pasteNote}>
            <Text style={[styles.hint, { color: pasteNote.tone === 'error' ? theme.warning : theme.success, flex: 1 }]}>
              {pasteNote.text}
            </Text>
            {pasteNote.income && (
              <Pressable
                onPress={() => onIncome(pasteNote.income!)}
                accessibilityRole="button"
                style={({ pressed }) => [styles.incomeLink, { borderColor: theme.success, opacity: pressed ? 0.7 : 1 }]}
              >
                <Text style={[styles.pasteRowText, { color: theme.success, fontSize: 13 }]}>{s.recordIncome}</Text>
              </Pressable>
            )}
          </View>
        )}

        {/* Amount: big and centred, no box */}
        <Appear index={0}>
          <AmountCard
            label={s.spending}
            tone="out"
            value={amountText}
            onChangeText={setAmountText}
            onFocus={keyboard.onFocus}
            autoFocus
            error={amountCheck.ok ? null : amountCheck.error}
            note={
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
                    ? s.left(withCurrency(formatEgp(remaining)), accountNames[account])
                    : after >= 0
                      ? s.leftAfter(withCurrency(formatEgp(after)), accountNames[account])
                      : s.over(withCurrency(formatEgp(-after)), accountNames[account])}
              </Text>
            }
          />
        </Appear>

        <Appear index={1} style={{ gap: 10 }}>
          <Text style={[styles.label, { color: theme.muted }]}>{s.from}</Text>
          <View style={styles.chips}>
            {spendKeys.map((key) => {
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
                  <Text style={[styles.chipText, { color: selected && theme.dark ? theme.background : theme.text }]}>
                    {accountNames[key]}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </Appear>

        <Appear index={2} style={{ gap: 10 }}>
          <Text style={[styles.label, { color: theme.muted }]}>{s.descriptionOptional}</Text>
          <View style={[styles.placeField, { backgroundColor: theme.card, borderColor: theme.line }]}>
            <PenLine color={theme.muted} size={18} />
            <TextInput
              onFocus={keyboard.onFocus}
              value={place}
              onChangeText={setPlace}
              placeholder={s.placePlaceholder}
              placeholderTextColor={theme.muted}
              style={[styles.placeInput, { color: theme.text }]}
              returnKeyType="done"
              onSubmitEditing={save}
              accessibilityLabel={s.description}
              maxLength={60}
            />
          </View>
          <FieldError message={placeCheck.ok ? null : placeCheck.error} />
          {remembered && !picked && (
            <Text style={[styles.hint, { color: theme.muted }]}>
              {s.remembered(accountNames[remembered])}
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
              ? s.saveAmount(withCurrency(formatEgp(amount)))
              : amountText.trim()
                ? s.checkFields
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
  footer: { paddingHorizontal: SPACE.page, paddingTop: 12, borderTopWidth: 1 },
  button: { borderRadius: 16, paddingVertical: 16, alignItems: 'center' },
  buttonText: { fontFamily: fonts.bold, fontSize: 16 },
});
