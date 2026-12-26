import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { BanknoteArrowDown, CalendarDays, CircleCheck, ChevronRight, Plus, Trash2, X } from 'lucide-react-native';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { EmptyState } from '../components/EmptyState';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View, Keyboard } from 'react-native';
import { KeyboardRoom } from '../components/KeyboardRoom';
import { CalendarPicker } from '../components/CalendarPicker';
import { FieldError } from '../components/FieldError';
import { Appear } from '../components/motion';
import { Card, PAGE_PADDING, Section, SubHeader, SPACE } from '../components/ui';
import { dueLabel } from '../core/expected';
import { formatEgp, toInputAmount } from '../core/money';
import { formatDate } from '../core/reminders';
import { todayIso } from '../core/subscriptions';
import { checkAmount, checkName } from '../core/validation';
import {
  addExpected,
  deleteExpected,
  findRecordedIncome,
  getExpected,
  markExpectedReceived,
  updateExpected,
  type Expected,
} from '../db/repo';
import { fonts, statusColors, useTheme } from '../theme';
import { useKeyboardScroll } from '../components/useKeyboardScroll';
import { common, withCurrency } from '../i18n/common';
import { defineStrings, flipX } from '../i18n/lang';

const s = defineStrings({
  en: {
    name: 'Name',
    amountRequired: 'Amount is required',
    pickDate: 'Pick when you expect it',
    editTitle: 'Edit expected payment',
    newTitle: 'New expected payment',
    fromPlaceholder: 'From, e.g. A client',
    fromA11y: "Who it's from",
    amountPlaceholder: `Amount in ${common.currency}`,
    amount: 'Amount',
    dateA11y: 'Expected date',
    expectedOn: (date: string) => `Expected ${date}`,
    whenQuestion: 'When do you expect it?',
    addPayment: 'Add expected payment',
    title: 'Expected money',
    onTheWay: (amount: string) => `${amount} on the way`,
    subtitle: 'Payments you know are coming',
    emptyTitle: 'Nothing on the way',
    emptyBody: 'Add money you know is coming, like a freelance payment, and plan with it before it lands.',
    addMoney: 'Add expected money',
    comingIn: 'Coming in',
    hint: 'Tap one to edit it. Tap “Got it” when the money arrives.',
    editName: (name: string) => `Edit ${name}`,
    gotA11y: (name: string) => `Got the money from ${name}`,
    gotIt: 'Got it',
    deleteA11y: (name: string) => `Delete ${name}`,
    deleteName: (name: string) => `Delete ${name}?`,
    thisPayment: 'this expected payment',
    deleteBody: "It's removed from what's coming in. Money you already recorded stays.",
    expectedOnTitle: 'Expected on',
    addedTitle: 'Did you already add this?',
    addedBody: (amount: string, date: string) =>
      `You added ${amount} on ${date}. If it’s the same money, it’s marked as received and nothing is split again.`,
    sameMoney: 'Same money',
    newMoney: 'New money',
  },
  ar: {
    name: 'الاسم',
    amountRequired: 'المبلغ مطلوب',
    pickDate: 'اختر متى تتوقعه',
    editTitle: 'تعديل الدفعة المتوقعة',
    newTitle: 'دفعة متوقعة جديدة',
    fromPlaceholder: 'من، مثلًا: اسم العميل',
    fromA11y: 'من أين ستصلك',
    amountPlaceholder: `المبلغ (${common.currency})`,
    amount: 'المبلغ',
    dateA11y: 'التاريخ المتوقع',
    expectedOn: (date: string) => `متوقعة يوم ${date}`,
    whenQuestion: 'متى تتوقعها؟',
    addPayment: 'إضافة الدفعة المتوقعة',
    title: 'أموال متوقعة',
    onTheWay: (amount: string) => `${amount} في الطريق`,
    subtitle: 'دفعات تعرف أنها قادمة',
    emptyTitle: 'لا شيء في الطريق',
    emptyBody: 'أضف أموالًا تعرف أنها قادمة، مثل دفعة عمل حر، وخطّط بها قبل وصولها.',
    addMoney: 'إضافة أموال متوقعة',
    comingIn: 'قادمة',
    hint: 'اضغط على أي دفعة لتعديلها. اضغط «وصلت» عندما تصلك الأموال.',
    editName: (name: string) => `تعديل ${name}`,
    gotA11y: (name: string) => `وصلت الأموال من ${name}`,
    gotIt: 'وصلت',
    deleteA11y: (name: string) => `حذف ${name}`,
    deleteName: (name: string) => `حذف ${name}؟`,
    thisPayment: 'هذه الدفعة المتوقعة',
    deleteBody: 'ستُحذف من الأموال القادمة. الأموال التي سجّلتها بالفعل تبقى.',
    expectedOnTitle: 'متوقعة يوم',
    addedTitle: 'هل أضفتها من قبل؟',
    addedBody: (amount: string, date: string) =>
      `أضفت ${amount} يوم ${date}. إن كانت هي نفسها، نعلّمها كواصلة دون تقسيمها مرة أخرى.`,
    sameMoney: 'هي نفسها',
    newMoney: 'أموال جديدة',
  },
});

/** Money you know is coming: add it ahead, then tap "Got it" when it lands. */
export default function ExpectedScreen() {
  const theme = useTheme();
  const keyboard = useKeyboardScroll();
  const db = useSQLiteContext();
  const [items, setItems] = useState<Expected[]>([]);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [dueOn, setDueOn] = useState<string | null>(null);
  const [pickingDate, setPickingDate] = useState(false);
  const [tried, setTried] = useState(false);
  const [deleting, setDeleting] = useState<number | null>(null);
  // The payment being edited (null: adding a new one).
  const [editing, setEditing] = useState<Expected | null>(null);

  // "Got it" on money that looks already recorded (from a bank message, say): ask before splitting it twice.
  const [added, setAdded] = useState<{ expected: Expected; income: { amount: number; created_at: number } } | null>(null);

  const load = useCallback(() => getExpected(db).then(setItems), [db]);
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const today = todayIso();
  const nameCheck = checkName(name, s.name);
  const amountCheck = checkAmount(amount);
  const errors = {
    name: !nameCheck.ok && (tried || name !== '') ? nameCheck.error : null,
    amount: !amountCheck.ok ? (amountCheck.error ?? (tried ? s.amountRequired : null)) : null,
    date: tried && dueOn === null ? s.pickDate : null,
  };
  const valid = nameCheck.ok && amountCheck.ok && dueOn !== null;
  const changed =
    !editing ||
    name.trim() !== editing.name ||
    (amountCheck.ok && amountCheck.value !== editing.amount) ||
    dueOn !== editing.dueOn;
  const total = items.reduce((sum, e) => sum + e.amount, 0);

  function resetForm() {
    setAdding(false);
    setEditing(null);
    setName('');
    setAmount('');
    setDueOn(null);
    setTried(false);
  }

  function edit(e: Expected) {
    setEditing(e);
    setName(e.name);
    setAmount(toInputAmount(e.amount));
    setDueOn(e.dueOn);
    setTried(false);
    setAdding(true);
  }

  async function add() {
    setTried(true);
    if (!valid || !changed || !nameCheck.ok || !nameCheck.value || !amountCheck.ok || dueOn === null) return;
    const values = { name: nameCheck.value, amount: amountCheck.value, dueOn };
    if (editing) await updateExpected(db, editing.id, values);
    else await addExpected(db, values);
    resetForm();
    await load();
  }

  async function remove(id: number) {
    setDeleting(null);
    await deleteExpected(db, id);
    setDeleting(null);
    await load();
  }

  async function gotIt(e: Expected) {
    const income = await findRecordedIncome(db, e);
    if (income) setAdded({ expected: e, income });
    else record(e);
  }

  async function sameMoney() {
    if (!added) return;
    setAdded(null);
    await markExpectedReceived(db, added.expected.id, added.income.created_at);
    await load();
  }

  function record(e: Expected) {
    const params = new URLSearchParams({
      type: 'extra',
      amount: toInputAmount(e.amount),
      from: e.name,
      expected: String(e.id),
    });
    router.push(`/income?${params}` as never);
  }

  const input = [styles.input, { color: theme.text, backgroundColor: theme.background, borderColor: theme.line }];

  // Adding or editing a payment: shown in place of the edited row, or under the list.
  const form = (
    <View style={styles.form}>
                    <View style={styles.formHead}>
                      <Text style={[styles.formTitle, { color: theme.text }]}>{editing ? s.editTitle : s.newTitle}</Text>
                      <Pressable
                        onPress={resetForm}
                        accessibilityRole="button"
                        accessibilityLabel={common.cancel}
                        hitSlop={10}
                      >
                        <X color={theme.muted} size={18} />
                      </Pressable>
                    </View>
                    <TextInput
                      onFocus={keyboard.onFocus}
                      value={name}
                      onChangeText={setName}
                      placeholder={s.fromPlaceholder}
                      placeholderTextColor={theme.muted}
                      style={[input, errors.name && styles.invalid]}
                      maxLength={60}
                      accessibilityLabel={s.fromA11y}
                    />
                    <FieldError message={errors.name} />
                    <TextInput
                      onFocus={keyboard.onFocus}
                      value={amount}
                      onChangeText={setAmount}
                      placeholder={s.amountPlaceholder}
                      placeholderTextColor={theme.muted}
                      keyboardType="decimal-pad"
                      style={[input, errors.amount && styles.invalid]}
                      accessibilityLabel={s.amount}
                    />
                    <FieldError message={errors.amount} />
                    <Pressable
                      onPress={() => {
                        Keyboard.dismiss();
                        setPickingDate(true);
                      }}
                      accessibilityRole="button"
                      accessibilityLabel={s.dateA11y}
                      style={({ pressed }) => [
                        styles.dateField,
                        {
                          backgroundColor: theme.background,
                          borderColor: errors.date ? theme.danger : theme.line,
                          opacity: pressed ? 0.7 : 1,
                        },
                      ]}
                    >
                      <CalendarDays color={theme.muted} size={18} />
                      <Text style={[styles.dateText, { color: dueOn ? theme.text : theme.muted }]}>
                        {dueOn ? s.expectedOn(formatDate(dueOn)) : s.whenQuestion}
                      </Text>
                      <ChevronRight color={theme.muted} size={18} style={flipX} />
                    </Pressable>
                    <FieldError message={errors.date} />
                    <Pressable
                      onPress={add}
                      accessibilityRole="button"
                      style={({ pressed }) => [
                        styles.addButton,
                        { backgroundColor: theme.text, opacity: (tried && !valid) || !changed ? 0.4 : pressed ? 0.85 : 1 },
                      ]}
                    >
                      <Text style={[styles.addButtonText, { color: theme.background }]}>
                        {!editing ? s.addPayment : changed ? common.saveChanges : common.noChanges}
                      </Text>
                    </Pressable>
                  </View>
  );

  return (
    <View style={{ flex: 1 }}>
      <ScrollView {...keyboard.scrollProps} contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
        <SubHeader
          title={s.title}
          subtitle={items.length ? s.onTheWay(withCurrency(formatEgp(total))) : s.subtitle}
        />
        <View style={styles.body}>
          {items.length === 0 && !adding ? (
            <EmptyState
              Icon={BanknoteArrowDown}
              color={theme.success}
              title={s.emptyTitle}
              body={s.emptyBody}
              action={s.addMoney}
              onAction={() => setAdding(true)}
            />
          ) : (
            <Section title={s.comingIn} hint={s.hint}>
              <Card>
                {items.map((e, i) => {
                  const due = dueLabel(e.dueOn, today);
                  if (editing?.id === e.id) return <View key={e.id}>{form}</View>;
                  return (
                    <Appear key={e.id} index={i} style={styles.row}>
                      <View style={[styles.avatar, { backgroundColor: theme.raised }]}>
                        <Text style={[styles.avatarText, { color: theme.success }]}>
                          {e.name.charAt(0).toUpperCase()}
                        </Text>
                      </View>
                      <Pressable
                        onPress={() => edit(e)}
                        accessibilityRole="button"
                        accessibilityLabel={s.editName(e.name)}
                        style={({ pressed }) => ({ flex: 1, gap: 2, opacity: pressed ? 0.6 : 1 })}
                      >
                        <Text style={[styles.rowTitle, { color: theme.text }]} numberOfLines={1}>
                          {e.name}
                        </Text>
                        <Text style={[styles.meta, { color: due.late ? theme.warning : theme.muted }]}>
                          {`${withCurrency(formatEgp(e.amount))} · ${due.text}`}
                        </Text>
                      </Pressable>
                      <Pressable
                        onPress={() => gotIt(e)}
                        accessibilityRole="button"
                        accessibilityLabel={s.gotA11y(e.name)}
                        style={({ pressed }) => [
                          styles.gotIt,
                          { borderColor: theme.success, opacity: pressed ? 0.7 : 1 },
                        ]}
                      >
                        <Text style={[styles.gotItText, { color: theme.success }]}>{s.gotIt}</Text>
                      </Pressable>
                      <Pressable
                        onPress={() => setDeleting(e.id)}
                        accessibilityRole="button"
                        accessibilityLabel={s.deleteA11y(e.name)}
                        hitSlop={8}
                        style={styles.delete}
                      >
                        <X color={theme.muted} size={16} />
                      </Pressable>
                    </Appear>
                  );
                })}

                {adding && !editing ? form : adding ? null : (
                  <Pressable
                    onPress={() => setAdding(true)}
                    accessibilityRole="button"
                    style={({ pressed }) => [styles.addRow, { opacity: pressed ? 0.6 : 1 }]}
                  >
                    <View style={[styles.avatar, { backgroundColor: theme.raised }]}>
                      <Plus color={theme.text} size={18} strokeWidth={2.2} />
                    </View>
                    <Text style={[styles.rowTitle, { color: theme.text }]}>{s.addMoney}</Text>
                  </Pressable>
                )}
              </Card>
            </Section>
          )}
        </View>
        <KeyboardRoom />
      </ScrollView>

      <ConfirmDialog
        visible={deleting !== null}
        Icon={Trash2}
        title={s.deleteName(items.find((x) => x.id === deleting)?.name ?? s.thisPayment)}
        body={s.deleteBody}
        confirmLabel={common.delete}
        onCancel={() => setDeleting(null)}
        onConfirm={() => deleting !== null && remove(deleting)}
      />
      <ConfirmDialog
        visible={added !== null}
        tone="success"
        Icon={CircleCheck}
        title={s.addedTitle}
        body={
          added
            ? s.addedBody(withCurrency(formatEgp(added.income.amount)), formatDate(todayIso(new Date(added.income.created_at))))
            : ''
        }
        confirmLabel={s.sameMoney}
        onCancel={() => setAdded(null)}
        onConfirm={sameMoney}
        other={{
          label: s.newMoney,
          onPress: () => {
            setAdded(null);
            if (added) record(added.expected);
          },
        }}
      />
      <CalendarPicker
        visible={pickingDate}
        title={s.expectedOnTitle}
        value={dueOn}
        onClose={() => setPickingDate(false)}
        onDone={(iso) => {
          setDueOn(iso);
          setPickingDate(false);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { paddingBottom: SPACE.bottom },
  body: { paddingHorizontal: PAGE_PADDING },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 68, paddingVertical: 10 },
  avatar: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontFamily: fonts.bold, fontSize: 17 },
  rowTitle: { fontFamily: fonts.bold, fontSize: 15, flexShrink: 1 },
  meta: { fontFamily: fonts.regular, fontSize: 12.5 },
  gotIt: { borderWidth: 1.5, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 6 },
  gotItText: { fontFamily: fonts.medium, fontSize: 13 },
  delete: { width: 28, height: 28, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  addRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64 },
  form: { gap: SPACE.form, paddingVertical: SPACE.inner },
  formHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  formTitle: { fontFamily: fonts.medium, fontSize: 14 },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontFamily: fonts.regular,
    fontSize: 15,
  },
  invalid: { borderColor: statusColors.danger },
  dateField: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  dateText: { flex: 1, fontFamily: fonts.regular, fontSize: 15 },
  addButton: { borderRadius: 14, paddingVertical: 14, alignItems: 'center', marginTop: 4 },
  addButtonText: { fontFamily: fonts.bold, fontSize: 15 },
});
