import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { Plus, Target, Trash2, X } from 'lucide-react-native';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { EmptyState } from '../components/EmptyState';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { KeyboardRoom } from '../components/KeyboardRoom';
import { FieldError } from '../components/FieldError';
import { Appear } from '../components/motion';
import { ProgressBar } from '../components/ProgressBar';
import { Card, PAGE_PADDING, Section, SubHeader, SPACE } from '../components/ui';
import { checkAddToGoal, freeSavings } from '../core/goals';
import { formatEgp } from '../core/money';
import { checkAmount, checkName } from '../core/validation';
import { useAccounts } from '../db/accounts';
import { addGoal, addToGoal, deleteGoal, getGoals, getSavingsTotal, type Goal } from '../db/repo';
import { fonts, statusColors, useTheme } from '../theme';
import { useKeyboardScroll } from '../components/useKeyboardScroll';
import { common, withCurrency } from '../i18n/common';
import { defineStrings, isArabic } from '../i18n/lang';

const s = defineStrings({
  en: {
    name: 'Name',
    targetRequired: 'Target is required',
    enterAmount: 'Enter an amount',
    title: 'Savings goals',
    freeIn: (amount: string, account: string) => `${amount} free in ${account}`,
    emptyTitle: 'Save for something',
    emptyBody: (account: string) =>
      `Make a goal, like a new laptop, then set aside part of ${account} for it and watch it fill up.`,
    addAGoal: 'Add a goal',
    goals: 'Goals',
    hint: (account: string) => `Set aside part of ${account} for each goal. No money moves.`,
    reached: 'Reached',
    deleteA11y: (name: string) => `Delete ${name}`,
    savedOf: (saved: string, target: string) => `${saved} of ${target} ${common.currency}`,
    setAsideA11y: (name: string) => `Set aside money for ${name}`,
    setAside: 'Set aside',
    upTo: (amount: string) => `Amount, up to ${amount}`,
    amountA11y: (name: string) => `Amount to set aside for ${name}`,
    newGoal: 'New goal',
    namePlaceholder: 'Name, e.g. New laptop',
    nameA11y: 'Goal name',
    targetPlaceholder: `Target in ${common.currency}`,
    targetA11y: 'Target amount',
    addGoal: 'Add goal',
    deleteName: (name: string) => `Delete ${name}?`,
    thisGoal: 'this goal',
    deleteBody: 'The money set aside for it goes back to free savings. Nothing moves out of Savings.',
  },
  ar: {
    name: 'الاسم',
    targetRequired: 'المبلغ المستهدف مطلوب',
    enterAmount: 'أدخل مبلغًا',
    title: 'أهداف الادخار',
    freeIn: (amount: string, account: string) => `${amount} متاحة في ${account}`,
    emptyTitle: 'ادّخر لشيء تريده',
    emptyBody: (account: string) =>
      `أنشئ هدفًا، مثل لابتوب جديد، ثم خصّص له جزءًا من ${account} وتابعه وهو يكتمل.`,
    addAGoal: 'إضافة هدف',
    goals: 'الأهداف',
    hint: (account: string) => `خصّص جزءًا من ${account} لكل هدف. لا تتحرك أي أموال.`,
    reached: 'اكتمل',
    deleteA11y: (name: string) => `حذف ${name}`,
    savedOf: (saved: string, target: string) => `${saved} من ${target} ${common.currency}`,
    setAsideA11y: (name: string) => `خصّص مبلغًا لـ${name}`,
    setAside: 'خصّص مبلغًا',
    upTo: (amount: string) => `المبلغ، حتى ${amount}`,
    amountA11y: (name: string) => `المبلغ المخصص لـ${name}`,
    newGoal: 'هدف جديد',
    namePlaceholder: 'الاسم، مثلًا: لابتوب جديد',
    nameA11y: 'اسم الهدف',
    targetPlaceholder: `المبلغ المستهدف (${common.currency})`,
    targetA11y: 'المبلغ المستهدف',
    addGoal: 'إضافة الهدف',
    deleteName: (name: string) => `حذف ${name}؟`,
    thisGoal: 'هذا الهدف',
    deleteBody: 'المبلغ المخصص له يعود إلى الادخار المتاح. لا يخرج شيء من الادخار.',
  },
});

/** Goals set aside part of what's already in Savings, so you see what each one still needs. */
export default function GoalsScreen() {
  const theme = useTheme();
  const keyboard = useKeyboardScroll();
  const db = useSQLiteContext();
  const { names, colors } = useAccounts();
  const [goals, setGoals] = useState<Goal[]>([]);
  const [savings, setSavings] = useState(0);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [target, setTarget] = useState('');
  const [tried, setTried] = useState(false);
  const [topUp, setTopUp] = useState<{ id: number; text: string; error: string | null } | null>(null);
  const [deleting, setDeleting] = useState<number | null>(null);

  const load = useCallback(async () => {
    const [g, s] = await Promise.all([getGoals(db), getSavingsTotal(db)]);
    setGoals(g);
    setSavings(s);
  }, [db]);
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const free = freeSavings(savings, goals);
  const nameCheck = checkName(name, s.name);
  const targetCheck = checkAmount(target);
  const errors = {
    name: !nameCheck.ok && (tried || name !== '') ? nameCheck.error : null,
    target: !targetCheck.ok ? (targetCheck.error ?? (tried ? s.targetRequired : null)) : null,
  };

  async function create() {
    setTried(true);
    if (!nameCheck.ok || !nameCheck.value || !targetCheck.ok) return;
    await addGoal(db, nameCheck.value, targetCheck.value);
    setAdding(false);
    setName('');
    setTarget('');
    setTried(false);
    await load();
  }

  async function confirmTopUp(goal: Goal) {
    if (!topUp) return;
    const check = checkAmount(topUp.text);
    if (!check.ok) return setTopUp({ ...topUp, error: check.error ?? s.enterAmount });
    const error = checkAddToGoal(check.value, goal, free);
    if (error) return setTopUp({ ...topUp, error });
    await addToGoal(db, goal.id, check.value);
    setTopUp(null);
    await load();
  }

  async function remove(id: number) {
    setDeleting(null);
    await deleteGoal(db, id);
    setDeleting(null);
    await load();
  }

  const input = [styles.input, { color: theme.text, backgroundColor: theme.background, borderColor: theme.line }];

  return (
    <View style={{ flex: 1 }}>
      <ScrollView {...keyboard.scrollProps} contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
        <SubHeader title={s.title} subtitle={s.freeIn(withCurrency(formatEgp(free)), names.savings)} />
        <View style={styles.body}>
          {goals.length === 0 && !adding ? (
            <EmptyState
              Icon={Target}
              color={colors.savings}
              title={s.emptyTitle}
              body={s.emptyBody(names.savings)}
              action={s.addAGoal}
              onAction={() => setAdding(true)}
            />
          ) : (
            <Section title={s.goals} hint={s.hint(names.savings)}>
              <Card>
                {goals.map((g, i) => {
                  const done = g.saved >= g.target;
                  const open = topUp?.id === g.id;
                  return (
                    <Appear key={g.id} index={i} style={styles.goal}>
                      <View style={styles.goalHead}>
                        <Text style={[styles.goalName, { color: theme.text }]} numberOfLines={1}>
                          {g.name}
                        </Text>
                        <Text style={[styles.meta, { color: done ? theme.success : theme.muted }]}>
                          {done ? s.reached : `${Math.floor((g.saved / g.target) * 100)}${isArabic ? '٪' : '%'}`}
                        </Text>
                        <Pressable
                          onPress={() => setDeleting(g.id)}
                          accessibilityRole="button"
                          accessibilityLabel={s.deleteA11y(g.name)}
                          hitSlop={8}
                          style={styles.delete}
                        >
                          <X color={theme.muted} size={16} />
                        </Pressable>
                      </View>
                      <ProgressBar
                        progress={Math.min(1, g.saved / g.target)}
                        color={done ? theme.success : colors.savings}
                        track={theme.line}
                      />
                      <View style={styles.goalFoot}>
                        <Text style={[styles.meta, { color: theme.muted }]}>
                          {s.savedOf(formatEgp(g.saved), formatEgp(g.target))}
                        </Text>
                        {!done && !open && (
                          <Pressable
                            onPress={() => setTopUp({ id: g.id, text: '', error: null })}
                            accessibilityRole="button"
                            accessibilityLabel={s.setAsideA11y(g.name)}
                            style={({ pressed }) => [
                              styles.small,
                              { borderColor: theme.line, opacity: pressed ? 0.7 : 1 },
                            ]}
                          >
                            <Text style={[styles.smallText, { color: theme.text }]}>{s.setAside}</Text>
                          </Pressable>
                        )}
                      </View>
                      {open && (
                        <View style={{ gap: 6 }}>
                          <View style={styles.topUpRow}>
                            <TextInput
                              onFocus={keyboard.onFocus}
                              value={topUp.text}
                              onChangeText={(text) => setTopUp({ ...topUp, text, error: null })}
                              placeholder={s.upTo(formatEgp(Math.min(free, g.target - g.saved)))}
                              placeholderTextColor={theme.muted}
                              keyboardType="decimal-pad"
                              autoFocus
                              style={[input, { flex: 1 }, topUp.error && styles.invalid]}
                              accessibilityLabel={s.amountA11y(g.name)}
                            />
                            <Pressable
                              onPress={() => confirmTopUp(g)}
                              accessibilityRole="button"
                              style={({ pressed }) => [
                                styles.confirm,
                                { backgroundColor: theme.text, opacity: pressed ? 0.85 : 1 },
                              ]}
                            >
                              <Text style={[styles.smallText, { color: theme.background }]}>{common.add}</Text>
                            </Pressable>
                            <Pressable
                              onPress={() => setTopUp(null)}
                              accessibilityRole="button"
                              accessibilityLabel={common.cancel}
                              hitSlop={8}
                            >
                              <X color={theme.muted} size={18} />
                            </Pressable>
                          </View>
                          <FieldError message={topUp.error} />
                        </View>
                      )}
                    </Appear>
                  );
                })}

                {adding ? (
                  <View style={styles.form}>
                    <View style={styles.formHead}>
                      <Text style={[styles.formTitle, { color: theme.text }]}>{s.newGoal}</Text>
                      <Pressable
                        onPress={() => {
                          setAdding(false);
                          setTried(false);
                        }}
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
                      placeholder={s.namePlaceholder}
                      placeholderTextColor={theme.muted}
                      style={[input, errors.name && styles.invalid]}
                      maxLength={60}
                      accessibilityLabel={s.nameA11y}
                    />
                    <FieldError message={errors.name} />
                    <TextInput
                      onFocus={keyboard.onFocus}
                      value={target}
                      onChangeText={setTarget}
                      placeholder={s.targetPlaceholder}
                      placeholderTextColor={theme.muted}
                      keyboardType="decimal-pad"
                      style={[input, errors.target && styles.invalid]}
                      accessibilityLabel={s.targetA11y}
                    />
                    <FieldError message={errors.target} />
                    <Pressable
                      onPress={create}
                      accessibilityRole="button"
                      style={({ pressed }) => [
                        styles.addButton,
                        { backgroundColor: theme.text, opacity: pressed ? 0.85 : 1 },
                      ]}
                    >
                      <Text style={[styles.addButtonText, { color: theme.background }]}>{s.addGoal}</Text>
                    </Pressable>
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
                    <Text style={[styles.goalName, { color: theme.text }]}>{s.addAGoal}</Text>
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
        title={s.deleteName(goals.find((x) => x.id === deleting)?.name ?? s.thisGoal)}
        body={s.deleteBody}
        confirmLabel={common.delete}
        onCancel={() => setDeleting(null)}
        onConfirm={() => deleting !== null && remove(deleting)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { paddingBottom: SPACE.bottom },
  body: { paddingHorizontal: PAGE_PADDING },
  goal: { paddingVertical: 14, gap: 8 },
  goalHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  goalName: { flex: 1, fontFamily: fonts.bold, fontSize: 15 },
  goalFoot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 32 },
  meta: { fontFamily: fonts.regular, fontSize: 12.5 },
  delete: { width: 28, height: 28, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  small: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 6 },
  smallText: { fontFamily: fonts.medium, fontSize: 13 },
  topUpRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  confirm: { borderRadius: 12, paddingHorizontal: 16, paddingVertical: 12 },
  iconBox: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  addRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60 },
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
  addButton: { borderRadius: 14, paddingVertical: 14, alignItems: 'center', marginTop: 4 },
  addButtonText: { fontFamily: fonts.bold, fontSize: 15 },
});
