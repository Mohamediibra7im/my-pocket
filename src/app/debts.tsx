import * as Haptics from 'expo-haptics';
import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import {
  ArrowDownLeft,
  ArrowUpRight,
  CalendarDays,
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
import { EmptyState } from '../components/EmptyState';
import { FieldError } from '../components/FieldError';
import { Appear } from '../components/motion';
import { ProgressBar } from '../components/ProgressBar';
import { Card, PAGE_PADDING, Section, SubHeader, SPACE } from '../components/ui';
import { useKeyboardScroll } from '../components/useKeyboardScroll';
import type { AccountKey } from '../core/budget';
import { checkDebtPayment, debtLeft, debtTotals, type Debt, type DebtDirection } from '../core/debts';
import { dueLabel } from '../core/expected';
import { formatEgp, toInputAmount } from '../core/money';
import { formatDate } from '../core/reminders';
import { todayIso } from '../core/subscriptions';
import { checkAmount, checkName } from '../core/validation';
import { useAccounts } from '../db/accounts';
import { rescheduleNotifications } from '../db/notifications';
import { addDebt, deleteDebt, getDebts, payDebt, updateDebt, type DebtInput } from '../db/repo';
import { fonts, statusColors, useTheme } from '../theme';

const CONTROL = 48; // height of every field and button
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** "2027-01-05" → "Tue 5 Jan 2027". */
function longDate(iso: string) {
  const [y, m, d] = iso.split('-').map(Number);
  return `${WEEKDAYS[new Date(y, m - 1, d).getDay()]} ${formatDate(iso)}`;
}

const directions: { direction: DebtDirection; label: string; hint: string; Icon: LucideIcon }[] = [
  { direction: 'owe', label: 'I owe', hint: 'You pay it back', Icon: ArrowUpRight },
  { direction: 'owed', label: 'Owed to me', hint: 'Someone pays you back', Icon: ArrowDownLeft },
];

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
  const { names, colors, spendKeys } = useAccounts();
  const [debts, setDebts] = useState<Debt[]>([]);
  const [form, setForm] = useState<Form | null>(null);
  const [tried, setTried] = useState(false);
  const [paying, setPaying] = useState<{ id: number; text: string; account: AccountKey; tried: boolean } | null>(
    null,
  );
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
  const nameCheck = checkName(form?.name ?? '', 'Name', { max: 40 });
  const totalCheck = checkAmount(form?.total ?? '');
  const noteCheck = checkName(form?.note ?? '', 'Description', { optional: true, max: 200 });
  const errors = {
    name: !nameCheck.ok && (tried || form?.name !== '') ? nameCheck.error : null,
    total: !totalCheck.ok
      ? (totalCheck.error ?? (tried ? 'Amount is required' : null))
      : original && totalCheck.value < original.paid
        ? `Already paid ${formatEgp(original.paid)} EGP of it`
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

  function startPay(d: Debt) {
    setForm(null);
    setPaying({ id: d.id, text: toInputAmount(debtLeft(d)), account: 'daily', tried: false });
  }

  async function pay(d: Debt) {
    if (!paying) return;
    const check = checkAmount(paying.text);
    if (!check.ok || checkDebtPayment(check.value, d)) return setPaying({ ...paying, tried: true });
    await payDebt(db, d, check.value, paying.account);
    if (Platform.OS !== 'web') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setPaying(null);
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
          <Text style={[styles.formTitle, { color: theme.text }]}>{editing ? 'Edit debt' : 'New debt'}</Text>
          <Pressable onPress={() => openForm(null)} accessibilityRole="button" accessibilityLabel="Cancel" hitSlop={10}>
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
          <Text style={[styles.label, { color: theme.muted }]}>{owe ? 'Who you owe' : 'Who owes you'}</Text>
          <TextInput
            onFocus={keyboard.onFocus}
            value={form.name}
            onChangeText={(name) => setForm({ ...form, name })}
            placeholder="e.g. Ahmed"
            placeholderTextColor={theme.muted}
            style={[field, errors.name && styles.invalid]}
            maxLength={40}
            accessibilityLabel={owe ? 'Who you owe' : 'Who owes you'}
          />
          <FieldError message={errors.name} />
        </View>

        <View style={styles.field}>
          <Text style={[styles.label, { color: theme.muted }]}>Amount in EGP</Text>
          <TextInput
            onFocus={keyboard.onFocus}
            value={form.total}
            onChangeText={(total) => setForm({ ...form, total })}
            placeholder="e.g. 3000"
            placeholderTextColor={theme.muted}
            keyboardType="decimal-pad"
            style={[field, errors.total && styles.invalid]}
            accessibilityLabel="Amount in EGP"
          />
          <FieldError message={errors.total} />
        </View>

        <View style={styles.field}>
          <Text style={[styles.label, { color: theme.muted }]}>{owe ? 'Pay by' : 'Pays you back by'}</Text>
          <Pressable
            onPress={() => {
              Keyboard.dismiss();
              setPickingDate(true);
            }}
            accessibilityRole="button"
            accessibilityLabel={owe ? 'Pay by date, optional' : 'Pays you back by date, optional'}
            style={({ pressed }) => [
              styles.dateField,
              { backgroundColor: theme.background, borderColor: theme.line, opacity: pressed ? 0.7 : 1 },
            ]}
          >
            <CalendarDays color={theme.muted} size={18} />
            <Text style={[styles.dateText, { color: form.dueOn ? theme.text : theme.muted }]}>
              {form.dueOn ? longDate(form.dueOn) : 'Pick a date (optional)'}
            </Text>
            {form.dueOn && (
              <Pressable
                onPress={() => setForm({ ...form, dueOn: null })}
                accessibilityRole="button"
                accessibilityLabel="Clear the date"
                hitSlop={10}
              >
                <X color={theme.muted} size={18} />
              </Pressable>
            )}
          </Pressable>
        </View>

        <View style={styles.field}>
          <Text style={[styles.label, { color: theme.muted }]}>Description</Text>
          <TextInput
            onFocus={keyboard.onFocus}
            value={form.note}
            onChangeText={(note) => setForm({ ...form, note })}
            placeholder="What it's for (optional)"
            placeholderTextColor={theme.muted}
            multiline
            maxLength={200}
            textAlignVertical="top"
            style={[field, styles.note, errors.note && styles.invalid]}
            accessibilityLabel="Description, optional"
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
              {!editing ? 'Add debt' : dirty ? 'Save changes' : 'No changes'}
            </Text>
          </Pressable>
          {editing && (
            <Pressable
              onPress={() => setDeleting(form.id)}
              accessibilityRole="button"
              accessibilityLabel="Delete"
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
      ? (check.error ?? (paying.tried ? 'Enter an amount' : null))
      : checkDebtPayment(check.value, d);
    const amountLabel = check.ok ? ` ${formatEgp(check.value)} EGP` : '';
    return (
      <View style={styles.payForm}>
        <View style={styles.field}>
          <Text style={[styles.label, { color: theme.muted }]}>{owe ? 'Amount to pay' : 'Amount you got back'}</Text>
          <TextInput
            onFocus={keyboard.onFocus}
            value={paying.text}
            onChangeText={(text) => setPaying({ ...paying, text })}
            placeholder={`Up to ${formatEgp(debtLeft(d))}`}
            placeholderTextColor={theme.muted}
            keyboardType="decimal-pad"
            autoFocus
            style={[field, error && styles.invalid]}
            accessibilityLabel={owe ? `Amount to pay ${d.name}` : `Amount ${d.name} paid back`}
          />
          <FieldError message={error} />
        </View>
        <View style={styles.field}>
          <Text style={[styles.label, { color: theme.muted }]}>{owe ? 'From' : 'Into'}</Text>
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
                  <Text style={[styles.chipText, { color: selected ? theme.background : theme.text }]}>
                    {names[key]}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
        <View style={styles.actionRow}>
          <Pressable
            onPress={() => setPaying(null)}
            accessibilityRole="button"
            style={({ pressed }) => [styles.cancelButton, { borderColor: theme.line, opacity: pressed ? 0.7 : 1 }]}
          >
            <Text style={[styles.smallText, { color: theme.text }]}>Cancel</Text>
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
              {`${owe ? 'Pay' : 'Add'}${amountLabel}`}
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
          accessibilityLabel={`Edit ${d.name}`}
          style={({ pressed }) => [styles.debtBody, { opacity: pressed ? 0.6 : 1 }]}
        >
          <View style={styles.debtHead}>
            <Text style={[styles.debtName, { color: theme.text }]} numberOfLines={1}>
              {d.name}
            </Text>
            {left === 0 ? (
              <Text style={[styles.paidOff, { color: theme.success }]}>Paid off</Text>
            ) : (
              <View style={styles.left}>
                <Text style={[styles.leftValue, { color: theme.text }]}>{formatEgp(left)}</Text>
                <Text style={[styles.unit, { color: theme.muted }]}>EGP left</Text>
              </View>
            )}
          </View>
          <ProgressBar
            progress={d.total ? d.paid / d.total : 1}
            color={left === 0 ? theme.success : owe ? theme.warning : theme.success}
            track={theme.line}
          />
          <Text style={[styles.meta, { color: theme.muted }]} numberOfLines={1}>
            {`Paid ${formatEgp(d.paid)} of ${formatEgp(d.total)}`}
            {due && <Text style={{ color: due.late ? theme.warning : theme.muted }}>{` · ${due.text}`}</Text>}
          </Text>
          {d.note && (
            <Text style={[styles.meta, { color: theme.muted }]} numberOfLines={2}>
              {d.note}
            </Text>
          )}
        </Pressable>
        {left > 0 &&
          (paying?.id === d.id ? (
            renderPay(d)
          ) : (
            <Pressable
              onPress={() => startPay(d)}
              accessibilityRole="button"
              accessibilityLabel={owe ? `Pay ${d.name}` : `${d.name} paid you back`}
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
              <Text style={[styles.smallText, { color: theme.text }]}>{owe ? 'Pay' : 'Got paid back'}</Text>
            </Pressable>
          ))}
      </Appear>
    );
  }

  const sections: { direction: DebtDirection; title: string }[] = [
    { direction: 'owe', title: 'You owe' },
    { direction: 'owed', title: 'Owed to you' },
  ];
  const summary = [
    { key: 'owe', label: 'You owe', amount: totals.owe, color: theme.warning },
    { key: 'owed', label: 'Owed to you', amount: totals.owed, color: theme.success },
  ].filter((s) => s.amount > 0);

  return (
    <View style={{ flex: 1 }}>
      <ScrollView {...keyboard.scrollProps} contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
        <SubHeader title="Debts" subtitle="What you owe and what's owed to you" />
        <View style={styles.body}>
          {debts.length === 0 && !form ? (
            <EmptyState
              Icon={HandCoins}
              color={theme.warning}
              title="No debts"
              body="Add money you owe or money someone owes you, then record each payment as it happens."
              action="Add a debt"
              onAction={() => openForm(emptyForm())}
            />
          ) : (
            <>
              {summary.length > 0 && (
                <Appear index={0} style={styles.summary}>
                  {summary.map((s) => (
                    <View
                      key={s.key}
                      style={[styles.summaryTile, { backgroundColor: theme.card, borderColor: theme.line }]}
                    >
                      <Text style={[styles.label, { color: theme.muted }]}>{s.label}</Text>
                      <View style={styles.summaryAmount}>
                        <Text style={[styles.summaryValue, { color: s.color }]}>{formatEgp(s.amount)}</Text>
                        <Text style={[styles.unit, { color: theme.muted }]}>EGP</Text>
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
                    hint={list.length === 1 ? "Tap it to edit." : "Tap one to edit it."}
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
                    <Text style={[styles.debtName, { color: theme.text }]}>Add a debt</Text>
                  </Pressable>
                )}
              </Card>
            </>
          )}
        </View>
        <KeyboardRoom />
      </ScrollView>
      <ConfirmDialog
        visible={deleting !== null}
        Icon={Trash2}
        title={`Delete ${debts.find((x) => x.id === deleting)?.name ?? 'this debt'}?`}
        body="Payments you already made stay in Activity."
        confirmLabel="Delete"
        onCancel={() => setDeleting(null)}
        onConfirm={() => deleting !== null && remove(deleting)}
      />
      {/* Mounted only while open, so it starts on the form's current date. */}
      {pickingDate && form && (
        <CalendarPicker
          visible
          title={form.direction === 'owe' ? 'Pay by' : 'Pays you back by'}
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
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: 12,
    height: CONTROL,
  },
  payForm: { gap: 14 },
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
