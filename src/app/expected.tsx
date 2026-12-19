import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { BanknoteArrowDown, CalendarDays, ChevronRight, Plus, Trash2, X } from 'lucide-react-native';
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
import { addExpected, deleteExpected, getExpected, updateExpected, type Expected } from '../db/repo';
import { fonts, statusColors, useTheme } from '../theme';
import { useKeyboardScroll } from '../components/useKeyboardScroll';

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

  const load = useCallback(() => getExpected(db).then(setItems), [db]);
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const today = todayIso();
  const nameCheck = checkName(name, 'Name');
  const amountCheck = checkAmount(amount);
  const errors = {
    name: !nameCheck.ok && (tried || name !== '') ? nameCheck.error : null,
    amount: !amountCheck.ok ? (amountCheck.error ?? (tried ? 'Amount is required' : null)) : null,
    date: tried && dueOn === null ? 'Pick when you expect it' : null,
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

  function gotIt(e: Expected) {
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
                      <Text style={[styles.formTitle, { color: theme.text }]}>{editing ? 'Edit expected payment' : 'New expected payment'}</Text>
                      <Pressable
                        onPress={resetForm}
                        accessibilityRole="button"
                        accessibilityLabel="Cancel"
                        hitSlop={10}
                      >
                        <X color={theme.muted} size={18} />
                      </Pressable>
                    </View>
                    <TextInput
                      onFocus={keyboard.onFocus}
                      value={name}
                      onChangeText={setName}
                      placeholder="From, e.g. Scori"
                      placeholderTextColor={theme.muted}
                      style={[input, errors.name && styles.invalid]}
                      maxLength={60}
                      accessibilityLabel="Who it's from"
                    />
                    <FieldError message={errors.name} />
                    <TextInput
                      onFocus={keyboard.onFocus}
                      value={amount}
                      onChangeText={setAmount}
                      placeholder="Amount in EGP"
                      placeholderTextColor={theme.muted}
                      keyboardType="decimal-pad"
                      style={[input, errors.amount && styles.invalid]}
                      accessibilityLabel="Amount"
                    />
                    <FieldError message={errors.amount} />
                    <Pressable
                      onPress={() => {
                        Keyboard.dismiss();
                        setPickingDate(true);
                      }}
                      accessibilityRole="button"
                      accessibilityLabel="Expected date"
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
                        {dueOn ? `Expected ${formatDate(dueOn)}` : 'When do you expect it?'}
                      </Text>
                      <ChevronRight color={theme.muted} size={18} />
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
                        {!editing ? 'Add expected payment' : changed ? 'Save changes' : 'No changes'}
                      </Text>
                    </Pressable>
                  </View>
  );

  return (
    <View style={{ flex: 1 }}>
      <ScrollView {...keyboard.scrollProps} contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
        <SubHeader
          title="Expected money"
          subtitle={items.length ? `${formatEgp(total)} EGP on the way` : 'Payments you know are coming'}
        />
        <View style={styles.body}>
          {items.length === 0 && !adding ? (
            <EmptyState
              Icon={BanknoteArrowDown}
              color={theme.success}
              title="Nothing on the way"
              body="Add money you know is coming, like a freelance payment, and plan with it before it lands."
              action="Add expected money"
              onAction={() => setAdding(true)}
            />
          ) : (
            <Section title="Coming in" hint="Tap one to edit it. Tap “Got it” when the money arrives.">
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
                        accessibilityLabel={`Edit ${e.name}`}
                        style={({ pressed }) => ({ flex: 1, gap: 2, opacity: pressed ? 0.6 : 1 })}
                      >
                        <Text style={[styles.rowTitle, { color: theme.text }]} numberOfLines={1}>
                          {e.name}
                        </Text>
                        <Text style={[styles.meta, { color: due.late ? theme.warning : theme.muted }]}>
                          {`${formatEgp(e.amount)} EGP · ${due.text}`}
                        </Text>
                      </Pressable>
                      <Pressable
                        onPress={() => gotIt(e)}
                        accessibilityRole="button"
                        accessibilityLabel={`Got the money from ${e.name}`}
                        style={({ pressed }) => [
                          styles.gotIt,
                          { borderColor: theme.success, opacity: pressed ? 0.7 : 1 },
                        ]}
                      >
                        <Text style={[styles.gotItText, { color: theme.success }]}>Got it</Text>
                      </Pressable>
                      <Pressable
                        onPress={() => setDeleting(e.id)}
                        accessibilityRole="button"
                        accessibilityLabel={`Delete ${e.name}`}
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
                    <Text style={[styles.rowTitle, { color: theme.text }]}>Add expected money</Text>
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
        title={`Delete ${items.find((x) => x.id === deleting)?.name ?? 'this expected payment'}?`}
        body="It's removed from what's coming in. Money you already recorded stays."
        confirmLabel="Delete"
        onCancel={() => setDeleting(null)}
        onConfirm={() => deleting !== null && remove(deleting)}
      />
      <CalendarPicker
        visible={pickingDate}
        title="Expected on"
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
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 68 },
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
