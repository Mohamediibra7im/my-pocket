import { Stack, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { AccountKey, ExtraKey, Plan } from '../core/budget';
import { formatEgp, parseAmount } from '../core/money';
import { checkIdentifier, checkPercents } from '../core/validation';
import {
  addSource,
  getPlan,
  getSchedules,
  getSources,
  removeSource,
  savePlan,
  saveSchedules,
  type Source,
} from '../db/repo';
import { accountNames, scheduleNames, type ScheduleKey } from '../db/schema';
import { accountColors, fonts, useTheme } from '../theme';

const sourceKinds: { kind: Source['kind']; label: string }[] = [
  { kind: 'main', label: 'Main' },
  { kind: 'savings', label: 'Savings' },
  { kind: 'buffer', label: 'Buffer' },
];
const extraKeys: ExtraKey[] = ['savings', 'growth', 'personal'];

const poundsText = (piasters: number) => String(piasters / 100);
/** Empty or "0" means zero here (Growth has no fixed amount by default). */
const toPiasters = (text: string) => (text.trim() === '' || Number(text) === 0 ? 0 : parseAmount(text));

export default function Settings() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const db = useSQLiteContext();

  const [sources, setSources] = useState<Source[]>([]);
  const [amounts, setAmounts] = useState<Record<AccountKey, string> | null>(null);
  const [percents, setPercents] = useState<Record<ExtraKey, string> | null>(null);
  const [days, setDays] = useState<Record<ScheduleKey, string> | null>(null);
  const [saved, setSaved] = useState(false);

  const [newName, setNewName] = useState('');
  const [newIdentifier, setNewIdentifier] = useState('');
  const [newKind, setNewKind] = useState<Source['kind']>('main');
  const [sourceError, setSourceError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [s, plan, sched] = await Promise.all([getSources(db), getPlan(db), getSchedules(db)]);
    setSources(s);
    setAmounts(Object.fromEntries(Object.entries(plan.amounts).map(([k, v]) => [k, poundsText(v)])) as never);
    setPercents(Object.fromEntries(extraKeys.map((k) => [k, String(plan.extraPercents[k] ?? 0)])) as never);
    setDays(Object.fromEntries(Object.entries(sched).map(([k, v]) => [k, String(v)])) as never);
  }, [db]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  if (!amounts || !percents || !days) return null;

  // Validate the editable plan on every render; Save stays disabled until it's valid.
  const parsedAmounts = Object.fromEntries(Object.entries(amounts).map(([k, v]) => [k, toPiasters(v)]));
  const amountsValid = Object.values(parsedAmounts).every((v) => v !== null);
  const parsedPercents = Object.fromEntries(extraKeys.map((k) => [k, Number(percents[k] || 0)])) as Record<
    ExtraKey,
    number
  >;
  const percentError = checkPercents(parsedPercents);
  const parsedDays = Object.fromEntries(Object.entries(days).map(([k, v]) => [k, Number(v)])) as Record<
    ScheduleKey,
    number
  >;
  const daysValid = Object.values(parsedDays).every((d) => Number.isInteger(d) && d >= 1 && d <= 31);
  const canSave = amountsValid && !percentError && daysValid;
  const base = amountsValid ? Object.values(parsedAmounts).reduce((a, b) => a! + b!, 0)! : null;

  async function add() {
    const id = checkIdentifier(newIdentifier);
    if (!newName.trim()) return setSourceError('Give it a name, like "QNB card"');
    if (!id.ok) return setSourceError(id.error);
    await addSource(db, { name: newName.trim(), identifier: id.value, kind: newKind });
    setNewName('');
    setNewIdentifier('');
    setSourceError(null);
    setSources(await getSources(db));
  }

  async function remove(id: number) {
    await removeSource(db, id);
    setSources(await getSources(db));
  }

  async function save() {
    if (!canSave) return;
    await savePlan(db, { amounts: parsedAmounts as Plan['amounts'], extraPercents: parsedPercents });
    await saveSchedules(db, parsedDays);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }

  const input = [styles.input, { color: theme.text, backgroundColor: theme.card, borderColor: theme.line }];

  return (
    <>
      <Stack.Screen
        options={{
          headerShown: true,
          title: 'Settings',
          headerShadowVisible: false,
          headerStyle: { backgroundColor: theme.background },
          headerTintColor: theme.text,
          headerTitleStyle: { fontFamily: fonts.bold },
        }}
      />
      <ScrollView
        contentContainerStyle={[styles.page, { paddingBottom: insets.bottom + 40 }]}
        keyboardShouldPersistTaps="handled"
      >
        {/* Sources */}
        <Text style={[styles.section, { color: theme.text }]}>Where your money is</Text>
        <Text style={[styles.hint, { color: theme.muted }]}>
          My Pocket finds these in your bank and wallet messages.
        </Text>
        {sources.map((s) => (
          <View key={s.id} style={[styles.sourceRow, { backgroundColor: theme.card, borderColor: theme.line }]}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.rowTitle, { color: theme.text }]}>{s.name}</Text>
              <Text style={[styles.hint, { color: theme.muted }]}>
                {s.identifier.length === 4 ? `•••• ${s.identifier}` : s.identifier} · {s.kind}
              </Text>
            </View>
            <Pressable onPress={() => remove(s.id)} accessibilityLabel={`Remove ${s.name}`} hitSlop={12}>
              <Text style={[styles.remove, { color: theme.muted }]}>Remove</Text>
            </Pressable>
          </View>
        ))}
        <View style={[styles.addBox, { borderColor: theme.line }]}>
          <TextInput
            value={newName}
            onChangeText={setNewName}
            placeholder="Name, e.g. QNB card"
            placeholderTextColor={theme.muted}
            style={input}
          />
          <TextInput
            value={newIdentifier}
            onChangeText={setNewIdentifier}
            placeholder="Last 4 digits or wallet number"
            placeholderTextColor={theme.muted}
            keyboardType="number-pad"
            style={input}
          />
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
                  <Text style={[styles.chipText, { color: selected ? theme.background : theme.text }]}>{label}</Text>
                </Pressable>
              );
            })}
          </View>
          {sourceError && <Text style={styles.error}>{sourceError}</Text>}
          <Pressable onPress={add} style={[styles.secondaryButton, { borderColor: theme.text }]}>
            <Text style={[styles.secondaryText, { color: theme.text }]}>Add</Text>
          </Pressable>
        </View>

        {/* Split */}
        <Text style={[styles.section, { color: theme.text }]}>Monthly split</Text>
        <Text style={[styles.hint, { color: theme.muted }]}>
          {base === null ? 'Check the amounts' : `Adds up to ${formatEgp(base)} EGP, your base salary.`} Changes apply
          from your next salary.
        </Text>
        {(Object.keys(amounts) as AccountKey[]).map((key) => (
          <View key={key} style={styles.fieldRow}>
            <View style={[styles.dot, { backgroundColor: accountColors[key] }]} />
            <Text style={[styles.rowTitle, { color: theme.text, flex: 1 }]}>{accountNames[key]}</Text>
            <TextInput
              value={amounts[key]}
              onChangeText={(t) => setAmounts({ ...amounts, [key]: t })}
              keyboardType="decimal-pad"
              style={[input, styles.numberInput, parsedAmounts[key] === null && styles.invalid]}
              accessibilityLabel={`${accountNames[key]} monthly amount`}
            />
            <Text style={[styles.unit, { color: theme.muted }]}>EGP</Text>
          </View>
        ))}

        <Text style={[styles.subsection, { color: theme.text }]}>Extra money (raises, freelance)</Text>
        {extraKeys.map((key) => (
          <View key={key} style={styles.fieldRow}>
            <View style={[styles.dot, { backgroundColor: accountColors[key] }]} />
            <Text style={[styles.rowTitle, { color: theme.text, flex: 1 }]}>{accountNames[key]}</Text>
            <TextInput
              value={percents[key]}
              onChangeText={(t) => setPercents({ ...percents, [key]: t })}
              keyboardType="number-pad"
              style={[input, styles.numberInput]}
              accessibilityLabel={`${accountNames[key]} share of extra money`}
            />
            <Text style={[styles.unit, { color: theme.muted }]}>%</Text>
          </View>
        ))}
        {percentError && <Text style={styles.error}>{percentError}</Text>}

        {/* Dates */}
        <Text style={[styles.section, { color: theme.text }]}>Dates</Text>
        <Text style={[styles.hint, { color: theme.muted }]}>Day of the month for each reminder.</Text>
        {(Object.keys(days) as ScheduleKey[]).map((key) => (
          <View key={key} style={styles.fieldRow}>
            <Text style={[styles.rowTitle, { color: theme.text, flex: 1 }]}>{scheduleNames[key]}</Text>
            <TextInput
              value={days[key]}
              onChangeText={(t) => setDays({ ...days, [key]: t })}
              keyboardType="number-pad"
              maxLength={2}
              style={[input, styles.dayInput, !(parsedDays[key] >= 1 && parsedDays[key] <= 31) && styles.invalid]}
              accessibilityLabel={`${scheduleNames[key]} day of month`}
            />
          </View>
        ))}
        {!daysValid && <Text style={styles.error}>Days go from 1 to 31</Text>}

        <Pressable
          onPress={save}
          disabled={!canSave}
          style={({ pressed }) => [
            styles.button,
            { backgroundColor: theme.text, opacity: !canSave ? 0.35 : pressed ? 0.85 : 1 },
          ]}
        >
          <Text style={[styles.buttonText, { color: theme.background }]}>{saved ? 'Saved' : 'Save changes'}</Text>
        </Pressable>
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  page: { padding: 20, gap: 10 },
  section: { fontFamily: fonts.bold, fontSize: 20, marginTop: 20 },
  subsection: { fontFamily: fonts.medium, fontSize: 15, marginTop: 14 },
  hint: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 19 },
  sourceRow: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderRadius: 16, padding: 14 },
  rowTitle: { fontFamily: fonts.medium, fontSize: 15 },
  remove: { fontFamily: fonts.medium, fontSize: 13 },
  addBox: { borderWidth: 1, borderStyle: 'dashed', borderRadius: 16, padding: 14, gap: 10 },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontFamily: fonts.regular,
    fontSize: 15,
  },
  numberInput: { width: 96, textAlign: 'right', fontFamily: fonts.medium },
  dayInput: { width: 56, textAlign: 'center', fontFamily: fonts.medium },
  invalid: { borderColor: '#C2452D' },
  unit: { fontFamily: fonts.medium, fontSize: 13, width: 30 },
  fieldRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  chips: { flexDirection: 'row', gap: 8 },
  chip: { borderWidth: 1.5, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 7 },
  chipText: { fontFamily: fonts.medium, fontSize: 13 },
  error: { fontFamily: fonts.medium, fontSize: 13, color: '#C2452D' },
  secondaryButton: { borderWidth: 1.5, borderRadius: 12, paddingVertical: 10, alignItems: 'center' },
  secondaryText: { fontFamily: fonts.medium, fontSize: 15 },
  button: { borderRadius: 16, paddingVertical: 16, alignItems: 'center', marginTop: 24 },
  buttonText: { fontFamily: fonts.medium, fontSize: 16 },
});
