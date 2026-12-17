import * as Haptics from 'expo-haptics';
import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { CalendarDays, Check, ChevronRight, Plus, Repeat, X } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { CalendarPicker } from '../../components/CalendarPicker';
import { FieldError } from '../../components/FieldError';
import { ProgressBar } from '../../components/ProgressBar';
import { Card, PAGE_PADDING, ScreenTitle, Section } from '../../components/ui';
import { formatEgp, toInputAmount } from '../../core/money';
import { formatDate } from '../../core/reminders';
import { daysUntil, potStatus, potTarget, todayIso, type Cycle, type Subscription } from '../../core/subscriptions';
import { checkAmount, checkName } from '../../core/validation';
import {
  addSubscription,
  addToPot,
  cancelSubscription,
  deleteSubscription,
  getPot,
  getSubscriptions,
  markPaid,
  updateSubscription,
} from '../../db/repo';
import { fonts, statusColors, useTheme } from '../../theme';
import { useAccounts } from '../../db/accounts';
import { Appear, exit, reflow } from '../../components/motion';
import { EmptyState } from '../../components/EmptyState';

/** Overdue is red, today or tomorrow is yellow, later is plain. */
function renewalTone(renewsOn: string): 'danger' | 'warning' | null {
  const days = daysUntil(renewsOn, todayIso());
  return days < 0 ? 'danger' : days <= 1 ? 'warning' : null;
}

function renewalText(renewsOn: string) {
  const days = daysUntil(renewsOn, todayIso());
  if (days === 0) return 'Renews today';
  if (days === 1) return 'Renews tomorrow';
  if (days > 1) return `Renews in ${days} days`;
  return `Overdue by ${-days} day${days === -1 ? '' : 's'}`;
}

export default function Subscriptions() {
  const theme = useTheme();
  const { colors: accountColors } = useAccounts();
  const potColor = accountColors.personal;
  const db = useSQLiteContext();

  const [subs, setSubs] = useState<Subscription[]>([]);
  const [pot, setPot] = useState<{ saved: number; paid: number; paidIds: Set<number> } | null>(null);
  const [potInput, setPotInput] = useState('');

  const [adding, setAdding] = useState(false);
  // When set, the form edits this subscription instead of adding a new one.
  const [editingId, setEditingId] = useState<number | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [cycle, setCycle] = useState<Cycle>('monthly');
  const [renews, setRenews] = useState<string | null>(null);
  const [pickingDate, setPickingDate] = useState(false);
  const [trial, setTrial] = useState(false);
  // Errors for empty fields show only after a first try, so the form doesn't start out red.
  const [tried, setTried] = useState(false);

  const load = useCallback(async () => {
    const [s, p] = await Promise.all([getSubscriptions(db), getPot(db)]);
    setSubs(s);
    setPot(p);
  }, [db]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  if (!pot) return null;

  const target = potTarget(subs);
  const status = potStatus({ target, saved: pot.saved, paid: pot.paid });
  const potCheck = checkAmount(potInput);
  const potAmount = potCheck.ok ? potCheck.value : null;

  const nameCheck = checkName(name, 'Name');
  const priceCheck = checkAmount(price);
  const dateError =
    renews === null
      ? 'Pick the next renewal date'
      : daysUntil(renews, todayIso()) < -31
        ? 'That date is more than a month ago'
        : daysUntil(renews, todayIso()) > 366
          ? 'Pick a date within the next year'
          : null;
  const errors = {
    name: !nameCheck.ok && (tried || name !== '') ? nameCheck.error : null,
    price: !priceCheck.ok ? (priceCheck.error ?? (tried ? 'Price is required' : null)) : null,
    date: dateError && (tried || renews !== null) ? dateError : null,
  };
  const valid = nameCheck.ok && priceCheck.ok && dateError === null;

  function resetForm() {
    setName('');
    setPrice('');
    setCycle('monthly');
    setRenews(null);
    setTrial(false);
    setTried(false);
    setAdding(false);
    setEditingId(null);
    setConfirmDelete(false);
  }

  function edit(s: Subscription) {
    setEditingId(s.id);
    setName(s.name);
    setPrice(toInputAmount(s.price));
    setCycle(s.cycle);
    setRenews(s.renewsOn);
    setTrial(s.trial);
    setTried(false);
    setConfirmDelete(false);
    setAdding(true);
  }

  async function remove() {
    if (editingId === null) return;
    if (!confirmDelete) return setConfirmDelete(true);
    await deleteSubscription(db, editingId);
    resetForm();
    await load();
  }

  async function savePot() {
    if (potAmount === null) return;
    await addToPot(db, potAmount);
    setPotInput('');
    await load();
  }

  async function add() {
    setTried(true);
    if (!valid || !nameCheck.ok || !nameCheck.value || !priceCheck.ok || renews === null) return;
    const values = { name: nameCheck.value, price: priceCheck.value, cycle, renewsOn: renews, trial };
    if (editingId === null) await addSubscription(db, values);
    else await updateSubscription(db, editingId, values);
    resetForm();
    await load();
  }

  async function pay(s: Subscription) {
    await markPaid(db, s);
    if (Platform.OS !== 'web') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    await load();
  }

  async function cancel(s: Subscription) {
    await cancelSubscription(db, s.id);
    await load();
  }

  const input = [styles.input, { color: theme.text, backgroundColor: theme.background, borderColor: theme.line }];
  const chip = (selected: boolean) => [
    styles.chip,
    { borderColor: selected ? theme.text : theme.line },
    selected && { backgroundColor: theme.text },
  ];
  const chipText = (selected: boolean) => [styles.chipText, { color: selected ? theme.background : theme.text }];

  return (
    <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
      <ScreenTitle title="Subscriptions" subtitle="Save for renewals, a little at a time" />
      <View style={styles.body}>
        {/* Pot */}
        <Section title="Subscriptions pot" hint="Money you set aside inside Personal.">
          <Card plain>
            <View style={styles.potTop}>
              <Text style={[styles.big, { color: theme.text }]}>{formatEgp(pot.saved)}</Text>
              <Text style={[styles.unit, { color: theme.muted }]}>
                {target === 0 ? 'EGP saved' : `of ${formatEgp(target)} EGP`}
              </Text>
            </View>
            {target > 0 && (
              <ProgressBar
                progress={status.progress}
                color={status.missing > 0 ? potColor : theme.success}
                track={theme.line}
                height={8}
              />
            )}
            <Text
              style={[
                styles.potHint,
                { color: target === 0 ? theme.muted : status.missing > 0 ? theme.warning : theme.success },
              ]}
            >
              {target === 0
                ? 'Add a subscription to set a target.'
                : status.missing > 0
                  ? `Save ${formatEgp(status.missing)} EGP more this month.`
                  : `Covered. ${formatEgp(status.balance)} EGP left in the pot.`}
            </Text>
            <View style={styles.inline}>
              <TextInput
                value={potInput}
                onChangeText={setPotInput}
                placeholder="Amount"
                placeholderTextColor={theme.muted}
                keyboardType="decimal-pad"
                style={[input, styles.potInput, potCheck.ok === false && potCheck.error && styles.invalid]}
                accessibilityLabel="Amount to add to the pot"
                onSubmitEditing={savePot}
              />
              <Pressable
                onPress={savePot}
                disabled={potAmount === null}
                accessibilityRole="button"
                style={({ pressed }) => [
                  styles.smallButton,
                  { backgroundColor: potAmount === null ? theme.raised : theme.text, opacity: pressed ? 0.8 : 1 },
                ]}
              >
                <Text style={[styles.smallButtonText, { color: potAmount === null ? theme.muted : theme.background }]}>
                  Add to pot
                </Text>
              </Pressable>
            </View>
            <FieldError message={potCheck.ok ? null : potCheck.error} />
          </Card>
        </Section>

        {/* List + add */}
        {subs.length === 0 && !adding ? (
          <EmptyState
            Icon={Repeat}
            color={accountColors.personal}
            title="No subscriptions yet"
            body="Add Netflix, your phone plan or anything that renews. The pot above saves for them every month."
            action="Add a subscription"
            onAction={() => setAdding(true)}
          />
        ) : (
          <Section
            title="Yours"
            hint={
              subs.length
                ? `${subs.length} ${subs.length === 1 ? 'subscription' : 'subscriptions'}. Tap one to edit it.`
                : 'Nothing yet. Add your first one.'
            }
          >
            <Card>
              {subs.map((s) => {
                const paid = pot.paidIds.has(s.id);
                const tone = renewalTone(s.renewsOn);
                return (
                  <Appear index={0} key={s.id} exiting={exit} layout={reflow} style={styles.subItem}>
                    <Pressable
                      onPress={() => edit(s)}
                      accessibilityRole="button"
                      accessibilityLabel={`Edit ${s.name}`}
                      style={({ pressed }) => [styles.subRow, { opacity: pressed ? 0.6 : 1 }]}
                    >
                      <View style={[styles.avatar, { backgroundColor: theme.raised }]}>
                        <Text style={[styles.avatarText, { color: potColor }]}>
                          {s.name.trim().charAt(0).toUpperCase()}
                        </Text>
                      </View>
                      <View style={{ flex: 1, gap: 3 }}>
                        <View style={styles.inline}>
                          <Text style={[styles.rowTitle, { color: theme.text }]} numberOfLines={1}>
                            {s.name}
                          </Text>
                          {s.trial && (
                            <View style={[styles.badge, { borderColor: theme.warning }]}>
                              <Text style={[styles.badgeText, { color: theme.warning }]}>Trial</Text>
                            </View>
                          )}
                        </View>
                        <Text style={[styles.meta, { color: tone ? theme[tone] : theme.muted }]} numberOfLines={1}>
                          {renewalText(s.renewsOn)}
                        </Text>
                      </View>
                      <View style={styles.price}>
                        <Text style={[styles.priceValue, { color: theme.text }]}>{formatEgp(s.price)}</Text>
                        <Text style={[styles.priceUnit, { color: theme.muted }]}>
                          EGP / {s.cycle === 'monthly' ? 'month' : 'year'}
                        </Text>
                      </View>
                    </Pressable>
                    {paid ? (
                      <View style={[styles.paidBar, { backgroundColor: theme.raised }]}>
                        <Check color={theme.success} size={16} strokeWidth={2.6} />
                        <Text style={[styles.paidText, { color: theme.success }]}>Paid this month</Text>
                      </View>
                    ) : (
                      <Pressable
                        onPress={() => pay(s)}
                        accessibilityRole="button"
                        accessibilityLabel={`Mark ${s.name} as paid`}
                        style={({ pressed }) => [
                          styles.payButton,
                          { borderColor: theme.line, backgroundColor: theme.raised, opacity: pressed ? 0.7 : 1 },
                        ]}
                      >
                        <Check color={theme.text} size={16} strokeWidth={2.4} />
                        <Text style={[styles.smallButtonText, { color: theme.text }]}>Mark as paid</Text>
                      </Pressable>
                    )}
                  </Appear>
                );
              })}

              {adding ? (
                <View style={styles.form}>
                  <View style={styles.formHead}>
                    <Text style={[styles.formTitle, { color: theme.text }]}>
                      {editingId === null ? 'New subscription' : 'Edit subscription'}
                    </Text>
                    <Pressable
                      onPress={resetForm}
                      accessibilityRole="button"
                      accessibilityLabel="Cancel adding"
                      hitSlop={10}
                    >
                      <X color={theme.muted} size={18} />
                    </Pressable>
                  </View>
                  <TextInput
                    value={name}
                    onChangeText={setName}
                    placeholder="Name, e.g. Netflix"
                    placeholderTextColor={theme.muted}
                    style={[input, errors.name && styles.invalid]}
                    maxLength={60}
                    accessibilityLabel="Subscription name"
                  />
                  <FieldError message={errors.name} />
                  <TextInput
                    value={price}
                    onChangeText={setPrice}
                    placeholder="Price in EGP"
                    placeholderTextColor={theme.muted}
                    keyboardType="decimal-pad"
                    style={[input, errors.price && styles.invalid]}
                    accessibilityLabel="Price"
                  />
                  <FieldError message={errors.price} />
                  <View style={styles.chips}>
                    <Pressable
                      onPress={() => setCycle('monthly')}
                      accessibilityRole="radio"
                      style={chip(cycle === 'monthly')}
                    >
                      <Text style={chipText(cycle === 'monthly')}>Monthly</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => setCycle('yearly')}
                      accessibilityRole="radio"
                      style={chip(cycle === 'yearly')}
                    >
                      <Text style={chipText(cycle === 'yearly')}>Yearly</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => setTrial(!trial)}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: trial }}
                      style={chip(trial)}
                    >
                      <Text style={chipText(trial)}>Free trial</Text>
                    </Pressable>
                  </View>
                  <Pressable
                    onPress={() => setPickingDate(true)}
                    accessibilityRole="button"
                    accessibilityLabel="Next renewal date"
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
                    <Text style={[styles.dateText, { color: renews ? theme.text : theme.muted }]}>
                      {renews ? `Renews ${formatDate(renews)}` : 'Next renewal date'}
                    </Text>
                    <ChevronRight color={theme.muted} size={18} />
                  </Pressable>
                  <FieldError message={errors.date} />
                  <Pressable
                    onPress={add}
                    accessibilityRole="button"
                    style={({ pressed }) => [
                      styles.addButton,
                      { backgroundColor: theme.text, opacity: tried && !valid ? 0.4 : pressed ? 0.85 : 1 },
                    ]}
                  >
                    <Text style={[styles.addButtonText, { color: theme.background }]}>
                      {editingId === null ? 'Add subscription' : 'Save changes'}
                    </Text>
                  </Pressable>
                  {editingId !== null && (
                    <Pressable
                      onPress={async () => {
                        const sub = subs.find((x) => x.id === editingId);
                        if (sub) await cancel(sub);
                        resetForm();
                      }}
                      accessibilityRole="button"
                      style={({ pressed }) => [
                        styles.deleteButton,
                        { borderColor: theme.warning, opacity: pressed ? 0.8 : 1 },
                      ]}
                    >
                      <Text style={[styles.addButtonText, { color: theme.warning }]}>I cancelled it</Text>
                    </Pressable>
                  )}
                  {editingId !== null && (
                    <Pressable
                      onPress={remove}
                      accessibilityRole="button"
                      style={({ pressed }) => [
                        styles.deleteButton,
                        {
                          borderColor: theme.danger,
                          backgroundColor: confirmDelete ? theme.danger : 'transparent',
                          opacity: pressed ? 0.8 : 1,
                        },
                      ]}
                    >
                      <Text style={[styles.addButtonText, { color: confirmDelete ? theme.background : theme.danger }]}>
                        {confirmDelete ? 'Tap again to delete for good' : 'Delete subscription'}
                      </Text>
                    </Pressable>
                  )}
                </View>
              ) : (
                <Pressable
                  onPress={() => setAdding(true)}
                  accessibilityRole="button"
                  style={({ pressed }) => [styles.addRow, { opacity: pressed ? 0.6 : 1 }]}
                >
                  <View style={[styles.iconBox, { backgroundColor: theme.raised }]}>
                    <Plus color={theme.text} size={18} strokeWidth={2.2} />
                  </View>
                  <Text style={[styles.rowTitle, { color: theme.text }]}>Add a subscription</Text>
                </Pressable>
              )}
            </Card>
          </Section>
        )}
      </View>

      <CalendarPicker
        visible={pickingDate}
        title="Next renewal"
        value={renews}
        onClose={() => setPickingDate(false)}
        onDone={(iso) => {
          setRenews(iso);
          setPickingDate(false);
        }}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  subItem: { paddingVertical: 12, gap: 10 },
  subRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontFamily: fonts.bold, fontSize: 17 },
  rowTitle: { fontFamily: fonts.bold, fontSize: 15, flexShrink: 1 },
  meta: { fontFamily: fonts.regular, fontSize: 12.5 },
  price: { alignItems: 'flex-end' },
  priceValue: { fontFamily: fonts.bold, fontSize: 16 },
  priceUnit: { fontFamily: fonts.regular, fontSize: 11 },
  payButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 9,
  },
  paidBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 12,
    paddingVertical: 9,
  },
  paidText: { fontFamily: fonts.medium, fontSize: 14 },
  page: { paddingBottom: 40 },
  body: { paddingHorizontal: PAGE_PADDING },
  potTop: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  big: { fontFamily: fonts.bold, fontSize: 32 },
  unit: { fontFamily: fonts.medium, fontSize: 14 },
  potHint: { fontFamily: fonts.regular, fontSize: 13 },
  potInput: { flex: 1, minWidth: 0 },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontFamily: fonts.regular,
    fontSize: 15,
  },
  invalid: { borderColor: statusColors.danger },
  smallButton: { borderRadius: 12, paddingHorizontal: 16, paddingVertical: 12 },
  smallButtonText: { fontFamily: fonts.medium, fontSize: 14 },
  iconBox: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  badge: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 1 },
  badgeText: { fontFamily: fonts.medium, fontSize: 11 },
  addRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60 },
  form: { gap: 10, paddingVertical: 14 },
  formHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  formTitle: { fontFamily: fonts.medium, fontSize: 14 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderWidth: 1.5, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 7 },
  chipText: { fontFamily: fonts.medium, fontSize: 13 },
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
  deleteButton: { borderWidth: 1.5, borderRadius: 14, paddingVertical: 13, alignItems: 'center' },
  addButtonText: { fontFamily: fonts.bold, fontSize: 15 },
});
