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
  X,
  ArrowDownUp,
} from 'lucide-react-native';
import { DayTimePicker } from './DayTimePicker';
import { formatTime, ordinal } from '../core/reminders';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { KeyboardRoom } from './KeyboardRoom';
import { ServiceIcon } from './ServiceIcon';
import { sourceIconKey } from '../core/banks';
import { Card, FieldRow, PAGE_PADDING, Section, SPACE, SubHeader } from './ui';
import { type AccountKey, type ExtraKey, type Plan } from '../core/budget';
import { formatEgp, parseAmount } from '../core/money';
import { checkIdentifier, checkName, checkPercents } from '../core/validation';
import { FieldError } from './FieldError';
import {
  addSource,
  updateSource,
  getBalances,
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
const allExtraKeys: ExtraKey[] = ['savings', 'growth', 'personal'];
// These accounts do a job in the app, so they can't be deleted.
const keptAccounts: Record<string, string> = {
  daily: 'Used for your daily spending',
  personal: 'Used for your weekly allowance',
  savings: 'Used for leftovers and goals',
};
// Reminders that belong to an account; they go when the account is deleted.
const reminderAccount: Partial<Record<ScheduleKey, AccountKey>> = { family: 'family', buffer: 'buffer' };
/** The account form's key while adding a new account. */
const NEW = 'new';

const poundsText = (piasters: number) => String(piasters / 100);
/** Empty or "0" means zero here. */
const toPiasters = (text: string) => (text.trim() === '' || Number(text) === 0 ? 0 : parseAmount(text));

export type SettingsSectionKey = 'sources' | 'accounts' | 'reminders' | 'split';

export const sectionTitles: Record<SettingsSectionKey, { title: string; subtitle: string }> = {
  sources: { title: 'Cards & wallets', subtitle: 'My Pocket finds these in your bank and wallet messages' },
  accounts: { title: 'Accounts', subtitle: 'Add, rename, recolour or delete' },
  reminders: { title: 'Reminders', subtitle: 'Day and time for each one' },
  split: { title: 'Monthly split', subtitle: 'Fixed amounts, shares and extra money' },
};

/** One part of Settings, shown on its own page. All parts share the same loading and checks. */
export function SettingsSection({ section }: { section: SettingsSectionKey }) {
  const theme = useTheme();
  const keyboard = useKeyboardScroll();
  const {
    names: accountNames,
    colors: accountColors,
    keys: activeKeys,
    save: saveAccount,
    add: addAccount,
    remove: removeAccount,
  } = useAccounts();
  const extraKeys = allExtraKeys.filter((k) => activeKeys.includes(k));
  // Which account is being renamed / recoloured (NEW: being added), and its draft values.
  const [editingAccount, setEditingAccount] = useState<AccountKey | null>(null);
  const [accountName, setAccountName] = useState('');
  const [accountColor, setAccountColor] = useState('');
  const db = useSQLiteContext();

  const [sources, setSources] = useState<Source[]>([]);
  // Per account: fixed (amount in EGP) or share (percent of what's left), and its text.
  const [modes, setModes] = useState<Record<AccountKey, 'fixed' | 'share'> | null>(null);
  const [values, setValues] = useState<Record<AccountKey, string> | null>(null);
  // Moving accounts between fixed and shares (the rows show a move button instead of a field).
  const [arranging, setArranging] = useState(false);
  const [percents, setPercents] = useState<Record<ExtraKey, string> | null>(null);
  const [schedules, setSchedules] = useState<Record<ScheduleKey, Schedule> | null>(null);
  const [picking, setPicking] = useState<ScheduleKey | null>(null);
  const [saved, setSaved] = useState(false);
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
  // The account waiting to be deleted, where its money goes, and what's left in each account.
  const [deletingAccount, setDeletingAccount] = useState<AccountKey | null>(null);
  const [moveTo, setMoveTo] = useState<AccountKey>('savings');
  const [left, setLeft] = useState<Record<AccountKey, number>>({});

  const load = useCallback(async () => {
    const [s, plan, sched, balances] = await Promise.all([
      getSources(db),
      getPlan(db),
      getSchedules(db),
      getBalances(db),
    ]);
    setSources(s);
    setLeft(Object.fromEntries(balances.map((b) => [b.key, b.left])));
    const keys = Object.keys(plan.amounts) as AccountKey[];
    const loadedModes = Object.fromEntries(keys.map((k) => [k, k in plan.shares ? 'share' : 'fixed']));
    const loadedValues = Object.fromEntries(
      keys.map((k) => [k, k in plan.shares ? String(plan.shares[k]) : poundsText(plan.amounts[k])]),
    );
    const loadedPercents = Object.fromEntries(allExtraKeys.map((k) => [k, String(plan.extraPercents[k] ?? 0)]));
    setModes(loadedModes as never);
    setValues(loadedValues as never);
    setPercents(loadedPercents as never);
    setLoadedSplit(JSON.stringify([loadedModes, loadedValues, loadedPercents]));
    setSchedules(sched);
  }, [db]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  if (!modes || !values || !percents || !schedules) return null;

  // Validate the editable plan on every render; Save stays disabled until it's valid.
  const accountKeys = Object.keys(values) as AccountKey[];
  const shareKeys = accountKeys.filter((k) => modes[k] === 'share');
  const parsedAmounts = Object.fromEntries(
    accountKeys.filter((k) => modes[k] === 'fixed').map((k) => [k, toPiasters(values[k])]),
  ) as Partial<Record<AccountKey, number | null>>;
  const amountsValid = Object.values(parsedAmounts).every((v) => v !== null);
  const fixedSum = Object.values(parsedAmounts).reduce<number>((a, b) => a + (b ?? 0), 0);
  const shares = Object.fromEntries(shareKeys.map((k) => [k, Number(values[k] || 0)])) as Partial<
    Record<AccountKey, number>
  >;
  const sharesTotal = Object.values(shares).reduce((a, b) => a! + b!, 0)!;
  const shareError = shareKeys.length > 0 ? checkPercents(shares as Record<string, number>) : null;
  const parsedPercents = Object.fromEntries(extraKeys.map((k) => [k, Number(percents[k] || 0)])) as Record<
    ExtraKey,
    number
  >;
  const percentError = checkPercents(parsedPercents);
  const valid = amountsValid && !shareError && !percentError;
  const changed = JSON.stringify([modes, values, percents]) !== loadedSplit;
  const canSave = valid && changed;

  const accountNameCheck = checkName(accountName, 'Name', { max: 20 });
  const accountNameTaken =
    accountNameCheck.ok &&
    activeKeys.some(
      (k) => k !== editingAccount && accountNames[k].toLowerCase() === accountNameCheck.value?.toLowerCase(),
    );
  const accountError = !accountNameCheck.ok
    ? accountNameCheck.error
    : accountNameTaken
      ? 'Another account already has this name'
      : null;

  function startEditingAccount(key: AccountKey) {
    setEditingAccount(key);
    setAccountName(key === NEW ? '' : accountNames[key]);
    // A new account starts with a colour no other account uses, when there is one.
    setAccountColor(
      key === NEW ? (palette.find((c) => !activeKeys.some((k) => accountColors[k] === c)) ?? palette[0]) : accountColors[key],
    );
  }

  const addingAccount = editingAccount === NEW;
  const accountChanged =
    addingAccount ||
    (editingAccount !== null &&
      (accountName.trim() !== accountNames[editingAccount] || accountColor !== accountColors[editingAccount]));
  // While adding, an empty name only shows its error once something was typed.
  const shownAccountError = addingAccount && accountName === '' ? null : accountError;

  async function saveAccountMeta() {
    if (!editingAccount || !accountChanged || accountError || !accountNameCheck.ok || !accountNameCheck.value) return;
    if (addingAccount) await addAccount(accountNameCheck.value, accountColor);
    else await saveAccount(editingAccount, accountNameCheck.value, accountColor);
    setEditingAccount(null);
  }

  function askDeleteAccount(key: AccountKey) {
    setMoveTo('savings');
    setDeletingAccount(key);
  }

  async function deleteAccount() {
    const key = deletingAccount;
    setDeletingAccount(null);
    if (!key) return;
    const amount = Math.max(0, left[key] ?? 0);
    if (editingAccount === key) setEditingAccount(null);
    await removeAccount(key, amount > 0 ? { to: moveTo, amount, note: `To ${accountNames[moveTo]}` } : null);
    await load();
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
  const amountsError = amountsValid ? null : 'Amounts are numbers like 2000 or 1500.50';

  const fixedKeys = accountKeys.filter((k) => modes[k] === 'fixed');

  // One account in the split: its amount or share, or while arranging, a tap to move it.
  const splitRow = (key: AccountKey) => {
    const fixed = modes[key] === 'fixed';
    const lead = <View style={[styles.dot, { backgroundColor: accountColors[key] }]} />;
    if (arranging) {
      return (
        <Pressable
          key={key}
          onPress={() => switchMode(key)}
          accessibilityRole="button"
          accessibilityLabel={`Move ${accountNames[key]} to ${fixed ? 'shares' : 'fixed'}`}
          style={({ pressed }) => ({ opacity: pressed ? 0.5 : 1 })}
        >
          <FieldRow
            lead={lead}
            label={accountNames[key]}
            field={
              <Text style={[styles.moveText, { color: theme.text }]}>{fixed ? 'Make it a share' : 'Make it fixed'}</Text>
            }
          />
        </Pressable>
      );
    }
    return (
      <FieldRow
        key={key}
        lead={lead}
        label={accountNames[key]}
        unit={fixed ? 'EGP' : '%'}
        invalid={fixed ? parsedAmounts[key] === null : !!shareError}
        field={
          <TextInput
            onFocus={keyboard.onFocus}
            value={values[key]}
            onChangeText={(t) => setValues({ ...values, [key]: t })}
            keyboardType={fixed ? 'decimal-pad' : 'number-pad'}
            style={numberField(values[key])}
            maxLength={fixed ? 9 : 3}
            accessibilityLabel={`${accountNames[key]} ${fixed ? 'monthly amount' : 'share in percent'}`}
          />
        }
      />
    );
  };

  function switchMode(key: AccountKey) {
    setModes({ ...modes!, [key]: modes![key] === 'fixed' ? 'share' : 'fixed' });
    setValues({ ...values!, [key]: '0' });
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
    const amounts = Object.fromEntries(accountKeys.map((k) => [k, parsedAmounts[k] ?? 0])) as Plan['amounts'];
    await savePlan(db, { amounts, shares, extraPercents: parsedPercents });
    setLoadedSplit(JSON.stringify([modes, values, percents]));
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }

  const input = [styles.input, { color: theme.text, backgroundColor: theme.background, borderColor: theme.line }];
  // Number fields sit inside FieldRow's bordered box, so they carry no border of their own. They
  // fill the box and end at the unit, so long numbers are never cut and digits line up in a column.
  const numberField = (_value: string) => [styles.numberInput, { color: theme.text }];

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
                      {sourceIconKey(s.name, s.identifier) ? (
                        <ServiceIcon iconKey={sourceIconKey(s.name, s.identifier)} name={s.name} size={36} />
                      ) : (
                        <View style={[styles.sourceIcon, { backgroundColor: theme.raised }]}>
                          {s.identifier.length === 4 ? (
                            <CreditCard color={theme.muted} size={18} />
                          ) : (
                            <Smartphone color={theme.muted} size={18} />
                          )}
                        </View>
                      )}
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

        {/* Accounts: add, rename, recolour, delete */}
        {section === 'accounts' && (
          <Section title="Your accounts" hint="Tap one to rename it or change its colour.">
            <Card>
              {[...activeKeys, ...(addingAccount ? [NEW] : [])].map((key) =>
                editingAccount === key ? (
                  <View key={key} style={styles.form}>
                    <View style={styles.formHead}>
                      <Text style={[styles.formTitle, { color: theme.text }]}>
                        {addingAccount ? 'New account' : 'Edit account'}
                      </Text>
                      <Pressable
                        onPress={() => setEditingAccount(null)}
                        accessibilityRole="button"
                        accessibilityLabel={addingAccount ? 'Cancel adding' : 'Cancel editing'}
                        hitSlop={10}
                      >
                        <X color={theme.muted} size={18} />
                      </Pressable>
                    </View>
                    <TextInput
                      onFocus={keyboard.onFocus}
                      value={accountName}
                      onChangeText={setAccountName}
                      placeholder={addingAccount ? 'Name, e.g. Car' : 'Account name'}
                      placeholderTextColor={theme.muted}
                      style={[input, shownAccountError && styles.invalid]}
                      maxLength={30}
                      autoFocus={addingAccount}
                      accessibilityLabel="Account name"
                    />
                    <FieldError message={shownAccountError} />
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
                    {addingAccount && (
                      <Text style={[styles.hint, { color: theme.muted }]}>
                        It starts at 0 EGP. Set its amount or share in Monthly split.
                      </Text>
                    )}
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
                      {addingAccount && (
                        <Plus color={accountError ? theme.muted : theme.background} size={16} strokeWidth={2.4} />
                      )}
                      <Text
                        style={[
                          styles.secondaryText,
                          { color: accountError || !accountChanged ? theme.muted : theme.background },
                        ]}
                      >
                        {addingAccount ? 'Add account' : accountChanged ? 'Save' : 'No changes'}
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
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.rowTitle, { color: theme.text }]}>{accountNames[key]}</Text>
                      {keptAccounts[key] && (
                        <Text style={[styles.hint, { color: theme.muted }]}>{keptAccounts[key]}</Text>
                      )}
                    </View>
                    {keptAccounts[key] ? (
                      <ChevronRight color={theme.muted} size={18} />
                    ) : (
                      <Pressable
                        onPress={() => askDeleteAccount(key)}
                        accessibilityRole="button"
                        accessibilityLabel={`Delete ${accountNames[key]}`}
                        hitSlop={10}
                        style={({ pressed }) => [
                          styles.iconButton,
                          { backgroundColor: `${theme.danger}1F`, opacity: pressed ? 0.6 : 1 },
                        ]}
                      >
                        <Trash2 color={theme.danger} size={16} />
                      </Pressable>
                    )}
                  </Pressable>
                ),
              )}
              {!addingAccount && (
                <Pressable
                  onPress={() => startEditingAccount(NEW)}
                  accessibilityRole="button"
                  style={({ pressed }) => [styles.addRow, { opacity: pressed ? 0.6 : 1 }]}
                >
                  <View style={[styles.sourceIcon, { backgroundColor: theme.raised }]}>
                    <Plus color={theme.text} size={18} strokeWidth={2.2} />
                  </View>
                  <Text style={[styles.rowTitle, { color: theme.text }]}>Add an account</Text>
                </Pressable>
              )}
            </Card>
          </Section>
        )}

        {/* Dates */}
        {section === 'reminders' && <NotificationsCard />}
        {section === 'reminders' && (
          <Section title="Your reminders" hint="Tap one to choose its day and time.">
            <Card>
              {(Object.keys(schedules) as ScheduleKey[])
                .filter((key) => {
                  const account = reminderAccount[key];
                  return !account || activeKeys.includes(account);
                })
                .map((key) => (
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
              title="Fixed every month"
              hint={arranging ? 'Tap an account to move it.' : 'Paid first from each salary.'}
              right={
                <Pressable
                  onPress={() => setArranging(!arranging)}
                  hitSlop={10}
                  accessibilityRole="button"
                  style={({ pressed }) => [styles.headerAction, { opacity: pressed ? 0.5 : 1 }]}
                >
                  {arranging ? (
                    <Check color={theme.text} size={14} strokeWidth={2.4} />
                  ) : (
                    <ArrowDownUp color={theme.text} size={14} strokeWidth={2.2} />
                  )}
                  <Text style={[styles.headerActionText, { color: theme.text }]}>
                    {arranging ? 'Done' : 'Fixed or share'}
                  </Text>
                </Pressable>
              }
            >
              <Card>
                {fixedKeys.length === 0 ? (
                  <Text style={[styles.emptyLine, { color: theme.muted }]}>Nothing fixed: every salary is shared.</Text>
                ) : (
                  fixedKeys.map((key) => splitRow(key))
                )}
              </Card>
              <FieldError message={amountsError} />
            </Section>

            <Section title="Shares of the rest" hint="What's left after the fixed amounts, by percent.">
              <Card>
                {shareKeys.length === 0 ? (
                  <Text style={[styles.emptyLine, { color: theme.muted }]}>
                    No shares: anything above {formatEgp(fixedSum)} EGP goes by the extra-money split.
                  </Text>
                ) : (
                  [
                    ...shareKeys.map((key) => splitRow(key)),
                    <View key="status" style={styles.status}>
                      <Text
                        style={[styles.statusText, { color: shareError === null ? theme.success : theme.warning }]}
                      >
                        {shareError === null
                          ? `Adds up to 100% of what's left after ${formatEgp(fixedSum)} EGP`
                          : Number.isInteger(sharesTotal) && sharesTotal !== 100
                            ? `Adds up to ${sharesTotal}%, needs 100%`
                            : shareError}
                      </Text>
                    </View>,
                  ]
                )}
              </Card>
            </Section>

            <Section title="Extra money" hint="How freelance money and bonuses are split.">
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
      <ConfirmDialog
        visible={deletingAccount !== null}
        Icon={Trash2}
        title={`Delete ${deletingAccount ? accountNames[deletingAccount] : 'this account'}?`}
        body={
          deletingAccount && (left[deletingAccount] ?? 0) > 0
            ? `${formatEgp(left[deletingAccount])} EGP is left in it this month. It moves to the account you pick. Past movements keep its name.`
            : 'It leaves your monthly split. Past movements keep its name.'
        }
        confirmLabel="Delete"
        onCancel={() => setDeletingAccount(null)}
        onConfirm={deleteAccount}
      >
        {deletingAccount && (left[deletingAccount] ?? 0) > 0 && (
          <View style={[styles.chips, styles.moveChips]}>
            {activeKeys
              .filter((k) => k !== deletingAccount)
              .map((k) => {
                const selected = k === moveTo;
                return (
                  <Pressable
                    key={k}
                    onPress={() => setMoveTo(k)}
                    accessibilityRole="radio"
                    accessibilityState={{ selected }}
                    accessibilityLabel={`Move it to ${accountNames[k]}`}
                    style={[
                      styles.chip,
                      styles.moveChip,
                      {
                        borderColor: selected ? accountColors[k] : theme.line,
                        backgroundColor: selected ? accountColors[k] : 'transparent',
                      },
                    ]}
                  >
                    {!selected && <View style={[styles.dot, { backgroundColor: accountColors[k] }]} />}
                    <Text style={[styles.chipText, { color: selected ? theme.background : theme.text }]}>
                      {accountNames[k]}
                    </Text>
                  </Pressable>
                );
              })}
          </View>
        )}
      </ConfirmDialog>
      <KeyboardRoom />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  accountRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56 },
  swatches: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  swatch: { width: 34, height: 34, borderRadius: 17, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  page: { paddingBottom: SPACE.bottom },
  body: { paddingHorizontal: PAGE_PADDING },
  hint: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 19 },
  sourceRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60 },
  sourceIcon: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  iconButton: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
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
  status: { paddingVertical: 12, gap: 10 },
  statusText: { fontFamily: fonts.medium, fontSize: 13 },
  // Same as FieldRow's unit text.
  headerAction: { flexDirection: 'row', alignItems: 'center', gap: 5, marginLeft: 'auto' },
  headerActionText: { fontFamily: fonts.medium, fontSize: 13 },
  // Same height as a number field, so rows don't jump when you start moving accounts.
  moveText: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 20, paddingVertical: 10 },
  emptyLine: { fontFamily: fonts.regular, fontSize: 13, paddingVertical: 14, lineHeight: 19 },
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
    flex: 1,
    minWidth: 0,
    paddingHorizontal: 0,
    textAlign: 'right',
    fontFamily: fonts.medium,
    fontSize: 15,
    paddingVertical: 10,
    borderWidth: 0,
  },
  invalid: { borderColor: statusColors.danger },
  dot: { width: 10, height: 10, borderRadius: 5 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderWidth: 1.5, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 7 },
  chipText: { fontFamily: fonts.medium, fontSize: 13 },
  moveChips: { justifyContent: 'center', marginTop: 16 },
  moveChip: { flexDirection: 'row', alignItems: 'center', gap: 6 },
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
