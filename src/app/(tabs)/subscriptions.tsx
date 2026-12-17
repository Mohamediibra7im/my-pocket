import * as Haptics from 'expo-haptics';
import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { Check } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import Animated, { FadeInDown, FadeOut, LinearTransition } from 'react-native-reanimated';
import { ProgressBar } from '../../components/ProgressBar';
import { formatEgp } from '../../core/money';
import { checkAmount, checkName } from '../../core/validation';
import { FieldError } from '../../components/FieldError';
import {
  daysUntil,
  parseDate,
  potStatus,
  potTarget,
  todayIso,
  type Cycle,
  type Subscription,
} from '../../core/subscriptions';
import { addSubscription, addToPot, cancelSubscription, getPot, getSubscriptions, markPaid } from '../../db/repo';
import { accountColors, fonts, useTheme } from '../../theme';
import { ScreenTitle } from '../../components/ui';

const potColor = accountColors.personal;

function renewalText(renewsOn: string) {
  const days = daysUntil(renewsOn, todayIso());
  if (days === 0) return 'Renews today';
  if (days === 1) return 'Renews tomorrow';
  if (days > 1) return `Renews in ${days} days`;
  return `Overdue by ${-days} day${days === -1 ? '' : 's'}`;
}

export default function Subscriptions() {
  const theme = useTheme();
  const db = useSQLiteContext();

  const [subs, setSubs] = useState<Subscription[]>([]);
  const [pot, setPot] = useState<{ saved: number; paid: number; paidIds: Set<number> } | null>(null);
  const [potInput, setPotInput] = useState('');

  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [cycle, setCycle] = useState<Cycle>('monthly');
  const [renews, setRenews] = useState('');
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
  const date = parseDate(renews);
  const dateError =
    renews.trim() === ''
      ? 'Next renewal date is required'
      : date === null
        ? 'Use a real date as DD/MM/YYYY, like 05/01/2027'
        : daysUntil(date, todayIso()) < -31
          ? 'That date is more than a month ago'
          : daysUntil(date, todayIso()) > 366
            ? 'Pick a date within the next year'
            : null;
  const errors = {
    name: !nameCheck.ok && (tried || name !== '') ? nameCheck.error : null,
    price: !priceCheck.ok ? (priceCheck.error ?? (tried ? 'Price is required' : null)) : null,
    date: dateError && (tried || renews !== '') ? dateError : null,
  };
  const valid = nameCheck.ok && priceCheck.ok && dateError === null;

  async function savePot() {
    if (potAmount === null) return;
    await addToPot(db, potAmount);
    setPotInput('');
    await load();
  }

  async function add() {
    setTried(true);
    if (!valid || !nameCheck.ok || !nameCheck.value || !priceCheck.ok || date === null) return;
    await addSubscription(db, { name: nameCheck.value, price: priceCheck.value, cycle, renewsOn: date, trial });
    setName('');
    setPrice('');
    setRenews('');
    setTrial(false);
    setTried(false);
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

  const input = [styles.input, { color: theme.text, backgroundColor: theme.card, borderColor: theme.line }];
  const chip = (selected: boolean) => [
    styles.chip,
    { borderColor: selected ? theme.text : theme.line },
    selected && { backgroundColor: theme.text },
  ];
  const chipText = (selected: boolean) => [styles.chipText, { color: selected ? theme.background : theme.text }];

  return (
    <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
      <ScreenTitle flush title="Subscriptions" subtitle="Save for renewals, a little at a time" />
      {/* Pot */}
      <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.line }]}>
        <Text style={[styles.label, { color: theme.muted }]}>Subscriptions pot · inside Personal</Text>
        <Text style={[styles.big, { color: theme.text }]}>
          {formatEgp(pot.saved)}
          <Text style={[styles.unit, { color: theme.muted }]}> of {formatEgp(target)} EGP</Text>
        </Text>
        <ProgressBar progress={status.progress} color={potColor} track={theme.line} height={8} />
        <Text style={[styles.hint, { color: theme.muted }]}>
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
            style={[input, { flex: 1, minWidth: 0 }]}
            accessibilityLabel="Amount to add to the pot"
            onSubmitEditing={savePot}
          />
          <Pressable
            onPress={savePot}
            disabled={potAmount === null}
            style={[styles.smallButton, { backgroundColor: theme.text, opacity: potAmount === null ? 0.35 : 1 }]}
          >
            <Text style={[styles.smallButtonText, { color: theme.background }]}>Add to pot</Text>
          </Pressable>
        </View>
        <FieldError message={potCheck.ok ? null : potCheck.error} />
      </View>

      {/* List */}
      {subs.length > 0 && (
        <Text style={[styles.section, { color: theme.text }]}>
          Yours <Text style={[styles.unit, { color: theme.muted }]}>· {formatEgp(target)} EGP a month</Text>
        </Text>
      )}
      {subs.map((s) => {
        const paid = pot.paidIds.has(s.id);
        return (
          <Animated.View
            key={s.id}
            entering={FadeInDown.springify()}
            exiting={FadeOut.duration(200)}
            layout={LinearTransition.springify()}
            style={[styles.subRow, { backgroundColor: theme.card, borderColor: theme.line }]}
          >
            <View style={{ flex: 1, gap: 2 }}>
              <View style={styles.inline}>
                <Text style={[styles.rowTitle, { color: theme.text }]}>{s.name}</Text>
                {s.trial && (
                  <View style={[styles.badge, { borderColor: theme.muted }]}>
                    <Text style={[styles.badgeText, { color: theme.muted }]}>Trial</Text>
                  </View>
                )}
              </View>
              <Text style={[styles.hint, { color: theme.muted }]}>
                {formatEgp(s.price)} EGP {s.cycle === 'monthly' ? 'a month' : 'a year'} · {renewalText(s.renewsOn)}
              </Text>
              <Pressable onPress={() => cancel(s)} hitSlop={8} accessibilityLabel={`I cancelled ${s.name}`}>
                <Text style={[styles.link, { color: theme.muted }]}>I cancelled it</Text>
              </Pressable>
            </View>
            {paid ? (
              <View style={styles.paid}>
                <Check color={accountColors.savings} size={18} strokeWidth={2.5} />
                <Text style={[styles.paidText, { color: accountColors.savings }]}>Paid</Text>
              </View>
            ) : (
              <Pressable
                onPress={() => pay(s)}
                accessibilityLabel={`Mark ${s.name} as paid`}
                style={[styles.outlineButton, { borderColor: theme.text }]}
              >
                <Text style={[styles.smallButtonText, { color: theme.text }]}>I paid</Text>
              </Pressable>
            )}
          </Animated.View>
        );
      })}

      {/* Add */}
      <Text style={[styles.section, { color: theme.text }]}>Add a subscription</Text>
      <View style={[styles.addBox, { borderColor: theme.line }]}>
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder="Name, e.g. Netflix"
          placeholderTextColor={theme.muted}
          style={[input, errors.name && { borderColor: theme.danger }]}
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
          style={[input, errors.price && { borderColor: theme.danger }]}
          accessibilityLabel="Price"
        />
        <FieldError message={errors.price} />
        <View style={styles.inline}>
          <Pressable onPress={() => setCycle('monthly')} style={chip(cycle === 'monthly')}>
            <Text style={chipText(cycle === 'monthly')}>Monthly</Text>
          </Pressable>
          <Pressable onPress={() => setCycle('yearly')} style={chip(cycle === 'yearly')}>
            <Text style={chipText(cycle === 'yearly')}>Yearly</Text>
          </Pressable>
        </View>
        <TextInput
          value={renews}
          onChangeText={setRenews}
          placeholder="Next renewal, DD/MM/YYYY"
          placeholderTextColor={theme.muted}
          keyboardType="numbers-and-punctuation"
          style={[input, errors.date && { borderColor: theme.danger }]}
          maxLength={10}
          accessibilityLabel="Next renewal date"
        />
        <FieldError message={errors.date} />
        <Pressable
          onPress={() => setTrial(!trial)}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: trial }}
          style={[chip(trial), { alignSelf: 'flex-start' }]}
        >
          <Text style={chipText(trial)}>Free trial</Text>
        </Pressable>
        <Pressable
          onPress={add}
          style={[
            styles.outlineButton,
            { borderColor: theme.text, alignItems: 'center', opacity: tried && !valid ? 0.4 : 1 },
          ]}
        >
          <Text style={[styles.smallButtonText, { color: theme.text }]}>Add subscription</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { paddingHorizontal: 20, paddingBottom: 40, gap: 10 },
  card: { borderWidth: 1, borderRadius: 20, padding: 16, gap: 10 },
  label: { fontFamily: fonts.medium, fontSize: 13 },
  big: { fontFamily: fonts.bold, fontSize: 32 },
  unit: { fontFamily: fonts.medium, fontSize: 14 },
  track: { height: 8, borderRadius: 4, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 4 },
  hint: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 19 },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontFamily: fonts.regular,
    fontSize: 15,
  },
  smallButton: { borderRadius: 12, paddingHorizontal: 16, paddingVertical: 11 },
  smallButtonText: { fontFamily: fonts.medium, fontSize: 14 },
  outlineButton: { borderWidth: 1.5, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 9 },
  section: { fontFamily: fonts.bold, fontSize: 20, marginTop: 18 },
  subRow: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderRadius: 16, padding: 14 },
  rowTitle: { fontFamily: fonts.medium, fontSize: 16 },
  badge: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 1 },
  badgeText: { fontFamily: fonts.medium, fontSize: 11 },
  link: { fontFamily: fonts.medium, fontSize: 12, textDecorationLine: 'underline', marginTop: 2 },
  paid: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  paidText: { fontFamily: fonts.medium, fontSize: 14 },
  addBox: { borderWidth: 1, borderStyle: 'dashed', borderRadius: 16, padding: 14, gap: 10 },
  chip: { borderWidth: 1.5, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7 },
  chipText: { fontFamily: fonts.medium, fontSize: 13 },
});
