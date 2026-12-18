import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import {
  CalendarDays,
  Check,
  ChevronRight,
  CreditCard,
  Plus,
  Smartphone,
  Trash2,
  Wallet,
  X,
} from 'lucide-react-native';
import { DayTimePicker } from './DayTimePicker';
import { formatTime, ordinal } from '../core/reminders';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Card, FieldRow, PAGE_PADDING, Section, SubHeader } from './ui';
import { baseSalary, scaleSplit, type AccountKey, type ExtraKey, type Plan } from '../core/budget';
import { formatEgp, parseAmount } from '../core/money';
import { checkAmount, checkIdentifier, checkName, checkPercents } from '../core/validation';
import { FieldError } from './FieldError';
import {
  addSource,
  updateSource,
  getPlan,
  getSchedules,
  getSources,
  removeSource,
  savePlan,
  saveSchedules,
  type Schedule,
  type Source,
} from '../db/repo';
import { scheduleNames, type ScheduleKey } from '../db/schema';
import { fonts, statusColors, useTheme } from '../theme';
import { palette, useAccounts } from '../db/accounts';
import { Appear, exit, reflow } from './motion';
import { useKeyboardScroll } from './useKeyboardScroll';
import { KeyboardSpacer } from './KeyboardSpacer';
import { EmptyState } from './EmptyState';
import { ConfirmDialog } from './ConfirmDialog';
import { NotificationsCard } from './NotificationsCard';
import { rescheduleNotifications } from '../db/notifications';
import { rereadSms } from '../db/smsSync';

const sourceKinds: { kind: Source['kind']; label: string }[] = [
  { kind: 'main', label: 'Main' },
  { kind: 'savings', label: 'Savings' },
  { kind: 'buffer', label: 'Buffer' },
];
const extraKeys: ExtraKey[] = ['savings', 'growth', 'personal'];

const poundsText = (piasters: number) => String(piasters / 100);
/** Empty or "0" means zero here (Growth has no fixed amount by default). */
const toPiasters = (text: string) => (text.trim() === '' || Number(text) === 0 ? 0 : parseAmount(text));

export type SettingsSectionKey = 'sources' | 'accounts' | 'reminders' | 'split';

export const sectionTitles: Record<SettingsSectionKey, { title: string; subtitle: string }> = {
  sources: { title: 'Cards & wallets', subtitle: 'My Pocket finds these in your bank and wallet messages' },
  accounts: { title: 'Accounts', subtitle: 'Names and colours' },
  reminders: { title: 'Reminders', subtitle: 'Day and time for each one' },
  split: { title: 'Monthly split', subtitle: 'Base salary, the split and extra money' },
};

/** One part of Settings, shown on its own page. All parts share the same loading and checks. */
export function SettingsSection({ section }: { section: SettingsSectionKey }) {
  const theme = useTheme();
  const keyboard = useKeyboardScroll();
  const { names: accountNames, colors: accountColors, save: saveAccount } = useAccounts();
  // Which account is being renamed / recoloured, and its draft values.
  const [editingAccount, setEditingAccount] = useState<AccountKey | null>(null);
  const [accountName, setAccountName] = useState('');
  const [accountColor, setAccountColor] = useState('');
  const db = useSQLiteContext();

  const [sources, setSources] = useState<Source[]>([]);
  const [amounts, setAmounts] = useState<Record<AccountKey, string> | null>(null);
  const [percents, setPercents] = useState<Record<ExtraKey, string> | null>(null);
  const [schedules, setSchedules] = useState<Record<ScheduleKey, Schedule> | null>(null);
  const [picking, setPicking] = useState<ScheduleKey | null>(null);
  const [saved, setSaved] = useState(false);
  const [baseText, setBaseText] = useState('');
  // The split as last loaded or saved, to tell whether anything was edited.
  const [loadedSplit, setLoadedSplit] = useState('');
  const [adding, setAdding] = useState(false);

  const [newName, setNewName] = useState('');
  const [newIdentifier, setNewIdentifier] = useState('');
  const [newKind, setNewKind] = useState<Source['kind']>('main');
  // Errors for empty fields show only after a first try at adding.
  const [triedSource, setTriedSource] = useState(false);
  // The card or wallet being edited (null: adding a new one), and the one waiting to be deleted.
  const [editingSource, setEditingSource] = useState<Source | null>(null);
  const [deletingSource, setDeletingSource] = useState<Source | null>(null);

  const load = useCallback(async () => {
    const [s, plan, sched] = await Promise.all([getSources(db), getPlan(db), getSchedules(db)]);
    setSources(s);
    setAmounts(Object.fromEntries(Object.entries(plan.amounts).map(([k, v]) => [k, poundsText(v)])) as never);
    const loadedAmounts = Object.fromEntries(Object.entries(plan.amounts).map(([k, v]) => [k, poundsText(v)]));
    const loadedPercents = Object.fromEntries(extraKeys.map((k) => [k, String(plan.extraPercents[k] ?? 0)]));
    setBaseText(poundsText(baseSalary(plan)));
    setPercents(loadedPercents as never);
    setLoadedSplit(JSON.stringify([loadedAmounts, loadedPercents, poundsText(baseSalary(plan))]));
    setSchedules(sched);
  }, [db]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  if (!amounts || !percents || !schedules) return null;

  // Validate the editable plan on every render; Save stays disabled until it's valid.
  const parsedAmounts = Object.fromEntries(Object.entries(amounts).map(([k, v]) => [k, toPiasters(v)]));
  const amountsValid = Object.values(parsedAmounts).every((v) => v !== null);
  const parsedPercents = Object.fromEntries(extraKeys.map((k) => [k, Number(percents[k] || 0)])) as Record<
    ExtraKey,
    number
  >;
  const percentError = checkPercents(parsedPercents);
  const assigned = amountsValid ? Object.values(parsedAmounts).reduce((a, b) => a! + b!, 0)! : null;
  const baseCheck = checkAmount(baseText);
  const base = baseCheck.ok ? baseCheck.value : null;
  // The split must add up to the base salary exactly.
  const unassigned = base !== null && assigned !== null ? base - assigned : null;
  const valid = amountsValid && base !== null && unassigned === 0 && !percentError;
  const changed = JSON.stringify([amounts, percents, baseText]) !== loadedSplit;
  const canSave = valid && changed;

  const accountNameCheck = checkName(accountName, 'Name', { max: 20 });
  const accountNameTaken =
    accountNameCheck.ok &&
    (Object.keys(accountNames) as AccountKey[]).some(
      (k) => k !== editingAccount && accountNames[k].toLowerCase() === accountNameCheck.value?.toLowerCase(),
    );
  const accountError = !accountNameCheck.ok
    ? accountNameCheck.error
    : accountNameTaken
      ? 'Another account already has this name'
      : null;

  function startEditingAccount(key: AccountKey) {
    setEditingAccount(key);
    setAccountName(accountNames[key]);
    setAccountColor(accountColors[key]);
  }

  const accountChanged =
    editingAccount !== null &&
    (accountName.trim() !== accountNames[editingAccount] || accountColor !== accountColors[editingAccount]);

  async function saveAccountMeta() {
    if (!editingAccount || !accountChanged || accountError || !accountNameCheck.ok || !accountNameCheck.value) return;
    await saveAccount(editingAccount, accountNameCheck.value, accountColor);
    setEditingAccount(null);
  }

  const nameCheck = checkName(newName, 'Name', { max: 30 });
  const idCheck = checkIdentifier(newIdentifier);
  const duplicate = idCheck.ok && sources.some((s) => s.identifier === idCheck.value && s.id !== editingSource?.id);
  const sourceChanged =
    !editingSource ||
    newName.trim() !== editingSource.name ||
    newIdentifier !== editingSource.identifier ||
    newKind !== editingSource.kind;
  const sourceErrors = {
    name: !nameCheck.ok && (triedSource || newName !== '') ? nameCheck.error : null,
    identifier: duplicate
      ? 'This number is already added'
      : !idCheck.ok && (triedSource || newIdentifier.replace(/\D/g, '').length >= 4)
        ? idCheck.error
        : null,
  };
  const amountsError = !amountsValid
    ? 'Amounts are numbers like 2000 or 1500.50'
    : !baseCheck.ok
      ? (baseCheck.error ?? 'Enter your base salary')
      : null;

  function setSplit(next: Record<AccountKey, number>) {
    setAmounts(Object.fromEntries(Object.entries(next).map(([k, v]) => [k, poundsText(v)])) as never);
  }

  async function add() {
    setTriedSource(true);
    if (!nameCheck.ok || !nameCheck.value || !idCheck.ok || duplicate) return;
    const values = { name: nameCheck.value, identifier: idCheck.value, kind: newKind };
    if (editingSource) await updateSource(db, editingSource.id, values);
    else await addSource(db, values);
    closeSourceForm();
    setSources(await getSources(db));
    // Messages read before this card was known can now match it.
    rereadSms(db).catch(() => {});
  }

  function closeSourceForm() {
    setNewName('');
    setNewIdentifier('');
    setNewKind('main');
    setTriedSource(false);
    setAdding(false);
    setEditingSource(null);
  }

  function editSource(source: Source) {
    setEditingSource(source);
    setNewName(source.name);
    setNewIdentifier(source.identifier);
    setNewKind(source.kind);
    setTriedSource(false);
    setAdding(true);
  }

  async function remove(id: number) {
    await removeSource(db, id);
    if (editingSource?.id === id) closeSourceForm();
    setSources(await getSources(db));
  }

  async function save() {
    if (!canSave || !schedules) return;
    await savePlan(db, { amounts: parsedAmounts as Plan['amounts'], extraPercents: parsedPercents });
    setLoadedSplit(JSON.stringify([amounts, percents, baseText]));
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }

  const input = [styles.input, { color: theme.text, backgroundColor: theme.background, borderColor: theme.line }];
  // Number fields sit inside FieldRow's bordered box, so they carry no border of their own.
  // Each is as wide as its value, so the number and its unit stay together in the middle of the box.
  const numberField = (value: string) => [
    styles.numberInput,
    { color: theme.text, width: Math.max(2, value.length) * 9.5 + 6 },
  ];

  return (
    <ScrollView {...keyboard.scrollProps} contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
      <SubHeader title={sectionTitles[section].title} subtitle={sectionTitles[section].subtitle} />
      <View style={styles.body}>
        {/* Sources */}
        {section === 'sources' && sources.length === 0 && !adding && (
          <EmptyState
            Icon={CreditCard}
            color={theme.info}
            title="No cards or wallets yet"
            body="Add each card by its last 4 digits and each wallet by its number, so My Pocket can read their messages."
            action="Add a card or wallet"
            onAction={() => setAdding(true)}
          />
        )}
        {section === 'sources' && (sources.length > 0 || adding) && (
          <Section title="Your cards and wallets" hint="Add each card by its last 4 digits, or a wallet by its number.">
            <Card>
              {sources
                .filter((s) => s.id !== editingSource?.id)
                .map((s) => (
                  <Appear index={0} key={s.id} exiting={exit} layout={reflow}>
                    <Pressable
                      onPress={() => editSource(s)}
                      accessibilityRole="button"
                      accessibilityLabel={`Edit ${s.name}`}
                      style={({ pressed }) => [styles.sourceRow, { opacity: pressed ? 0.7 : 1 }]}
                    >
                      <View style={[styles.sourceIcon, { backgroundColor: theme.raised }]}>
                        {s.identifier.length === 4 ? (
                          <CreditCard color={theme.muted} size={18} />
                        ) : (
                          <Smartphone color={theme.muted} size={18} />
                        )}
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.rowTitle, { color: theme.text }]}>{s.name}</Text>
                        <Text style={[styles.hint, { color: theme.muted }]}>
                          {s.identifier.length === 4 ? `•••• ${s.identifier}` : s.identifier} · {s.kind}
                        </Text>
                      </View>
                      <Pressable
                        onPress={() => setDeletingSource(s)}
                        accessibilityRole="button"
                        accessibilityLabel={`Remove ${s.name}`}
                        hitSlop={10}
                        style={({ pressed }) => [
                          styles.iconButton,
                          { backgroundColor: `${theme.danger}1F`, opacity: pressed ? 0.6 : 1 },
                        ]}
                      >
                        <Trash2 color={theme.danger} size={16} />
                      </Pressable>
                    </Pressable>
                  </Appear>
                ))}
              {adding ? (
                <View style={styles.form}>
                  <View style={styles.formHead}>
                    <Text style={[styles.formTitle, { color: theme.text }]}>
                      {editingSource ? 'Edit card or wallet' : 'New card or wallet'}
                    </Text>
                    <Pressable
                      onPress={closeSourceForm}
                      accessibilityRole="button"
                      accessibilityLabel="Cancel"
                      hitSlop={10}
                    >
                      <X color={theme.muted} size={18} />
                    </Pressable>
                  </View>
                  <TextInput
                    onFocus={keyboard.onFocus}
                    value={newName}
                    onChangeText={setNewName}
                    placeholder="Name, e.g. QNB card"
                    placeholderTextColor={theme.muted}
                    style={[input, sourceErrors.name && styles.invalid]}
                    maxLength={40}
                    accessibilityLabel="Source name"
                  />
                  <FieldError message={sourceErrors.name} />
                  <TextInput
                    onFocus={keyboard.onFocus}
                    value={newIdentifier}
                    onChangeText={setNewIdentifier}
                    placeholder="Last 4 digits or wallet number"
                    placeholderTextColor={theme.muted}
                    keyboardType="phone-pad"
                    style={[input, sourceErrors.identifier && styles.invalid]}
                    maxLength={16}
                    accessibilityLabel="Last 4 digits or wallet number"
                  />
                  <FieldError message={sourceErrors.identifier} />
                  <View style={styles.chips}>
                    {sourceKinds.map(({ kind, label }) => {
                      const selected = kind === newKind;
                      return (
                        <Pressable
                          key={kind}
                          onPress={() => setNewKind(kind)}
                          accessibilityRole="radio"
                          accessibilityState={{ selected }}
                          style={[
                            styles.chip,
                            { borderColor: selected ? theme.text : theme.line },
                            selected && { backgroundColor: theme.text },
                          ]}
                        >
                          <Text style={[styles.chipText, { color: selected ? theme.background : theme.text }]}>
                            {label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                  <Pressable
                    onPress={add}
                    disabled={!sourceChanged}
                    accessibilityRole="button"
                    style={({ pressed }) => [
                      styles.secondaryButton,
                      sourceChanged
                        ? { borderColor: theme.text, backgroundColor: theme.text, opacity: pressed ? 0.85 : 1 }
                        : { borderColor: theme.line },
                    ]}
                  >
                    {!editingSource && <Plus color={theme.background} size={16} strokeWidth={2.4} />}
                    <Text style={[styles.secondaryText, { color: sourceChanged ? theme.background : theme.muted }]}>
                      {!editingSource ? 'Add card or wallet' : sourceChanged ? 'Save changes' : 'No changes'}
                    </Text>
                  </Pressable>
                </View>
              ) : (
                <Pressable
                  onPress={() => setAdding(true)}
                  accessibilityRole="button"
                  style={({ pressed }) => [styles.addRow, { opacity: pressed ? 0.6 : 1 }]}
                >
                  <View style={[styles.sourceIcon, { backgroundColor: theme.raised }]}>
                    <Plus color={theme.text} size={18} strokeWidth={2.2} />
                  </View>
                  <Text style={[styles.rowTitle, { color: theme.text }]}>Add a card or wallet</Text>
                </Pressable>
              )}
            </Card>
          </Section>
        )}

        {/* Accounts: names and colours */}
        {section === 'accounts' && (
          <Section title="Your accounts" hint="Tap one to rename it or change its colour.">
            <Card>
              {(Object.keys(accountNames) as AccountKey[]).map((key) =>
                editingAccount === key ? (
                  <View key={key} style={styles.form}>
                    <View style={styles.formHead}>
                      <Text style={[styles.formTitle, { color: theme.text }]}>Edit account</Text>
                      <Pressable
                        onPress={() => setEditingAccount(null)}
                        accessibilityRole="button"
                        accessibilityLabel="Cancel editing"
                        hitSlop={10}
                      >
                        <X color={theme.muted} size={18} />
                      </Pressable>
                    </View>
                    <TextInput
                      onFocus={keyboard.onFocus}
                      value={accountName}
                      onChangeText={setAccountName}
                      placeholder="Account name"
                      placeholderTextColor={theme.muted}
                      style={[input, accountError && styles.invalid]}
                      maxLength={30}
                      accessibilityLabel="Account name"
                    />
                    <FieldError message={accountError} />
                    <View style={styles.swatches}>
                      {palette.map((c) => (
                        <Pressable
                          key={c}
                          onPress={() => setAccountColor(c)}
                          accessibilityRole="radio"
                          accessibilityState={{ selected: c === accountColor }}
                          accessibilityLabel={`Colour ${c}`}
                          style={[
                            styles.swatch,
                            { backgroundColor: c, borderColor: c === accountColor ? theme.text : 'transparent' },
                          ]}
                        >
                          {c === accountColor && <Check color={theme.background} size={16} strokeWidth={3} />}
                        </Pressable>
                      ))}
                    </View>
                    <Pressable
                      onPress={saveAccountMeta}
                      disabled={!!accountError || !accountChanged}
                      accessibilityRole="button"
                      style={({ pressed }) => [
                        styles.secondaryButton,
                        {
                          borderColor: accountError || !accountChanged ? theme.line : theme.text,
                          backgroundColor: accountError || !accountChanged ? 'transparent' : theme.text,
                          opacity: pressed ? 0.8 : 1,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.secondaryText,
                          { color: accountError || !accountChanged ? theme.muted : theme.background },
                        ]}
                      >
                        {accountChanged ? 'Save' : 'No changes'}
                      </Text>
                    </Pressable>
                  </View>
                ) : (
                  <Pressable
                    key={key}
                    onPress={() => startEditingAccount(key)}
                    accessibilityRole="button"
                    accessibilityLabel={`Edit ${accountNames[key]}`}
                    style={({ pressed }) => [styles.accountRow, { opacity: pressed ? 0.6 : 1 }]}
                  >
                    <View style={[styles.sourceIcon, { backgroundColor: accountColors[key] }]} />
                    <Text style={[styles.rowTitle, { color: theme.text, flex: 1 }]}>{accountNames[key]}</Text>
                    <ChevronRight color={theme.muted} size={18} />
                  </Pressable>
                ),
              )}
            </Card>
          </Section>
        )}

        {/* Dates */}
        {section === 'reminders' && <NotificationsCard />}
        {section === 'reminders' && (
          <Section title="Your reminders" hint="Tap one to choose its day and time.">
            <Card>
              {(Object.keys(schedules) as ScheduleKey[]).map((key) => (
                <Pressable
                  key={key}
                  onPress={() => setPicking(key)}
                  accessibilityRole="button"
                  accessibilityLabel={`${scheduleNames[key]}: ${ordinal(schedules[key].day)} at ${formatTime(schedules[key].minute)}`}
                  style={({ pressed }) => [styles.reminderRow, { opacity: pressed ? 0.7 : 1 }]}
                >
                  <View style={[styles.sourceIcon, { backgroundColor: theme.raised }]}>
                    <CalendarDays color={theme.muted} size={18} />
                  </View>
                  <Text style={[styles.rowTitle, styles.reminderName, { color: theme.text }]}>
                    {scheduleNames[key]}
                  </Text>
                  <View style={[styles.pill, { backgroundColor: theme.raised, borderColor: theme.line }]}>
                    <Text style={[styles.pillText, { color: theme.text }]}>{ordinal(schedules[key].day)}</Text>
                    <Text style={[styles.pillText, { color: theme.muted }]}>{formatTime(schedules[key].minute)}</Text>
                  </View>
                  <ChevronRight color={theme.muted} size={18} />
                </Pressable>
              ))}
            </Card>
          </Section>
        )}
        {picking && (
          <DayTimePicker
            visible
            title={scheduleNames[picking]}
            day={schedules[picking].day}
            minute={schedules[picking].minute}
            onClose={() => setPicking(null)}
            onDone={async (value) => {
              // Reminders save right away; no need to press Save changes as well.
              const next = { ...schedules, [picking]: value };
              setSchedules(next);
              setPicking(null);
              await saveSchedules(db, next);
              rescheduleNotifications(db, accountNames);
            }}
          />
        )}

        {/* Split */}
        {section === 'split' && (
          <>
            <Section
              title="Salary and split"
              hint="Your salary can change: edit it here. Changes apply from your next salary."
            >
              <Card>
                <FieldRow
                  lead={<Wallet color={theme.text} size={16} />}
                  label="Base salary"
                  invalid={!baseCheck.ok && baseCheck.error !== null}
                  unit="EGP"
                  field={
                    <TextInput
                      onFocus={keyboard.onFocus}
                      value={baseText}
                      onChangeText={setBaseText}
                      keyboardType="decimal-pad"
                      style={[numberField(baseText), styles.baseInput]}
                      maxLength={9}
                      accessibilityLabel="Base salary"
                    />
                  }
                />
                {(Object.keys(amounts) as AccountKey[]).map((key) => (
                  <FieldRow
                    key={key}
                    lead={<View style={[styles.dot, { backgroundColor: accountColors[key] }]} />}
                    label={accountNames[key]}
                    unit="EGP"
                    invalid={parsedAmounts[key] === null}
                    field={
                      <TextInput
                        onFocus={keyboard.onFocus}
                        value={amounts[key]}
                        onChangeText={(t) => setAmounts({ ...amounts, [key]: t })}
                        keyboardType="decimal-pad"
                        style={numberField(amounts[key])}
                        maxLength={9}
                        accessibilityLabel={`${accountNames[key]} monthly amount`}
                      />
                    }
                  />
                ))}
                {unassigned !== null && (
                  <View style={styles.status}>
                    <Text
                      style={[
                        styles.statusText,
                        { color: unassigned === 0 ? theme.success : unassigned > 0 ? theme.warning : theme.danger },
                      ]}
                    >
                      {unassigned === 0
                        ? 'Everything is assigned'
                        : unassigned > 0
                          ? `${formatEgp(unassigned)} EGP not assigned yet`
                          : `${formatEgp(-unassigned)} EGP more than your salary`}
                    </Text>
                    {unassigned !== 0 && (
                      <View style={styles.statusActions}>
                        {(parsedAmounts.savings ?? 0) + unassigned >= 0 && (
                          <Pressable
                            onPress={() =>
                              setSplit({
                                ...(parsedAmounts as Plan['amounts']),
                                savings: (parsedAmounts.savings ?? 0) + unassigned,
                              })
                            }
                            accessibilityRole="button"
                            style={({ pressed }) => [
                              styles.smallChip,
                              { borderColor: theme.line, opacity: pressed ? 0.6 : 1 },
                            ]}
                          >
                            <Text style={[styles.chipText, { color: theme.text }]}>
                              {unassigned > 0 ? 'Put it in Savings' : 'Take it from Savings'}
                            </Text>
                          </Pressable>
                        )}
                        <Pressable
                          onPress={() => setSplit(scaleSplit(parsedAmounts as Plan['amounts'], base!))}
                          accessibilityRole="button"
                          style={({ pressed }) => [
                            styles.smallChip,
                            { borderColor: theme.line, opacity: pressed ? 0.6 : 1 },
                          ]}
                        >
                          <Text style={[styles.chipText, { color: theme.text }]}>Scale the whole split</Text>
                        </Pressable>
                      </View>
                    )}
                  </View>
                )}
              </Card>
              <FieldError message={amountsError} />
            </Section>

            <Section title="Extra money" hint="How raises and freelance money are split.">
              <Card>
                {extraKeys.map((key) => (
                  <FieldRow
                    key={key}
                    lead={<View style={[styles.dot, { backgroundColor: accountColors[key] }]} />}
                    label={accountNames[key]}
                    unit="%"
                    invalid={!!percentError}
                    field={
                      <TextInput
                        onFocus={keyboard.onFocus}
                        value={percents[key]}
                        onChangeText={(t) => setPercents({ ...percents, [key]: t })}
                        keyboardType="number-pad"
                        style={numberField(percents[key])}
                        maxLength={3}
                        accessibilityLabel={`${accountNames[key]} share of extra money`}
                      />
                    }
                  />
                ))}
              </Card>
              <FieldError message={percentError} />
            </Section>

            <Pressable
              onPress={save}
              disabled={!canSave}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.button,
                {
                  backgroundColor: saved ? theme.success : canSave ? theme.text : theme.raised,
                  transform: [{ scale: pressed ? 0.98 : 1 }],
                },
              ]}
            >
              {saved && <Check color={theme.background} size={18} strokeWidth={2.6} />}
              <Text style={[styles.buttonText, { color: canSave ? theme.background : theme.muted }]}>
                {saved ? 'Saved' : !changed ? 'No changes' : valid ? 'Save changes' : 'Fix the fields above'}
              </Text>
            </Pressable>
          </>
        )}
      </View>
      <KeyboardSpacer />
      <ConfirmDialog
        visible={deletingSource !== null}
        Icon={Trash2}
        title={`Remove ${deletingSource?.name ?? 'this card'}?`}
        body="Its messages won't be read anymore. Movements you already have stay, with their amounts."
        confirmLabel="Remove"
        onCancel={() => setDeletingSource(null)}
        onConfirm={async () => {
          const id = deletingSource?.id;
          setDeletingSource(null);
          if (id !== undefined) await remove(id);
        }}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  accountRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56 },
  swatches: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  swatch: { width: 34, height: 34, borderRadius: 17, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  page: { paddingBottom: 40 },
  body: { paddingHorizontal: PAGE_PADDING },
  hint: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 19 },
  sourceRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60 },
  sourceIcon: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  iconButton: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  rowTitle: { fontFamily: fonts.medium, fontSize: 15 },
  reminderRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, paddingVertical: 8 },
  reminderName: { flex: 1, lineHeight: 20 },
  pill: {
    minWidth: 78,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
    alignItems: 'center',
  },
  pillText: { fontFamily: fonts.medium, fontSize: 12.5, lineHeight: 17 },
  form: { gap: 10, paddingVertical: 14 },
  formHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  addRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60 },
  baseInput: { fontFamily: fonts.bold },
  status: { paddingVertical: 12, gap: 10 },
  statusText: { fontFamily: fonts.medium, fontSize: 13 },
  statusActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  smallChip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7 },
  formTitle: { fontFamily: fonts.medium, fontSize: 14 },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontFamily: fonts.regular,
    fontSize: 15,
  },
  numberInput: {
    maxWidth: 88,
    textAlign: 'center',
    fontFamily: fonts.medium,
    fontSize: 15,
    paddingVertical: 10,
    borderWidth: 0,
  },
  invalid: { borderColor: statusColors.danger },
  dot: { width: 10, height: 10, borderRadius: 5 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderWidth: 1.5, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 7 },
  chipText: { fontFamily: fonts.medium, fontSize: 13 },
  secondaryButton: {
    flexDirection: 'row',
    gap: 6,
    borderWidth: 1.5,
    borderRadius: 12,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryText: { fontFamily: fonts.medium, fontSize: 15 },
  button: {
    flexDirection: 'row',
    gap: 8,
    borderRadius: 16,
    paddingVertical: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 20,
  },
  buttonText: { fontFamily: fonts.bold, fontSize: 16 },
});
