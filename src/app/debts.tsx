import * as Haptics from 'expo-haptics';
import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import {
  ArrowDownLeft,
  ArrowUpRight,
  CalendarDays,
  Check,
  HandCoins,
  Plus,
  Trash2,
  X,
  type LucideIcon,
} from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { Keyboard, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { KeyboardRoom } from '../components/KeyboardRoom';
import { CalendarPicker } from '../components/CalendarPicker';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { SamePaymentDialog, type PaymentQuestion } from '../components/SamePaymentDialog';
import { EmptyState } from '../components/EmptyState';
import { FieldError } from '../components/FieldError';
import { Appear } from '../components/motion';
import { ProgressBar } from '../components/ProgressBar';
import { Card, PAGE_PADDING, Section, SubHeader, SPACE } from '../components/ui';
import { useKeyboardScroll } from '../components/useKeyboardScroll';
import type { AccountKey } from '../core/budget';
import { checkDebtPayment, debtLeft, debtTotals, likelyPayments, paidBy, type Debt, type DebtDirection, type Movement } from '../core/debts';
import { dueLabel } from '../core/expected';
import { formatEgp, toInputAmount } from '../core/money';
import { formatDate } from '../core/reminders';
import { todayIso } from '../core/subscriptions';
import { checkAmount, checkName } from '../core/validation';
import { useAccounts } from '../db/accounts';
import { rescheduleNotifications } from '../db/notifications';
import {
  addDebt,
  addToDebt,
  deleteDebt,
  findRecordedPayment,
  getDebtPayments,
  getDebts,
  linkDebtPayment,
  payDebt,
  updateDebt,
  type DebtInput,
} from '../db/repo';
import { common, withCurrency } from '../i18n/common';
import { defineStrings } from '../i18n/lang';
import { fonts, statusColors, useTheme } from '../theme';

const s = defineStrings({
  en: {
    weekdays: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
    iOwe: 'I owe',
    iOweHint: 'You pay it back',
    owedToMe: 'Owed to me',
    owedToMeHint: 'Someone pays you back',
    name: 'Name',
    description: 'Description',
    amountRequired: 'Amount is required',
    alreadyPaid: (amount: string) => `Already paid ${amount} of it`,
    editDebt: 'Edit debt',
    newDebt: 'New debt',
    whoYouOwe: 'Who you owe',
    whoOwesYou: 'Who owes you',
    namePlaceholder: 'e.g. Ahmed',
    amountLabel: `Amount in ${common.currency}`,
    amountPlaceholder: 'e.g. 3000',
    payBy: 'Pay by',
    paysBackBy: 'Pays you back by',
    payByA11y: 'Pay by date, optional',
    paysBackByA11y: 'Pays you back by date, optional',
    pickDate: 'Pick a date (optional)',
    clearDate: 'Clear the date',
    notePlaceholder: "What it's for (optional)",
    noteA11y: 'Description, optional',
    addDebt: 'Add debt',
    enterAmount: 'Enter an amount',
    amountToPay: 'Amount to pay',
    amountBack: 'Amount you got back',
    upTo: (amount: string) => `Up to ${amount}`,
    payA11y: (name: string) => `Amount to pay ${name}`,
    backA11y: (name: string) => `Amount ${name} paid back`,
    from: 'From',
    into: 'Into',
    pay: 'Pay',
    editName: (name: string) => `Edit ${name}`,
    paidOff: 'Paid off',
    left: `${common.currency} left`,
    paidOf: (paid: string, total: string) => `Paid ${paid} of ${total}`,
    payName: (name: string) => `Pay ${name}`,
    namePaidBack: (name: string) => `${name} paid you back`,
    gotPaidBack: 'Got paid back',
    youOwe: 'You owe',
    owedToYou: 'Owed to you',
    title: 'Debts',
    subtitle: "What you owe and what's owed to you",
    emptyTitle: 'No debts',
    emptyBody: 'Add money you owe or money someone owes you, then record each payment as it happens.',
    addADebt: 'Add a debt',
    tapIt: 'Tap it to edit.',
    tapOne: 'Tap one to edit it.',
    deleteName: (name: string) => `Delete ${name}?`,
    thisDebt: 'this debt',
    addMore: 'Add more',
    addMoreA11y: (name: string) => `Add more to the debt with ${name}`,
    amountToAdd: 'Amount to add',
    alreadyTitle: 'Already in the app?',
    alreadyHint: 'If your bank or you already added this payment, tap it so it counts once.',
    bankMessage: 'Bank message',
    addedByYou: 'Added by you',
    showMore: 'Show more',
    offDebt: (amount: string) => `${amount} comes off the debt. Nothing new is taken or added.`,
    newLeft: (amount: string) => `Left after this: ${amount}`,
    deleteBody: 'Payments you already made stay in Activity.',
  },
  ar: {
    weekdays: ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'],
    iOwe: 'عليّ دَين',
    iOweHint: 'أنت تسدّده',
    owedToMe: 'لي دَين',
    owedToMeHint: 'شخص يردّه لك',
    name: 'الاسم',
    description: 'الوصف',
    amountRequired: 'المبلغ مطلوب',
    alreadyPaid: (amount: string) => `دُفع منه ${amount} بالفعل`,
    editDebt: 'تعديل الدَّين',
    newDebt: 'دَين جديد',
    whoYouOwe: 'لمن عليك الدَّين',
    whoOwesYou: 'مَن عليه الدَّين لك',
    namePlaceholder: 'مثلًا: أحمد',
    amountLabel: `المبلغ (${common.currency})`,
    amountPlaceholder: 'مثلًا: 3000',
    payBy: 'السداد قبل',
    paysBackBy: 'يردّه قبل',
    payByA11y: 'تاريخ السداد، اختياري',
    paysBackByA11y: 'تاريخ الرد، اختياري',
    pickDate: 'اختر تاريخًا (اختياري)',
    clearDate: 'مسح التاريخ',
    notePlaceholder: 'لأي شيء (اختياري)',
    noteA11y: 'الوصف، اختياري',
    addDebt: 'إضافة الدَّين',
    enterAmount: 'أدخل مبلغًا',
    amountToPay: 'المبلغ المدفوع',
    amountBack: 'المبلغ الذي استرددته',
    upTo: (amount: string) => `حتى ${amount}`,
    payA11y: (name: string) => `المبلغ المدفوع إلى ${name}`,
    backA11y: (name: string) => `المبلغ الذي ردّه ${name}`,
    from: 'من',
    into: 'إلى',
    pay: 'ادفع',
    editName: (name: string) => `تعديل ${name}`,
    paidOff: 'مسدَّد',
    left: `${common.currency} متبقية`,
    paidOf: (paid: string, total: string) => `دُفع ${paid} من ${total}`,
    payName: (name: string) => `ادفع لـ${name}`,
    namePaidBack: (name: string) => `${name} ردّ لك المال`,
    gotPaidBack: 'استرددت المال',
    youOwe: 'ديون عليك',
    owedToYou: 'ديون لك',
    title: 'الديون',
    subtitle: 'ما عليك وما لك',
    emptyTitle: 'لا توجد ديون',
    emptyBody: 'أضف مبلغًا عليك أو مبلغًا لك عند شخص، ثم سجّل كل دفعة عند حدوثها.',
    addADebt: 'إضافة دَين',
    tapIt: 'اضغط عليه للتعديل.',
    tapOne: 'اضغط على أي دَين لتعديله.',
    deleteName: (name: string) => `حذف ${name}؟`,
    thisDebt: 'هذا الدَّين',
    addMore: 'زيادة الدَّين',
    addMoreA11y: (name: string) => `زيادة الدَّين مع ${name}`,
    amountToAdd: 'المبلغ المضاف',
    alreadyTitle: 'موجودة في التطبيق بالفعل؟',
    alreadyHint: 'إذا سجّل البنك أو سجّلت أنت هذه الدفعة من قبل، فاضغط عليها لتُحسب مرة واحدة.',
    bankMessage: 'رسالة من البنك',
    addedByYou: 'أضفتها بنفسك',
    showMore: 'عرض المزيد',
    offDebt: (amount: string) => `يقلّ الدَّين بمقدار ${amount}، ولا يُخصم أو يُضاف شيء جديد.`,
    newLeft: (amount: string) => `المتبقي بعدها: ${amount}`,
    deleteBody: 'الدفعات التي سجّلتها تبقى في النشاط.',
  },
});

/** Past payments listed before "Show more". */
const MOVED_SHOWN = 3;

const CONTROL = 48; // height of every field and button

/** "2027-01-05" → "Tue 5 Jan 2027". */
function longDate(iso: string) {
  const [y, m, d] = iso.split('-').map(Number);
  return `${s.weekdays[new Date(y, m - 1, d).getDay()]} ${formatDate(iso)}`;
}

const directions: { direction: DebtDirection; label: string; hint: string; Icon: LucideIcon }[] = [
  { direction: 'owe', label: s.iOwe, hint: s.iOweHint, Icon: ArrowUpRight },
  { direction: 'owed', label: s.owedToMe, hint: s.owedToMeHint, Icon: ArrowDownLeft },
];

/** What you add is an amount like any other, and so is the total it makes. */
function checkAddition(text: string, d: Debt) {
  const check = checkAmount(text);
  const total = check.ok ? checkAmount(toInputAmount(d.total + check.value)) : check;
  return total.ok ? check : total;
}

type Form = {
  id: number | null; // null: a new debt
  direction: DebtDirection;
  name: string;
  total: string;
  dueOn: string | null;
  note: string;
};

const emptyForm = (): Form => ({ id: null, direction: 'owe', name: '', total: '', dueOn: null, note: '' });

const formOf = (d: Debt): Form => ({
  id: d.id,
  direction: d.direction,
  name: d.name,
  total: toInputAmount(d.total),
  dueOn: d.dueOn,
  note: d.note ?? '',
});

/** Money you owe and money owed to you. Adding one moves nothing; paying it does. */
export default function DebtsScreen() {
  const theme = useTheme();
  const keyboard = useKeyboardScroll();
  const db = useSQLiteContext();
  const { names, colors, spendKeys, main } = useAccounts();
  const [debts, setDebts] = useState<Debt[]>([]);
  const [form, setForm] = useState<Form | null>(null);
  const [tried, setTried] = useState(false);
  const [paying, setPaying] = useState<{
    id: number;
    text: string;
    account: AccountKey;
    tried: boolean;
    /** Money that already moved and may be this payment, the one you tapped, and how many are shown. */
    moved: Movement[];
    picked: number | null;
    shown: number;
  } | null>(null);
  const [adding, setAdding] = useState<{ id: number; text: string; tried: boolean } | null>(null);
  // Your bank's message, or you, may have counted this payment already: ask before taking it twice.
  const [question, setQuestion] = useState<PaymentQuestion | null>(null);
  const [deleting, setDeleting] = useState<number | null>(null);
  const [pickingDate, setPickingDate] = useState(false);

  const load = useCallback(() => getDebts(db).then(setDebts), [db]);
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  async function changed() {
    await load();
    rescheduleNotifications(db, names);
  }

  // Add / edit form checks
  const original = form?.id != null ? debts.find((d) => d.id === form.id) : undefined;
  const nameCheck = checkName(form?.name ?? '', s.name, { max: 40 });
  const totalCheck = checkAmount(form?.total ?? '');
  const noteCheck = checkName(form?.note ?? '', s.description, { optional: true, max: 200 });
  const errors = {
    name: !nameCheck.ok && (tried || form?.name !== '') ? nameCheck.error : null,
    total: !totalCheck.ok
      ? (totalCheck.error ?? (tried ? s.amountRequired : null))
      : original && totalCheck.value < original.paid
        ? s.alreadyPaid(withCurrency(formatEgp(original.paid)))
        : null,
    note: noteCheck.ok ? null : noteCheck.error,
  };
  const input: DebtInput | null =
    form && nameCheck.ok && nameCheck.value && totalCheck.ok && !errors.total && noteCheck.ok
      ? {
          name: nameCheck.value,
          direction: form.direction,
          total: totalCheck.value,
          dueOn: form.dueOn,
          note: noteCheck.value,
        }
      : null;
  const dirty =
    !original ||
    !input ||
    input.name !== original.name ||
    input.direction !== original.direction ||
    input.total !== original.total ||
    input.dueOn !== original.dueOn ||
    input.note !== original.note;

  function openForm(next: Form | null) {
    setForm(next);
    setTried(false);
    setPaying(null);
    setAdding(null);
  }

  async function save() {
    setTried(true);
    if (!form || !input || !dirty) return;
    if (form.id === null) await addDebt(db, input);
    else await updateDebt(db, form.id, input);
    openForm(null);
    await changed();
  }

  async function remove(id: number) {
    setDeleting(null);
    await deleteDebt(db, id);
    openForm(null);
    await changed();
  }

  async function startPay(d: Debt) {
    const moved = await getDebtPayments(db, d.direction);
    openForm(null);
    setPaying({
      id: d.id,
      text: toInputAmount(debtLeft(d)),
      account: main ?? 'daily',
      tried: false,
      moved,
      picked: null,
      shown: MOVED_SHOWN,
    });
  }

  function startAdding(d: Debt) {
    openForm(null);
    setAdding({ id: d.id, text: '', tried: false });
  }

  async function addMore(d: Debt) {
    if (!adding) return;
    const check = checkAddition(adding.text, d);
    if (!check.ok) return setAdding({ ...adding, tried: true });
    await addToDebt(db, d.id, check.value);
    await paymentSaved();
  }

  async function pay(d: Debt) {
    if (!paying) return;
    const check = checkAmount(paying.text);
    if (!check.ok || checkDebtPayment(check.value, d)) return setPaying({ ...paying, tried: true });
    if (paying.picked !== null) await linkDebtPayment(db, d, paying.picked, paying.account, check.value);
    else {
      const payment = await findRecordedPayment(db, d.direction, check.value);
      if (payment) return setQuestion({ debt: d, amount: check.value, account: paying.account, payment });
      await payDebt(db, d, check.value, paying.account);
    }
    await paymentSaved();
  }

  async function paymentSaved() {
    if (Platform.OS !== 'web') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    openForm(null);
    await changed();
  }

  const today = todayIso();
  const totals = debtTotals(debts);
  const field = [styles.input, { color: theme.text, backgroundColor: theme.background, borderColor: theme.line }];

  function renderForm() {
    if (!form) return null;
    const editing = form.id !== null;
    const owe = form.direction === 'owe';
    return (
      <View key="form" style={styles.form}>
        <View style={styles.formHead}>
          <Text style={[styles.formTitle, { color: theme.text }]}>{editing ? s.editDebt : s.newDebt}</Text>
          <Pressable onPress={() => openForm(null)} accessibilityRole="button" accessibilityLabel={common.cancel} hitSlop={10}>
            <X color={theme.muted} size={18} />
          </Pressable>
        </View>

        <View style={styles.tiles}>
          {directions.map(({ direction, label, hint, Icon }) => {
            const selected = direction === form.direction;
            const tone = direction === 'owe' ? theme.warning : theme.success;
            return (
              <Pressable
                key={direction}
                onPress={() => setForm({ ...form, direction })}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                accessibilityLabel={`${label}: ${hint}`}
                style={({ pressed }) => [
                  styles.tile,
                  {
                    backgroundColor: selected ? theme.raised : theme.card,
                    borderColor: selected ? tone : theme.line,
                    transform: [{ scale: pressed ? 0.98 : 1 }],
                  },
                ]}
              >
                <View style={[styles.tileIcon, { backgroundColor: selected ? tone : theme.raised }]}>
                  <Icon color={selected ? theme.background : theme.muted} size={18} />
                </View>
                <Text style={[styles.tileTitle, { color: theme.text }]}>{label}</Text>
                <Text style={[styles.meta, { color: theme.muted }]}>{hint}</Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.field}>
          <Text style={[styles.label, { color: theme.muted }]}>{owe ? s.whoYouOwe : s.whoOwesYou}</Text>
          <TextInput
            onFocus={keyboard.onFocus}
            value={form.name}
            onChangeText={(name) => setForm({ ...form, name })}
            placeholder={s.namePlaceholder}
            placeholderTextColor={theme.muted}
            style={[field, errors.name && styles.invalid]}
            maxLength={40}
            accessibilityLabel={owe ? s.whoYouOwe : s.whoOwesYou}
          />
          <FieldError message={errors.name} />
        </View>

        <View style={styles.field}>
          <Text style={[styles.label, { color: theme.muted }]}>{s.amountLabel}</Text>
          <TextInput
            onFocus={keyboard.onFocus}
            value={form.total}
            onChangeText={(total) => setForm({ ...form, total })}
            placeholder={s.amountPlaceholder}
            placeholderTextColor={theme.muted}
            keyboardType="decimal-pad"
            style={[field, errors.total && styles.invalid]}
            accessibilityLabel={s.amountLabel}
          />
          <FieldError message={errors.total} />
        </View>

        <View style={styles.field}>
          <Text style={[styles.label, { color: theme.muted }]}>{owe ? s.payBy : s.paysBackBy}</Text>
          <View style={[styles.dateField, { backgroundColor: theme.background, borderColor: theme.line }]}>
            <Pressable
              onPress={() => {
                Keyboard.dismiss();
                setPickingDate(true);
              }}
              accessibilityRole="button"
              accessibilityLabel={owe ? s.payByA11y : s.paysBackByA11y}
              style={({ pressed }) => [styles.datePick, { opacity: pressed ? 0.7 : 1 }]}
            >
              <CalendarDays color={theme.muted} size={18} />
              <Text style={[styles.dateText, { color: form.dueOn ? theme.text : theme.muted }]}>
                {form.dueOn ? longDate(form.dueOn) : s.pickDate}
              </Text>
            </Pressable>
            {form.dueOn && (
              <Pressable
                onPress={() => setForm({ ...form, dueOn: null })}
                accessibilityRole="button"
                accessibilityLabel={s.clearDate}
                hitSlop={10}
              >
                <X color={theme.muted} size={18} />
              </Pressable>
            )}
          </View>
        </View>

        <View style={styles.field}>
          <Text style={[styles.label, { color: theme.muted }]}>{s.description}</Text>
          <TextInput
            onFocus={keyboard.onFocus}
            value={form.note}
            onChangeText={(note) => setForm({ ...form, note })}
            placeholder={s.notePlaceholder}
            placeholderTextColor={theme.muted}
            multiline
            maxLength={200}
            textAlignVertical="top"
            style={[field, styles.note, errors.note && styles.invalid]}
            accessibilityLabel={s.noteA11y}
          />
          <FieldError message={errors.note} />
        </View>

        <View style={styles.actionRow}>
          <Pressable
            onPress={save}
            disabled={editing && !dirty}
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.addButton,
              {
                backgroundColor: theme.text,
                opacity: (tried && !input) || (editing && !dirty) ? 0.4 : pressed ? 0.85 : 1,
              },
            ]}
          >
            <Text style={[styles.addButtonText, { color: theme.background }]}>
              {!editing ? s.addDebt : dirty ? common.saveChanges : common.noChanges}
            </Text>
          </Pressable>
          {editing && (
            <Pressable
              onPress={() => setDeleting(form.id)}
              accessibilityRole="button"
              accessibilityLabel={common.delete}
              style={({ pressed }) => [styles.iconAction, { borderColor: theme.danger, opacity: pressed ? 0.8 : 1 }]}
            >
              <Trash2 color={theme.danger} size={20} />
            </Pressable>
          )}
        </View>
      </View>
    );
  }

  function renderPay(d: Debt) {
    if (!paying) return null;
    const owe = d.direction === 'owe';
    const check = checkAmount(paying.text);
    const error = !check.ok
      ? (check.error ?? (paying.tried ? s.enterAmount : null))
      : checkDebtPayment(check.value, d);
    const amountLabel = check.ok ? ` ${withCurrency(formatEgp(check.value))}` : '';
    // The likely ones first, then the rest, newest first.
    const likely = check.ok ? likelyPayments(paying.moved, check.value, Date.now()) : [];
    const moved = [...likely, ...paying.moved.filter((m) => !likely.includes(m))];
    const picked = moved.find((m) => m.id === paying.picked);
    return (
      <View style={styles.payForm}>
        <View style={styles.field}>
          <Text style={[styles.label, { color: theme.muted }]}>{owe ? s.amountToPay : s.amountBack}</Text>
          <TextInput
            onFocus={keyboard.onFocus}
            value={paying.text}
            onChangeText={(text) => setPaying({ ...paying, text })}
            placeholder={s.upTo(formatEgp(debtLeft(d)))}
            placeholderTextColor={theme.muted}
            keyboardType="decimal-pad"
            autoFocus
            style={[field, error && styles.invalid]}
            accessibilityLabel={owe ? s.payA11y(d.name) : s.backA11y(d.name)}
          />
          <FieldError message={error} />
        </View>
        <View style={styles.field}>
          <Text style={[styles.label, { color: theme.muted }]}>{owe ? s.from : s.into}</Text>
          <View style={styles.chips}>
            {spendKeys.map((key) => {
              const selected = key === paying.account;
              return (
                <Pressable
                  key={key}
                  onPress={() => setPaying({ ...paying, account: key })}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                  style={[
                    styles.chip,
                    {
                      borderColor: selected ? colors[key] : theme.line,
                      backgroundColor: selected ? colors[key] : theme.card,
                    },
                  ]}
                >
                  {!selected && <View style={[styles.chipDot, { backgroundColor: colors[key] }]} />}
                  <Text style={[styles.chipText, { color: selected ? (theme.dark ? theme.background : theme.text) : theme.text }]}>
                    {names[key]}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
        {moved.length > 0 && (
          <View style={styles.field}>
            <Text style={[styles.label, { color: theme.muted }]}>{s.alreadyTitle}</Text>
            <Text style={[styles.meta, { color: theme.muted }]}>{s.alreadyHint}</Text>
            {moved.slice(0, paying.shown).map((m) => {
              const selected = m.id === paying.picked;
              const name = m.merchant ?? (m.raw_text ? s.bankMessage : s.addedByYou);
              const day = formatDate(todayIso(new Date(m.created_at)));
              return (
                <Pressable
                  key={m.id}
                  onPress={() => setPaying({ ...paying, picked: selected ? null : m.id })}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: selected }}
                  accessibilityLabel={`${name}, ${day}, ${withCurrency(formatEgp(m.amount))}`}
                  style={({ pressed }) => [
                    styles.moved,
                    {
                      borderColor: selected ? theme.success : theme.line,
                      backgroundColor: selected ? theme.raised : theme.background,
                      opacity: pressed ? 0.7 : 1,
                    },
                  ]}
                >
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={[styles.smallText, { color: theme.text }]} numberOfLines={1}>
                      {name}
                    </Text>
                    <Text style={[styles.meta, { color: theme.muted }]}>{day}</Text>
                  </View>
                  <Text style={[styles.smallText, { color: theme.text }]}>{formatEgp(m.amount)}</Text>
                  {selected && <Check color={theme.success} size={18} strokeWidth={2.4} />}
                </Pressable>
              );
            })}
            {moved.length > paying.shown && (
              <Pressable
                onPress={() => setPaying({ ...paying, shown: paying.shown + 10 })}
                accessibilityRole="button"
                hitSlop={8}
                style={({ pressed }) => [styles.showMore, { opacity: pressed ? 0.6 : 1 }]}
              >
                <Text style={[styles.smallText, { color: theme.muted }]}>{s.showMore}</Text>
              </Pressable>
            )}
            {picked && check.ok && (
              <Text style={[styles.meta, { color: theme.success }]}>
                {s.offDebt(withCurrency(formatEgp(paidBy(picked, check.value))))}
              </Text>
            )}
          </View>
        )}
        <View style={styles.actionRow}>
          <Pressable
            onPress={() => setPaying(null)}
            accessibilityRole="button"
            style={({ pressed }) => [styles.cancelButton, { borderColor: theme.line, opacity: pressed ? 0.7 : 1 }]}
          >
            <Text style={[styles.smallText, { color: theme.text }]}>{common.cancel}</Text>
          </Pressable>
          <Pressable
            onPress={() => pay(d)}
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.confirm,
              { backgroundColor: theme.text, opacity: paying.tried && error ? 0.4 : pressed ? 0.85 : 1 },
            ]}
          >
            <Text style={[styles.smallText, { color: theme.background }]}>
              {`${owe ? s.pay : common.add}${amountLabel}`}
            </Text>
          </Pressable>
        </View>
      </View>
    );
  }

  /** They lent you more, or you lent them more: type only the new amount, the total adds up itself. */
  function renderAdding(d: Debt) {
    if (!adding) return null;
    const check = checkAddition(adding.text, d);
    const error = check.ok ? null : (check.error ?? (adding.tried ? s.enterAmount : null));
    return (
      <View style={styles.payForm}>
        <View style={styles.field}>
          <Text style={[styles.label, { color: theme.muted }]}>{s.amountToAdd}</Text>
          <TextInput
            onFocus={keyboard.onFocus}
            value={adding.text}
            onChangeText={(text) => setAdding({ ...adding, text })}
            placeholder={s.amountPlaceholder}
            placeholderTextColor={theme.muted}
            keyboardType="decimal-pad"
            autoFocus
            style={[field, error && styles.invalid]}
            accessibilityLabel={s.addMoreA11y(d.name)}
          />
          <FieldError message={error} />
          {check.ok && (
            <Text style={[styles.meta, { color: theme.muted }]}>
              {s.newLeft(withCurrency(formatEgp(debtLeft({ ...d, total: d.total + check.value }))))}
            </Text>
          )}
        </View>
        <View style={styles.actionRow}>
          <Pressable
            onPress={() => setAdding(null)}
            accessibilityRole="button"
            style={({ pressed }) => [styles.cancelButton, { borderColor: theme.line, opacity: pressed ? 0.7 : 1 }]}
          >
            <Text style={[styles.smallText, { color: theme.text }]}>{common.cancel}</Text>
          </Pressable>
          <Pressable
            onPress={() => addMore(d)}
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.confirm,
              { backgroundColor: theme.text, opacity: adding.tried && error ? 0.4 : pressed ? 0.85 : 1 },
            ]}
          >
            <Text style={[styles.smallText, { color: theme.background }]}>
              {check.ok ? `${common.add} ${withCurrency(formatEgp(check.value))}` : common.add}
            </Text>
          </Pressable>
        </View>
      </View>
    );
  }

  let index = 1; // 0 is the summary
  function renderDebt(d: Debt) {
    if (form?.id === d.id) return renderForm();
    const left = debtLeft(d);
    const owe = d.direction === 'owe';
    const due = d.dueOn && left > 0 ? dueLabel(d.dueOn, today) : null;
    return (
      <Appear key={d.id} index={index++} style={styles.debt}>
        <Pressable
          onPress={() => openForm(formOf(d))}
          accessibilityRole="button"
          accessibilityLabel={s.editName(d.name)}
          style={({ pressed }) => [styles.debtBody, { opacity: pressed ? 0.6 : 1 }]}
        >
          <View style={styles.debtHead}>
            <Text style={[styles.debtName, { color: theme.text }]} numberOfLines={1}>
              {d.name}
            </Text>
            {left === 0 ? (
              <Text style={[styles.paidOff, { color: theme.success }]}>{s.paidOff}</Text>
            ) : (
              <View style={styles.left}>
                <Text style={[styles.leftValue, { color: theme.text }]}>{formatEgp(left)}</Text>
                <Text style={[styles.unit, { color: theme.muted }]}>{s.left}</Text>
              </View>
            )}
          </View>
          <ProgressBar
            progress={d.total ? d.paid / d.total : 1}
            color={left === 0 ? theme.success : owe ? theme.warning : theme.success}
            track={theme.line}
          />
          <Text style={[styles.meta, { color: theme.muted }]} numberOfLines={1}>
            {s.paidOf(formatEgp(d.paid), formatEgp(d.total))}
            {due && <Text style={{ color: due.late ? theme.warning : theme.muted }}>{` · ${due.text}`}</Text>}
          </Text>
          {d.note && (
            <Text style={[styles.meta, { color: theme.muted }]} numberOfLines={2}>
              {d.note}
            </Text>
          )}
        </Pressable>
        {paying?.id === d.id ? (
          renderPay(d)
        ) : adding?.id === d.id ? (
          renderAdding(d)
        ) : (
          <View style={styles.actionRow}>
            {left > 0 && (
              <Pressable
                onPress={() => startPay(d)}
                accessibilityRole="button"
                accessibilityLabel={owe ? s.payName(d.name) : s.namePaidBack(d.name)}
                style={({ pressed }) => [
                  styles.payButton,
                  { borderColor: theme.line, backgroundColor: theme.raised, opacity: pressed ? 0.7 : 1 },
                ]}
              >
                {owe ? (
                  <ArrowUpRight color={theme.text} size={16} strokeWidth={2.4} />
                ) : (
                  <ArrowDownLeft color={theme.text} size={16} strokeWidth={2.4} />
                )}
                <Text style={[styles.smallText, { color: theme.text }]}>{owe ? s.pay : s.gotPaidBack}</Text>
              </Pressable>
            )}
            <Pressable
              onPress={() => startAdding(d)}
              accessibilityRole="button"
              accessibilityLabel={s.addMoreA11y(d.name)}
              style={({ pressed }) => [styles.payButton, { borderColor: theme.line, opacity: pressed ? 0.7 : 1 }]}
            >
              <Plus color={theme.text} size={16} strokeWidth={2.4} />
              <Text style={[styles.smallText, { color: theme.text }]}>{s.addMore}</Text>
            </Pressable>
          </View>
        )}
      </Appear>
    );
  }

  const sections: { direction: DebtDirection; title: string }[] = [
    { direction: 'owe', title: s.youOwe },
    { direction: 'owed', title: s.owedToYou },
  ];
  const summary = [
    { key: 'owe', label: s.youOwe, amount: totals.owe, color: theme.warning },
    { key: 'owed', label: s.owedToYou, amount: totals.owed, color: theme.success },
  ].filter((x) => x.amount > 0);

  return (
    <View style={{ flex: 1 }}>
      <ScrollView {...keyboard.scrollProps} contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
        <SubHeader title={s.title} subtitle={s.subtitle} />
        <View style={styles.body}>
          {debts.length === 0 && !form ? (
            <EmptyState
              Icon={HandCoins}
              color={theme.warning}
              title={s.emptyTitle}
              body={s.emptyBody}
              action={s.addADebt}
              onAction={() => openForm(emptyForm())}
            />
          ) : (
            <>
              {summary.length > 0 && (
                <Appear index={0} style={styles.summary}>
                  {summary.map((x) => (
                    <View
                      key={x.key}
                      style={[styles.summaryTile, { backgroundColor: theme.card, borderColor: theme.line }]}
                    >
                      <Text style={[styles.label, { color: theme.muted }]}>{x.label}</Text>
                      <View style={styles.summaryAmount}>
                        <Text style={[styles.summaryValue, { color: x.color }]}>{formatEgp(x.amount)}</Text>
                        <Text style={[styles.unit, { color: theme.muted }]}>{common.currency}</Text>
                      </View>
                    </View>
                  ))}
                </Appear>
              )}
              {sections.map(({ direction, title }) => {
                const list = debts.filter((d) => d.direction === direction);
                if (list.length === 0) return null;
                return (
                  <Section
                    key={direction}
                    title={title}
                    hint={list.length === 1 ? s.tapIt : s.tapOne}
                  >
                    <Card>{list.map(renderDebt)}</Card>
                  </Section>
                );
              })}
              <Card style={styles.addCard}>
                {form?.id === null ? (
                  renderForm()
                ) : (
                  <Pressable
                    onPress={() => openForm(emptyForm())}
                    accessibilityRole="button"
                    style={({ pressed }) => [styles.addRow, { opacity: pressed ? 0.6 : 1 }]}
                  >
                    <View style={[styles.iconBox, { backgroundColor: theme.raised }]}>
                      <Plus color={theme.text} size={18} strokeWidth={2.2} />
                    </View>
                    <Text style={[styles.debtName, { color: theme.text }]}>{s.addADebt}</Text>
                  </Pressable>
                )}
              </Card>
            </>
          )}
        </View>
        <KeyboardRoom />
      </ScrollView>
      <SamePaymentDialog
        question={question}
        onCancel={() => setQuestion(null)}
        onSame={async (q) => {
          setQuestion(null);
          await linkDebtPayment(db, q.debt, q.payment.id, q.account, q.amount);
          await paymentSaved();
        }}
        onAnother={async (q) => {
          setQuestion(null);
          await payDebt(db, q.debt, q.amount, q.account);
          await paymentSaved();
        }}
      />
      <ConfirmDialog
        visible={deleting !== null}
        Icon={Trash2}
        title={s.deleteName(debts.find((x) => x.id === deleting)?.name ?? s.thisDebt)}
        body={s.deleteBody}
        confirmLabel={common.delete}
        onCancel={() => setDeleting(null)}
        onConfirm={() => deleting !== null && remove(deleting)}
      />
      {/* Mounted only while open, so it starts on the form's current date. */}
      {pickingDate && form && (
        <CalendarPicker
          visible
          title={form.direction === 'owe' ? s.payBy : s.paysBackBy}
          value={form.dueOn}
          onClose={() => setPickingDate(false)}
          onDone={(iso) => {
            setForm({ ...form, dueOn: iso });
            setPickingDate(false);
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { paddingBottom: SPACE.bottom },
  body: { paddingHorizontal: PAGE_PADDING },
  // One spacing scale, matching ui.tsx: 18 between blocks, 14 inside cards, 6 from a label to its field.
  summary: { flexDirection: 'row', gap: 10, marginTop: 18 },
  addCard: { marginTop: 18 },
  summaryTile: { flex: 1, borderWidth: 1, borderRadius: 14, padding: 14, gap: 6 },
  summaryAmount: { flexDirection: 'row', alignItems: 'baseline', gap: 4 },
  summaryValue: { fontFamily: fonts.bold, fontSize: 20 },
  debt: { paddingVertical: 14, gap: 14 },
  debtBody: { gap: 8 },
  debtHead: { flexDirection: 'row', alignItems: 'baseline', gap: 12 },
  debtName: { flex: 1, fontFamily: fonts.bold, fontSize: 15 },
  left: { flexDirection: 'row', alignItems: 'baseline', gap: 4 },
  leftValue: { fontFamily: fonts.bold, fontSize: 16 },
  unit: { fontFamily: fonts.regular, fontSize: 12 },
  paidOff: { fontFamily: fonts.medium, fontSize: 13 },
  meta: { fontFamily: fonts.regular, fontSize: 12.5 },
  label: { fontFamily: fonts.medium, fontSize: 13 },
  smallText: { fontFamily: fonts.medium, fontSize: 13 },
  payButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: 12,
    height: CONTROL,
  },
  payForm: { gap: 14 },
  moved: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  showMore: { alignItems: 'center', paddingVertical: 8 },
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
  cancelButton: {
    flex: 1,
    height: CONTROL,
    borderWidth: 1,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirm: { flex: 1, height: CONTROL, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  iconBox: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  addRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60 },
  form: { gap: SPACE.form, paddingVertical: SPACE.inner },
  formHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  formTitle: { fontFamily: fonts.medium, fontSize: 14 },
  field: { gap: 6 },
  tiles: { flexDirection: 'row', gap: 10 },
  tile: { flex: 1, borderWidth: 1.5, borderRadius: 14, padding: 14, gap: 4 },
  tileIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  tileTitle: { fontFamily: fonts.medium, fontSize: 15 },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 12,
    minHeight: CONTROL,
    fontFamily: fonts.regular,
    fontSize: 15,
  },
  note: { minHeight: 88 },
  invalid: { borderColor: statusColors.danger },
  dateField: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    height: CONTROL,
  },
  datePick: { flex: 1, height: '100%', flexDirection: 'row', alignItems: 'center', gap: 10 },
  dateText: { flex: 1, fontFamily: fonts.regular, fontSize: 15 },
  addButton: { flex: 1, height: CONTROL, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  addButtonText: { fontFamily: fonts.bold, fontSize: 15 },
  actionRow: { flexDirection: 'row', gap: 10 },
  iconAction: {
    width: CONTROL,
    height: CONTROL,
    borderWidth: 1.5,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
