import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, HandCoins, PenLine, Trash2, X } from 'lucide-react-native';
import { useEffect, useState, type ReactNode } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { AmountCard } from '../../components/AmountCard';
import { incomeIcons } from '../../components/incomeIcons';
import { incomeTitle, typeOf } from '../../core/incomeTypes';
import { payTypeSync } from '../../db/flags';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useKeyboardScroll } from '../../components/useKeyboardScroll';
import { useBottomInset } from '../../components/useBottomInset';
import { FieldError } from '../../components/FieldError';
import { Card, CARD_RADIUS, SPACE } from '../../components/ui';
import { fixedTotal, splitIncome, type AccountKey, type Plan } from '../../core/budget';
import { formatEgp, toInputAmount } from '../../core/money';
import { feeInside } from '../../core/parser';
import { checkAmount, checkName } from '../../core/validation';
import {
  deleteTransaction,
  getPlan,
  getTransaction,
  shownNote,
  unlinkDebtPayment,
  updateIncome,
  updateSpend,
  type TransactionDetail,
} from '../../db/repo';
import { fonts, useTheme } from '../../theme';
import { useAccounts } from '../../db/accounts';
import { Appear } from '../../components/motion';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { defineStrings, isArabic } from '../../i18n/lang';
import { common, withCurrency } from '../../i18n/common';

const s = defineStrings({
  en: {
    kind: { spend: 'Spending', salary: 'Salary', extra: 'Extra money', transfer: 'Moved money' },
    missing: 'This movement no longer exists',
    description: 'Description',
    spending: 'Spending',
    enterAmount: 'Enter an amount',
    from: 'From',
    optional: 'Optional',
    moneyIn: 'Money in',
    whereItGoes: 'Where it goes',
    short: (amount: string) => `${amount} short of your fixed amounts, so the shares get nothing.`,
    debtNote: 'This was paid back on a debt: changing it changes what is left on that debt.',
    offDebt: 'Off the debt',
    unlink: 'Not for this debt',
    unlinkHint: 'The money stays where it is. Only the debt goes back up.',
    oneAccountNote: (account: string) =>
      `Changing the amount keeps all of it in ${account}. Spending you already recorded stays.`,
    splitNote: 'Changing the amount splits it again with your current split. Spending you already recorded stays.',
    transferNote: 'To change a transfer, delete it and move the money again.',
    withFee: (fee: string) => `Includes the InstaPay fee, ${fee}`,
    account: 'Account',
    paidWith: 'Paid with',
    to: 'To',
    sent: 'Sent',
    arrived: 'Arrived',
    fee: 'InstaPay fee',
    bankMessage: 'Bank message',
    needsReview: 'Needs review',
    deleteTitle: { salary: 'Delete this salary?', extra: 'Delete this money in?', transfer: 'Delete this move?', spend: 'Delete this spending?' },
    deleteIncome: 'It and its split across your accounts are removed for good.',
    deleteTransfer: 'Both sides of the move are undone: the money goes back where it came from.',
    deleteSpend: 'It’s removed for good, and the money goes back to its account.',
  },
  ar: {
    kind: { spend: 'مصروف', salary: 'راتب', extra: 'دخل إضافي', transfer: 'تحويل' },
    missing: 'هذه الحركة لم تعد موجودة',
    description: 'الوصف',
    spending: 'مصروف',
    enterAmount: 'أدخل المبلغ',
    from: 'من',
    optional: 'اختياري',
    moneyIn: 'أموال واردة',
    whereItGoes: 'أين تذهب',
    short: (amount: string) => `ينقص ${amount} عن مبالغك الثابتة، لذا لا تحصل النسب على شيء.`,
    offDebt: 'خُصم من الدَّين',
    unlink: 'ليست لهذا الدَّين',
    unlinkHint: 'يبقى المال كما هو، ويرجع الدَّين فقط إلى ما كان عليه.',
    debtNote: 'هذا المبلغ سداد لدَين: تعديله يغيّر المتبقي من ذلك الدَّين.',
    oneAccountNote: (account: string) => `تعديل المبلغ يُبقيه كله في ${account}. المصروفات التي سجلتها تبقى كما هي.`,
    splitNote: 'تعديل المبلغ يعيد تقسيمه حسب تقسيمك الحالي. المصروفات التي سجلتها تبقى كما هي.',
    transferNote: 'لتعديل التحويل، احذفه وانقل المال من جديد.',
    withFee: (fee: string) => `شامل رسوم InstaPay: ${fee}`,
    account: 'الحساب',
    paidWith: 'وسيلة الدفع',
    to: 'إلى',
    sent: 'المبلغ المُرسَل',
    arrived: 'المبلغ الواصل',
    fee: 'رسوم InstaPay',
    bankMessage: 'رسالة البنك',
    needsReview: 'يحتاج مراجعة',
    deleteTitle: { salary: 'حذف هذا الراتب؟', extra: 'حذف هذا الدخل؟', transfer: 'حذف هذا التحويل؟', spend: 'حذف هذا المصروف؟' },
    deleteIncome: 'سيُحذف نهائيًا مع تقسيمه على حساباتك.',
    deleteTransfer: 'يُلغى التحويل من الطرفين: يعود المال إلى حيث كان.',
    deleteSpend: 'سيُحذف نهائيًا، ويعود المال إلى حسابه.',
  },
});

export default function TransactionScreen() {
  const theme = useTheme();
  const keyboard = useKeyboardScroll();
  const { names: accountNames, colors: accountColors, spendKeys } = useAccounts();
  const insets = useSafeAreaInsets();
  const bottomInset = useBottomInset();
  const db = useSQLiteContext();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [t, setT] = useState<TransactionDetail | null | undefined>(undefined);
  const [amountText, setAmountText] = useState('');
  const [account, setAccount] = useState<AccountKey>('daily');
  const [place, setPlace] = useState('');
  const [confirming, setConfirming] = useState(false);
  // It opens as a receipt of what happened; Edit turns it into the form.
  const [editing, setEditing] = useState(false);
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
        <Text style={[styles.title, { color: theme.text }]}>{s.missing}</Text>
        <Pressable onPress={close} style={[styles.button, { backgroundColor: theme.text }]}>
          <Text style={[styles.buttonText, { color: theme.background }]}>{common.back}</Text>
        </Pressable>
      </View>
    );
  }

  const isIncome = t.kind === 'salary' || t.kind === 'extra';
  const editable = t.kind !== 'transfer';
  const amountCheck = checkAmount(amountText);
  const placeCheck = checkName(place, s.description, { optional: true });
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

  /** Linked to the debt by mistake: it goes back to plain spending or income. */
  async function unlink() {
    await unlinkDebtPayment(db, t!.id);
    if (Platform.OS !== 'web') Haptics.selectionAsync();
    close();
  }

  async function remove() {
    setConfirming(false);
    await deleteTransaction(db, t!.id);
    if (Platform.OS !== 'web') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    close();
  }

  const when = new Date(t.created_at).toLocaleString(isArabic ? 'ar-EG-u-nu-latn' : 'en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  });

  function cancel() {
    setAmountText(t!.amount === null ? '' : toInputAmount(t!.amount));
    if (t!.account_key) setAccount(t!.account_key);
    setPlace(t!.merchant ?? '');
    setEditing(false);
  }

  const varies = payTypeSync() === 'varies';
  const moved = t.kind === 'transfer';
  const into = moved ? t.children[0] : undefined;
  const message = t.raw_text ?? t.children.find((c) => c.raw_text)?.raw_text ?? null;
  // The sender's fee: inside a payment's amount; for a move, the gap between what left and what arrived.
  const fee = moved
    ? Math.max(0, (t.amount ?? 0) - (into?.amount ?? t.amount ?? 0))
    : t.kind === 'spend'
      ? feeInside(t.raw_text, t.amount)
      : 0;
  const kindTitle =
    t.kind === 'salary' || t.kind === 'extra' ? incomeTitle(t.kind, t.income_type ?? null, null, varies) : s.kind[t.kind];
  // The same name and icon as its row in Activity. A move read from bank messages keeps the other bank in its note.
  const title =
    t.kind === 'salary' || t.kind === 'extra'
      ? incomeTitle(t.kind, t.income_type ?? null, t.merchant, varies)
      : moved
        ? ((message ? null : shownNote(t.merchant)) ?? kindTitle)
        : (t.merchant ?? kindTitle);
  const incomeType =
    t.kind === 'salary' || t.kind === 'extra' ? (t.debt_id ? 'payback' : typeOf(t.kind, t.income_type ?? null)) : null;
  const Icon = incomeType
    ? incomeIcons[incomeType]
    : t.debt_id
      ? HandCoins
      : moved
        ? ArrowLeftRight
        : t.direction === 'out'
          ? ArrowUpRight
          : ArrowDownLeft;
  const tint = isIncome ? theme.success : t.debt_id ? theme.warning : t.account_key ? accountColors[t.account_key] : theme.muted;

  // What the receipt lists under the amount.
  const rows: ReactNode[] = [];
  if (t.kind === 'spend') {
    if (t.account_key) {
      rows.push(<Row key="account" label={s.account} value={accountNames[t.account_key]} dot={accountColors[t.account_key]} />);
    }
    if (t.source_name) rows.push(<Row key="card" label={s.paidWith} value={t.source_name} />);
    if (fee > 0) {
      rows.push(<Row key="sent" label={s.sent} value={formatEgp((t.amount ?? 0) - fee)} />);
      rows.push(<Row key="fee" label={s.fee} value={formatEgp(fee)} />);
    }
  } else if (moved) {
    // Each side's card, or the bank that texted about a side with no card of yours.
    const fromCard = t.source_name ?? (message ? t.merchant : null);
    const toCard = into?.source_name ?? (message && t.source_name ? t.merchant : null);
    if (t.account_key) {
      rows.push(<Row key="from" label={s.from} value={accountNames[t.account_key]} dot={accountColors[t.account_key]} sub={fromCard} />);
    }
    if (into) {
      rows.push(<Row key="to" label={s.to} value={accountNames[into.account_key]} dot={accountColors[into.account_key]} sub={toCard} />);
    }
    if (fee > 0 && into) {
      rows.push(<Row key="arrived" label={s.arrived} value={formatEgp(into.amount)} />);
      rows.push(<Row key="fee" label={s.fee} value={formatEgp(fee)} />);
    }
  } else {
    for (const c of t.children.filter((part) => part.amount > 0)) {
      rows.push(<Row key={c.account_key} label={accountNames[c.account_key]} lead={accountColors[c.account_key]} value={formatEgp(c.amount)} />);
    }
  }

  if (t.debt_paid !== null) rows.push(<Row key="debt" label={s.offDebt} value={formatEgp(t.debt_paid)} />);

  return (
    <View style={[styles.sheet, { backgroundColor: theme.background, paddingTop: insets.top }]}>
      <ScrollView {...keyboard.scrollProps} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.header}>
          <View style={{ flex: 1 }}>
            {editing && (
              <>
                <Text style={[styles.title, { color: theme.text }]}>{kindTitle}</Text>
                <Text style={[styles.when, { color: theme.muted }]}>{when}</Text>
              </>
            )}
          </View>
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

        {!editing ? (
          <>
            <Appear index={0}>
              <View style={[styles.receipt, { backgroundColor: theme.card, borderColor: theme.line }]}>
                <View style={styles.hero}>
                  <View style={[styles.heroIcon, { backgroundColor: theme.raised }]}>
                    <Icon size={24} color={tint} />
                  </View>
                  <Text style={[styles.heroTitle, { color: theme.text }]} numberOfLines={2}>
                    {title}
                  </Text>
                  <Text
                    style={[styles.bigAmount, { color: isIncome ? theme.success : theme.text }]}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                  >
                    {/* A message whose amount couldn't be read: no number to show until it's entered. */}
                    {t.amount === null ? (
                      '—'
                    ) : (
                      <>
                        {isArabic ? '\u200E' : ''}
                        {moved ? '' : t.direction === 'out' ? '−' : '+'}
                        {formatEgp(t.amount)} <Text style={[styles.currency, { color: theme.muted }]}>{common.currency}</Text>
                      </>
                    )}
                  </Text>
                  <Text style={[styles.when, { color: theme.muted }]}>{when}</Text>
                  {t.status === 'review' && <Text style={[styles.when, { color: theme.warning }]}>{s.needsReview}</Text>}
                </View>
                {rows.length > 0 && (
                  <>
                    <Dashes />
                    <View style={styles.rows}>{rows}</View>
                  </>
                )}
              </View>
            </Appear>

            {message && (
              <View style={{ gap: 10 }}>
                <Text style={[styles.label, { color: theme.muted }]}>{s.bankMessage}</Text>
                <Text selectable style={[styles.message, { color: theme.muted, backgroundColor: theme.card, borderColor: theme.line }]}>
                  {message.trim()}
                </Text>
              </View>
            )}
            {moved && <Text style={[styles.note, { color: theme.muted }]}>{s.transferNote}</Text>}
            {/* Only what was linked: a payment recorded from Debts is deleted instead. */}
            {t.debt_id !== null && (t.debt_paid !== null || t.raw_text !== null) && (
              <View style={{ gap: 8 }}>
                <Pressable
                  onPress={unlink}
                  accessibilityRole="button"
                  style={({ pressed }) => [styles.outlineButton, { borderColor: theme.line, opacity: pressed ? 0.8 : 1 }]}
                >
                  <Text style={[styles.outlineText, { color: theme.text }]}>{s.unlink}</Text>
                </Pressable>
                <Text style={[styles.note, { color: theme.muted }]}>{s.unlinkHint}</Text>
              </View>
            )}
          </>
        ) : t.kind === 'spend' ? (
          <>
            <Appear index={0}>
              <AmountCard
                label={s.spending}
                tone="out"
                value={amountText}
                onChangeText={setAmountText}
                onFocus={keyboard.onFocus}
                error={amountCheck.ok ? null : (amountCheck.error ?? s.enterAmount)}
                note={
                  fee > 0 && (
                    <Text style={[styles.feeNote, { color: theme.muted }]}>{s.withFee(withCurrency(formatEgp(fee)))}</Text>
                  )
                }
              />
            </Appear>

            <View style={{ gap: 10 }}>
              <Text style={[styles.label, { color: theme.muted }]}>{s.from}</Text>
              <View style={styles.chips}>
                {/* A spend on a deleted account still shows (and keeps) that account. */}
                {(spendKeys.includes(account) ? spendKeys : [...spendKeys, account]).map((key) => {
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
                      <Text style={[styles.chipText, { color: selected && theme.dark ? theme.background : theme.text }]}>
                        {accountNames[key]}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View style={{ gap: 10 }}>
              <Text style={[styles.label, { color: theme.muted }]}>{s.description}</Text>
              <View style={[styles.placeField, { backgroundColor: theme.card, borderColor: theme.line }]}>
                <PenLine color={theme.muted} size={18} />
                <TextInput
                  onFocus={keyboard.onFocus}
                  value={place}
                  onChangeText={setPlace}
                  placeholder={s.optional}
                  placeholderTextColor={theme.muted}
                  style={[styles.placeInput, { color: theme.text }]}
                  maxLength={60}
                  accessibilityLabel={s.description}
                />
              </View>
              <FieldError message={placeCheck.ok ? null : placeCheck.error} />
            </View>
          </>
        ) : (
          <>
            <Appear index={0}>
              <AmountCard
                label={s.moneyIn}
                tone="in"
                value={amountText}
                onChangeText={setAmountText}
                onFocus={keyboard.onFocus}
                error={amountCheck.ok ? null : (amountCheck.error ?? s.enterAmount)}
              />
            </Appear>

            {amountCheck.ok && split.length > 0 && (
              <View style={{ gap: 10 }}>
                <Text style={[styles.label, { color: theme.muted }]}>{s.whereItGoes}</Text>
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
                    {s.short(withCurrency(formatEgp(short)))}
                  </Text>
                )}
              </View>
            )}

            <Text style={[styles.note, { color: theme.muted }]}>
              {t.debt_id !== null
                ? s.debtNote
                : t.one_account
                  ? s.oneAccountNote(accountNames[t.one_account])
                  : s.splitNote}
            </Text>
          </>
        )}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: Math.max(bottomInset, 16), borderTopColor: theme.line }]}>
        {editing ? (
          <>
            <Pressable
              onPress={cancel}
              accessibilityRole="button"
              style={({ pressed }) => [styles.outlineButton, { borderColor: theme.line, opacity: pressed ? 0.8 : 1 }]}
            >
              <Text style={[styles.outlineText, { color: theme.text }]}>{common.cancel}</Text>
            </Pressable>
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
                {changed ? common.saveChanges : common.noChanges}
              </Text>
            </Pressable>
          </>
        ) : (
          <>
            <Pressable
              onPress={() => setConfirming(true)}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.outlineButton,
                !editable && { flex: 1 },
                { borderColor: theme.danger, opacity: pressed ? 0.8 : 1 },
              ]}
            >
              <Trash2 color={theme.danger} size={16} />
              <Text style={[styles.outlineText, { color: theme.danger }]}>{common.delete}</Text>
            </Pressable>
            {editable && (
              <Pressable
                onPress={() => setEditing(true)}
                accessibilityRole="button"
                style={({ pressed }) => [styles.button, { flex: 1, backgroundColor: theme.text, opacity: pressed ? 0.85 : 1 }]}
              >
                <Text style={[styles.buttonText, { color: theme.background }]}>{common.edit}</Text>
              </Pressable>
            )}
          </>
        )}
      </View>
      <ConfirmDialog
        visible={confirming}
        Icon={Trash2}
        title={s.deleteTitle[t.kind]}
        body={
          t.kind === 'salary' || t.kind === 'extra'
            ? s.deleteIncome
            : t.kind === 'transfer'
              ? s.deleteTransfer
              : s.deleteSpend
        }
        confirmLabel={common.delete}
        onCancel={() => setConfirming(false)}
        onConfirm={remove}
      />
    </View>
  );
}

/**
 * One line of the receipt: what it is on one side, its value on the other.
 * `lead`: an account's colour before the label; `dot`: before the value. `sub`: a quieter second line under the value.
 */
function Row({ label, value, sub, dot, lead }: { label: string; value: string; sub?: string | null; dot?: string; lead?: string }) {
  const theme = useTheme();
  return (
    <View style={styles.row}>
      <View style={styles.rowSide}>
        {lead && <View style={[styles.chipDot, { backgroundColor: lead }]} />}
        <Text style={[styles.rowLabel, { color: lead ? theme.text : theme.muted }]}>{label}</Text>
      </View>
      <View style={styles.rowValue}>
        <View style={styles.rowSide}>
          {dot && <View style={[styles.chipDot, { backgroundColor: dot }]} />}
          <Text style={[styles.rowText, { color: theme.text }]} numberOfLines={1}>
            {value}
          </Text>
        </View>
        {sub ? (
          <Text style={[styles.rowSub, { color: theme.muted }]} numberOfLines={1}>
            {sub}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

/** A receipt's dashed rule. Drawn as pieces: a dashed border on one side isn't dependable on Android. */
function Dashes() {
  const theme = useTheme();
  return (
    <View style={styles.dashes} accessible={false}>
      {Array.from({ length: 36 }, (_, i) => (
        <View key={i} style={[styles.dash, { backgroundColor: theme.line }]} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: { flex: 1 },
  missing: { flex: 1, padding: SPACE.page, justifyContent: 'center', gap: 16 },
  content: { padding: SPACE.page, gap: SPACE.block },
  header: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
  title: { fontFamily: fonts.bold, fontSize: 20 },
  when: { fontFamily: fonts.regular, fontSize: 13, marginTop: 2 },
  close: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  receipt: { borderWidth: 1, borderRadius: CARD_RADIUS, padding: SPACE.inner, gap: SPACE.inner },
  hero: { alignItems: 'center', gap: 4, paddingTop: 10, paddingBottom: 6 },
  heroIcon: { width: 52, height: 52, borderRadius: 16, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  heroTitle: { fontFamily: fonts.medium, fontSize: 16, textAlign: 'center' },
  bigAmount: { fontFamily: fonts.bold, fontSize: 42, textAlign: 'center', alignSelf: 'stretch' },
  dashes: { flexDirection: 'row', gap: 4 },
  dash: { flex: 1, height: 1.5, borderRadius: 1 },
  rows: { gap: 14, paddingBottom: 2 },
  row: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16 },
  rowSide: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rowLabel: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 21 },
  rowValue: { flexShrink: 1, alignItems: 'flex-end', gap: 2 },
  rowText: { fontFamily: fonts.medium, fontSize: 15, lineHeight: 21 },
  rowSub: { fontFamily: fonts.regular, fontSize: 12.5 },
  message: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 20, borderWidth: 1, borderRadius: 14, padding: 14 },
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
  splitRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48 },
  splitName: { flex: 1, fontFamily: fonts.medium, fontSize: 15 },
  splitAmount: { fontFamily: fonts.bold, fontSize: 15 },
  note: { fontFamily: fonts.regular, fontSize: 13, textAlign: 'center', lineHeight: 19 },
  feeNote: { fontFamily: fonts.regular, fontSize: 13 },
  footer: { flexDirection: 'row', gap: 10, paddingHorizontal: SPACE.page, paddingTop: 12, borderTopWidth: 1 },
  outlineButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1.5,
    borderRadius: 16,
    paddingVertical: 15,
    paddingHorizontal: 18,
  },
  outlineText: { fontFamily: fonts.bold, fontSize: 15 },
  button: { borderRadius: 16, paddingVertical: 16, alignItems: 'center' },
  buttonText: { fontFamily: fonts.bold, fontSize: 16 },
});
