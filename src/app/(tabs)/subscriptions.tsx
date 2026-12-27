import * as Haptics from 'expo-haptics';
import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { Ban, CalendarDays, Check, ChevronRight, Pencil, Plus, Repeat, RotateCcw, Trash2, X } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, Keyboard } from 'react-native';
import { KeyboardRoom } from '../../components/KeyboardRoom';
import { CalendarPicker } from '../../components/CalendarPicker';
import { FieldError } from '../../components/FieldError';
import { ProgressBar } from '../../components/ProgressBar';
import { Card, PAGE_PADDING, ScreenTitle, Section, SPACE } from '../../components/ui';
import { formatEgp, toInputAmount } from '../../core/money';
import { formatDate } from '../../core/reminders';
import { daysUntil, potStatus, potTarget, todayIso, usualPayer, type Cycle, type Subscription } from '../../core/subscriptions';
import type { AccountKey } from '../../core/budget';
import { checkAmount, checkName } from '../../core/validation';
import {
  addSubscription,
  addToPot,
  cancelSubscription,
  deleteSubscription,
  findSubscriptionPayment,
  getPot,
  getSubscriptions,
  markPaid,
  markUnpaid,
  updateSubscription,
} from '../../db/repo';
import { fonts, statusColors, useTheme } from '../../theme';
import { useAccounts } from '../../db/accounts';
import { Appear, exit, reflow } from '../../components/motion';
import { EmptyState } from '../../components/EmptyState';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { IconPicker } from '../../components/IconPicker';
import { ServiceIcon } from '../../components/ServiceIcon';
import { matchService } from '../../core/services';
import { useKeyboardScroll } from '../../components/useKeyboardScroll';
import { common, plural, withCurrency } from '../../i18n/common';
import { defineStrings, flipX } from '../../i18n/lang';

const days = (n: number) =>
  plural(n, { one: 'day', many: 'days' }, { one: 'يوم واحد', two: 'يومين', few: 'أيام', many: 'يومًا' });
const subsCount = (n: number) =>
  plural(
    n,
    { one: 'subscription', many: 'subscriptions' },
    { one: 'اشتراك واحد', two: 'اشتراكان', few: 'اشتراكات', many: 'اشتراكًا' },
  );

const s = defineStrings({
  en: {
    renewsToday: 'Renews today',
    renewsTomorrow: 'Renews tomorrow',
    renewsIn: (n: number) => `Renews in ${days(n)}`,
    overdueBy: (n: number) => `Overdue by ${days(n)}`,
    nameLabel: 'Name',
    pickDate: 'Pick the next renewal date',
    dateTooOld: 'That date is more than a month ago',
    dateTooFar: 'Pick a date within the next year',
    priceRequired: 'Price is required',
    title: 'Subscriptions',
    subtitle: 'Save for renewals, a little at a time',
    pot: 'Subscriptions pot',
    potHint: 'Money you set aside for renewals.',
    saved: `${common.currency} saved`,
    ofTarget: (target: string) => `of ${withCurrency(target)}`,
    setTarget: 'Add a subscription to set a target.',
    saveMore: (amount: string) => `Save ${withCurrency(amount)} more this month.`,
    covered: (amount: string) => `Covered. ${withCurrency(amount)} left in the pot.`,
    amount: 'Amount',
    amountLabel: 'Amount to add to the pot',
    addToPot: 'Add to pot',
    emptyTitle: 'No subscriptions yet',
    emptyBody: 'Add Netflix, your phone plan or anything that renews. Then save for it in a pot, a little every month.',
    addSub: 'Add a subscription',
    yours: 'Yours',
    countHint: (n: number) => `${subsCount(n)}. Tap one to edit it.`,
    nothingYet: 'Nothing yet. Add your first one.',
    editName: (name: string) => `Edit ${name}`,
    trial: 'Trial',
    perMonth: `${common.currency} / month`,
    perYear: `${common.currency} / year`,
    paidThisMonth: 'Paid this month',
    markUnpaidLabel: (name: string) => `Mark ${name} as unpaid`,
    undo: 'Undo',
    markPaidLabel: (name: string) => `Mark ${name} as paid`,
    markPaid: 'Mark as paid',
    newSub: 'New subscription',
    editSub: 'Edit subscription',
    cancelAdding: 'Cancel adding',
    changeIcon: 'Change the icon',
    namePlaceholder: 'Name, e.g. Netflix',
    nameField: 'Subscription name',
    pricePlaceholder: `Price in ${common.currency}`,
    price: 'Price',
    monthly: 'Monthly',
    yearly: 'Yearly',
    freeTrial: 'Free trial',
    nextRenewalDate: 'Next renewal date',
    paidFrom: 'Paid from',
    renewsOn: (date: string) => `Renews ${date}`,
    addSubButton: 'Add subscription',
    iCancelled: 'I cancelled it',
    unpaidTitle: (name: string | null) => `Mark ${name ?? 'it'} as unpaid?`,
    unpaidBody: (amount: string, account: string) =>
      `The ${withCurrency(amount)} payment is removed: it goes back to ${account} and the pot, and the renewal date goes back too.`,
    unpaidBankBody: (account: string) =>
      `The renewal date and the pot go back. The payment itself stays in ${account}, because your bank reported it.`,
    markUnpaid: 'Mark unpaid',
    recordedTitle: 'Is it this payment?',
    recordedBody: (amount: string, place: string | null, date: string, account: string) =>
      `A bank message from ${date} shows ${withCurrency(amount)}${place ? ` at ${place}` : ''}. If it’s the same payment, it counts once and comes out of ${account}.`,
    samePayment: 'Same payment',
    anotherPayment: 'Another one',
    deleteTitle: (name: string | null) => `Delete ${name ?? 'this subscription'}?`,
    deleteBody: "It's removed for good. Payments you already made stay in Activity.",
    cancelledTitle: (name: string | null) => `Cancelled ${name ?? 'it'}?`,
    cancelledBody: 'It stops renewing here and no longer counts toward the pot. Its past payments stay.',
    yesCancelled: 'Yes, cancelled',
    nextRenewal: 'Next renewal',
  },
  ar: {
    renewsToday: 'يتجدد اليوم',
    renewsTomorrow: 'يتجدد غدًا',
    renewsIn: (n: number) => `يتجدد بعد ${days(n)}`,
    overdueBy: (n: number) => `متأخر ${days(n)}`,
    nameLabel: 'الاسم',
    pickDate: 'اختر موعد التجديد القادم',
    dateTooOld: 'هذا التاريخ مضى عليه أكثر من شهر',
    dateTooFar: 'اختر تاريخًا خلال السنة القادمة',
    priceRequired: 'السعر مطلوب',
    title: 'الاشتراكات',
    subtitle: 'ادّخر للتجديدات، شيئًا فشيئًا',
    pot: 'حصالة الاشتراكات',
    potHint: 'مبلغ تجنّبه للتجديدات.',
    saved: `${common.currency} مدّخرة`,
    ofTarget: (target: string) => `من ${withCurrency(target)}`,
    setTarget: 'أضف اشتراكًا لتحديد هدف.',
    saveMore: (amount: string) => `ادّخر ${withCurrency(amount)} أخرى هذا الشهر.`,
    covered: (amount: string) => `مغطّاة. باقي ${withCurrency(amount)} في الحصالة.`,
    amount: 'المبلغ',
    amountLabel: 'المبلغ المضاف إلى الحصالة',
    addToPot: 'أضف للحصالة',
    emptyTitle: 'لا اشتراكات بعد',
    emptyBody: 'أضف Netflix أو باقة موبايلك أو أي شيء يتجدد. ثم ادّخر له في حصالة، شيئًا كل شهر.',
    addSub: 'إضافة اشتراك',
    yours: 'اشتراكاتك',
    countHint: (n: number) => `${subsCount(n)}. اضغط على أي منها لتعديله.`,
    nothingYet: 'لا شيء بعد. أضف أول اشتراك.',
    editName: (name: string) => `تعديل ${name}`,
    trial: 'تجربة',
    perMonth: `${common.currency} / شهر`,
    perYear: `${common.currency} / سنة`,
    paidThisMonth: 'مدفوع هذا الشهر',
    markUnpaidLabel: (name: string) => `اعتبار ${name} غير مدفوع`,
    undo: 'تراجع',
    markPaidLabel: (name: string) => `اعتبار ${name} مدفوعًا`,
    markPaid: 'تم الدفع',
    newSub: 'اشتراك جديد',
    editSub: 'تعديل الاشتراك',
    cancelAdding: 'إلغاء الإضافة',
    changeIcon: 'تغيير الأيقونة',
    namePlaceholder: 'الاسم، مثل Netflix',
    nameField: 'اسم الاشتراك',
    pricePlaceholder: 'السعر بالجنيه',
    price: 'السعر',
    monthly: 'شهري',
    yearly: 'سنوي',
    freeTrial: 'تجربة مجانية',
    nextRenewalDate: 'موعد التجديد القادم',
    paidFrom: 'يُدفع من',
    renewsOn: (date: string) => `يتجدد ${date}`,
    addSubButton: 'إضافة الاشتراك',
    iCancelled: 'ألغيته',
    unpaidTitle: (name: string | null) => `اعتبار ${name ?? 'الاشتراك'} غير مدفوع؟`,
    unpaidBody: (amount: string, account: string) =>
      `ستُحذف دفعة ${withCurrency(amount)}: يعود المبلغ إلى ${account} والحصالة، ويرجع موعد التجديد أيضًا.`,
    unpaidBankBody: (account: string) =>
      `يرجع موعد التجديد والحصالة كما كانا. أما الدفعة نفسها فتبقى في ${account} لأن البنك أبلغ بها.`,
    markUnpaid: 'غير مدفوع',
    recordedTitle: 'هل هي الدفعة نفسها؟',
    recordedBody: (amount: string, place: string | null, date: string, account: string) =>
      `رسالة من البنك بتاريخ ${date} فيها ${withCurrency(amount)}${place ? ` لدى ${place}` : ''}. إن كانت الدفعة نفسها فستُحسب مرة واحدة وتُخصم من ${account}.`,
    samePayment: 'الدفعة نفسها',
    anotherPayment: 'دفعة أخرى',
    deleteTitle: (name: string | null) => `حذف ${name ?? 'هذا الاشتراك'}؟`,
    deleteBody: 'سيُحذف نهائيًا. الدفعات التي تمت تبقى في الحركة.',
    cancelledTitle: (name: string | null) => `هل ألغيت ${name ?? 'الاشتراك'}؟`,
    cancelledBody: 'لن يتجدد هنا ولن يُحسب في الحصالة بعد الآن. دفعاته السابقة تبقى.',
    yesCancelled: 'نعم، ألغيته',
    nextRenewal: 'التجديد القادم',
  },
});

type SubscriptionPayment = NonNullable<Awaited<ReturnType<typeof findSubscriptionPayment>>>;

/** Overdue is red, today or tomorrow is yellow, later is plain. */
function renewalTone(renewsOn: string): 'danger' | 'warning' | null {
  const days = daysUntil(renewsOn, todayIso());
  return days < 0 ? 'danger' : days <= 1 ? 'warning' : null;
}

function renewalText(renewsOn: string) {
  const days = daysUntil(renewsOn, todayIso());
  if (days === 0) return s.renewsToday;
  if (days === 1) return s.renewsTomorrow;
  if (days > 1) return s.renewsIn(days);
  return s.overdueBy(-days);
}

export default function Subscriptions() {
  const theme = useTheme();
  const keyboard = useKeyboardScroll();
  const { colors: accountColors, names: accountNames, keys: accountKeys, spendKeys } = useAccounts();
  const potColor = accountColors[usualPayer(accountKeys)];
  const db = useSQLiteContext();

  const [subs, setSubs] = useState<Subscription[]>([]);
  const [pot, setPot] = useState<Awaited<ReturnType<typeof getPot>> | null>(null);
  const [potInput, setPotInput] = useState('');

  const [adding, setAdding] = useState(false);
  // When set, the form edits this subscription instead of adding a new one.
  const [editingId, setEditingId] = useState<number | null>(null);
  // The icon action waiting for its second tap.
  const [confirming, setConfirming] = useState<'cancel' | 'delete' | null>(null);
  // The subscription whose payment is being undone (marked paid by mistake).
  const [unpaying, setUnpaying] = useState<Subscription | null>(null);
  // Marked paid, but a bank message looks like the same payment: ask before counting it twice.
  const [recorded, setRecorded] = useState<{ sub: Subscription; payment: SubscriptionPayment } | null>(null);
  const [name, setName] = useState('');
  // The icon you picked; until you pick one, the name chooses it ("Netflix" gets Netflix's logo).
  const [pickedIcon, setPickedIcon] = useState<{ key: string | null } | null>(null);
  const [pickingIcon, setPickingIcon] = useState(false);
  const [price, setPrice] = useState('');
  const [cycle, setCycle] = useState<Cycle>('monthly');
  const [renews, setRenews] = useState<string | null>(null);
  const [pickingDate, setPickingDate] = useState(false);
  const [trial, setTrial] = useState(false);
  // The account that pays; null until you pick one.
  const [payer, setPayer] = useState<AccountKey | null>(null);
  // Errors for empty fields show only after a first try, so the form doesn't start out red.
  const [tried, setTried] = useState(false);

  const load = useCallback(async () => {
    const [list, p] = await Promise.all([getSubscriptions(db), getPot(db)]);
    setSubs(list);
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

  const nameCheck = checkName(name, s.nameLabel);
  const priceCheck = checkAmount(price);
  const dateError =
    renews === null
      ? s.pickDate
      : daysUntil(renews, todayIso()) < -31
        ? s.dateTooOld
        : daysUntil(renews, todayIso()) > 366
          ? s.dateTooFar
          : null;
  const errors = {
    name: !nameCheck.ok && (tried || name !== '') ? nameCheck.error : null,
    price: !priceCheck.ok ? (priceCheck.error ?? (tried ? s.priceRequired : null)) : null,
    date: dateError && (tried || renews !== null) ? dateError : null,
  };
  const valid = nameCheck.ok && priceCheck.ok && dateError === null;
  const account = payer ?? usualPayer(accountKeys);
  const icon = pickedIcon ? pickedIcon.key : matchService(name);

  function resetForm() {
    setName('');
    setPickedIcon(null);
    setPrice('');
    setCycle('monthly');
    setRenews(null);
    setTrial(false);
    setPayer(null);
    setTried(false);
    setAdding(false);
    setEditingId(null);
    setConfirming(null);
  }

  function edit(sub: Subscription) {
    setEditingId(sub.id);
    setName(sub.name);
    setPickedIcon({ key: sub.icon });
    setPrice(toInputAmount(sub.price));
    setCycle(sub.cycle);
    setRenews(sub.renewsOn);
    setTrial(sub.trial);
    setPayer(sub.account);
    setTried(false);
    setConfirming(null);
    setAdding(true);
  }

  async function remove() {
    if (editingId === null) return;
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
    const values = { name: nameCheck.value, price: priceCheck.value, cycle, renewsOn: renews, trial, icon, account };
    if (editingId === null) await addSubscription(db, values);
    else await updateSubscription(db, editingId, values);
    resetForm();
    await load();
  }

  async function pay(sub: Subscription) {
    const payment = await findSubscriptionPayment(db, sub);
    if (payment) setRecorded({ sub, payment });
    else await savePaid(sub);
  }

  async function savePaid(sub: Subscription, payment: SubscriptionPayment | null = null) {
    setRecorded(null);
    await markPaid(db, sub, payment);
    if (Platform.OS !== 'web') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    await load();
  }

  async function cancel(sub: Subscription) {
    await cancelSubscription(db, sub.id);
    await load();
  }

  // The payment Undo would take back, and the account it came from.
  const unpaid = unpaying ? pot.payments.get(unpaying.id) : undefined;
  const unpaidAccount = unpaying ? accountNames[unpaid?.account ?? unpaying.account] : '';

  const input = [styles.input, { color: theme.text, backgroundColor: theme.background, borderColor: theme.line }];
  const chip = (selected: boolean) => [
    styles.chip,
    { borderColor: selected ? theme.text : theme.line },
    selected && { backgroundColor: theme.text },
  ];
  const chipText = (selected: boolean) => [styles.chipText, { color: selected ? theme.background : theme.text }];

  return (
    <ScrollView {...keyboard.scrollProps} contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
      <ScreenTitle title={s.title} subtitle={s.subtitle} />
      <View style={styles.body}>
        {/* Pot */}
        {/* The pot only makes sense once there is something to save for. */}
        {subs.length > 0 && (
          <Section title={s.pot} hint={s.potHint}>
            <Card plain>
              <View style={styles.potTop}>
                <Text style={[styles.big, { color: theme.text }]}>{formatEgp(status.covered)}</Text>
                <Text style={[styles.unit, { color: theme.muted }]}>
                  {target === 0 ? s.saved : s.ofTarget(formatEgp(target))}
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
                  ? s.setTarget
                  : status.missing > 0
                    ? s.saveMore(formatEgp(status.missing))
                    : s.covered(formatEgp(status.balance))}
              </Text>
              <View style={styles.inline}>
                <TextInput
                  onFocus={keyboard.onFocus}
                  value={potInput}
                  onChangeText={setPotInput}
                  placeholder={s.amount}
                  placeholderTextColor={theme.muted}
                  keyboardType="decimal-pad"
                  style={[input, styles.potInput, potCheck.ok === false && potCheck.error && styles.invalid]}
                  accessibilityLabel={s.amountLabel}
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
                  <Text
                    style={[styles.smallButtonText, { color: potAmount === null ? theme.muted : theme.background }]}
                  >
                    {s.addToPot}
                  </Text>
                </Pressable>
              </View>
              <FieldError message={potCheck.ok ? null : potCheck.error} />
            </Card>
          </Section>
        )}

        {/* List + add */}
        {subs.length === 0 && !adding ? (
          <EmptyState
            Icon={Repeat}
            color={potColor}
            title={s.emptyTitle}
            body={s.emptyBody}
            action={s.addSub}
            onAction={() => setAdding(true)}
          />
        ) : (
          <Section
            title={s.yours}
            hint={subs.length ? s.countHint(subs.length) : s.nothingYet}
          >
            <Card>
              {subs.map((sub) => {
                const paid = pot.payments.has(sub.id);
                const tone = renewalTone(sub.renewsOn);
                return (
                  <Appear index={0} key={sub.id} exiting={exit} layout={reflow} style={styles.subItem}>
                    <Pressable
                      onPress={() => edit(sub)}
                      accessibilityRole="button"
                      accessibilityLabel={s.editName(sub.name)}
                      style={({ pressed }) => [styles.subRow, { opacity: pressed ? 0.6 : 1 }]}
                    >
                      <ServiceIcon iconKey={sub.icon} name={sub.name} size={40} fallbackColor={potColor} />
                      <View style={{ flex: 1, gap: 3 }}>
                        <View style={styles.inline}>
                          <Text style={[styles.rowTitle, { color: theme.text }]} numberOfLines={1}>
                            {sub.name}
                          </Text>
                          {sub.trial && (
                            <View style={[styles.badge, { borderColor: theme.warning }]}>
                              <Text style={[styles.badgeText, { color: theme.warning }]}>{s.trial}</Text>
                            </View>
                          )}
                        </View>
                        <Text style={[styles.meta, { color: tone ? theme[tone] : theme.muted }]} numberOfLines={1}>
                          {`${renewalText(sub.renewsOn)} · ${accountNames[sub.account]}`}
                        </Text>
                      </View>
                      <View style={styles.price}>
                        <Text style={[styles.priceValue, { color: theme.text }]}>{formatEgp(sub.price)}</Text>
                        <Text style={[styles.priceUnit, { color: theme.muted }]}>
                          {sub.cycle === 'monthly' ? s.perMonth : s.perYear}
                        </Text>
                      </View>
                    </Pressable>
                    {paid ? (
                      <View style={[styles.paidBar, { backgroundColor: theme.raised }]}>
                        <View style={styles.paidLabel}>
                          <Check color={theme.success} size={16} strokeWidth={2.6} />
                          <Text style={[styles.paidText, { color: theme.success }]}>{s.paidThisMonth}</Text>
                        </View>
                        <Pressable
                          onPress={() => setUnpaying(sub)}
                          hitSlop={10}
                          accessibilityRole="button"
                          accessibilityLabel={s.markUnpaidLabel(sub.name)}
                          style={({ pressed }) => [styles.paidLabel, { opacity: pressed ? 0.5 : 1 }]}
                        >
                          <RotateCcw color={theme.muted} size={14} strokeWidth={2.2} />
                          <Text style={[styles.undoText, { color: theme.muted }]}>{s.undo}</Text>
                        </Pressable>
                      </View>
                    ) : (
                      <Pressable
                        onPress={() => pay(sub)}
                        accessibilityRole="button"
                        accessibilityLabel={s.markPaidLabel(sub.name)}
                        style={({ pressed }) => [
                          styles.payButton,
                          { borderColor: theme.line, backgroundColor: theme.raised, opacity: pressed ? 0.7 : 1 },
                        ]}
                      >
                        <Check color={theme.text} size={16} strokeWidth={2.4} />
                        <Text style={[styles.smallButtonText, { color: theme.text }]}>{s.markPaid}</Text>
                      </Pressable>
                    )}
                  </Appear>
                );
              })}

              {adding ? (
                <View style={styles.form}>
                  <View style={styles.formHead}>
                    <Text style={[styles.formTitle, { color: theme.text }]}>
                      {editingId === null ? s.newSub : s.editSub}
                    </Text>
                    <Pressable
                      onPress={resetForm}
                      accessibilityRole="button"
                      accessibilityLabel={s.cancelAdding}
                      hitSlop={10}
                    >
                      <X color={theme.muted} size={18} />
                    </Pressable>
                  </View>
                  <View style={styles.nameRow}>
                    <Pressable
                      onPress={() => {
                        Keyboard.dismiss();
                        setPickingIcon(true);
                      }}
                      accessibilityRole="button"
                      accessibilityLabel={s.changeIcon}
                      style={({ pressed }) => [{ opacity: pressed ? 0.7 : 1 }]}
                    >
                      <ServiceIcon iconKey={icon} name={name || '+'} size={46} fallbackColor={potColor} />
                      <View style={[styles.editBadge, { backgroundColor: theme.text, borderColor: theme.card }]}>
                        <Pencil color={theme.background} size={10} strokeWidth={2.6} />
                      </View>
                    </Pressable>
                    <TextInput
                      onFocus={keyboard.onFocus}
                      value={name}
                      onChangeText={setName}
                      placeholder={s.namePlaceholder}
                      placeholderTextColor={theme.muted}
                      style={[input, { flex: 1 }, errors.name && styles.invalid]}
                      maxLength={60}
                      accessibilityLabel={s.nameField}
                    />
                  </View>
                  <FieldError message={errors.name} />
                  <TextInput
                    onFocus={keyboard.onFocus}
                    value={price}
                    onChangeText={setPrice}
                    placeholder={s.pricePlaceholder}
                    placeholderTextColor={theme.muted}
                    keyboardType="decimal-pad"
                    style={[input, errors.price && styles.invalid]}
                    accessibilityLabel={s.price}
                  />
                  <FieldError message={errors.price} />
                  <View style={styles.chips}>
                    <Pressable
                      onPress={() => setCycle('monthly')}
                      accessibilityRole="radio"
                      style={chip(cycle === 'monthly')}
                    >
                      <Text style={chipText(cycle === 'monthly')}>{s.monthly}</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => setCycle('yearly')}
                      accessibilityRole="radio"
                      style={chip(cycle === 'yearly')}
                    >
                      <Text style={chipText(cycle === 'yearly')}>{s.yearly}</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => setTrial(!trial)}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: trial }}
                      style={chip(trial)}
                    >
                      <Text style={chipText(trial)}>{s.freeTrial}</Text>
                    </Pressable>
                  </View>
                  <Pressable
                    onPress={() => {
                      Keyboard.dismiss();
                      setPickingDate(true);
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={s.nextRenewalDate}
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
                      {renews ? s.renewsOn(formatDate(renews)) : s.nextRenewalDate}
                    </Text>
                    <ChevronRight color={theme.muted} size={18} style={flipX} />
                  </Pressable>
                  <FieldError message={errors.date} />
                  <Text style={[styles.meta, { color: theme.muted }]}>{s.paidFrom}</Text>
                  <View style={styles.chips}>
                    {spendKeys.map((key) => (
                      <Pressable
                        key={key}
                        onPress={() => setPayer(key)}
                        accessibilityRole="radio"
                        accessibilityState={{ selected: key === account }}
                        accessibilityLabel={`${s.paidFrom}: ${accountNames[key]}`}
                        style={chip(key === account)}
                      >
                        <Text style={chipText(key === account)}>{accountNames[key]}</Text>
                      </Pressable>
                    ))}
                  </View>
                  {/* One row: save takes the room; "I cancelled it" and delete are icons that ask for a second tap. */}
                  <View style={styles.actionRow}>
                    <Pressable
                      onPress={add}
                      accessibilityRole="button"
                      style={({ pressed }) => [
                        styles.addButton,
                        styles.saveButton,
                        { backgroundColor: theme.text, opacity: tried && !valid ? 0.4 : pressed ? 0.85 : 1 },
                      ]}
                    >
                      <Text style={[styles.addButtonText, { color: theme.background }]}>
                        {editingId === null ? s.addSubButton : common.saveChanges}
                      </Text>
                    </Pressable>
                    {editingId !== null && (
                      <>
                        <Pressable
                          onPress={() => setConfirming('cancel')}
                          accessibilityRole="button"
                          accessibilityLabel={s.iCancelled}
                          style={({ pressed }) => [
                            styles.iconAction,
                            {
                              borderColor: theme.warning,
                              opacity: pressed ? 0.8 : 1,
                            },
                          ]}
                        >
                          <Ban color={theme.warning} size={20} />
                        </Pressable>
                        <Pressable
                          onPress={() => setConfirming('delete')}
                          accessibilityRole="button"
                          accessibilityLabel={common.delete}
                          style={({ pressed }) => [
                            styles.iconAction,
                            {
                              borderColor: theme.danger,
                              opacity: pressed ? 0.8 : 1,
                            },
                          ]}
                        >
                          <Trash2 color={theme.danger} size={20} />
                        </Pressable>
                      </>
                    )}
                  </View>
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
                  <Text style={[styles.rowTitle, { color: theme.text }]}>{s.addSub}</Text>
                </Pressable>
              )}
            </Card>
          </Section>
        )}
      </View>

      <ConfirmDialog
        visible={recorded !== null}
        tone="success"
        Icon={Repeat}
        title={s.recordedTitle}
        body={
          recorded
            ? s.recordedBody(
                formatEgp(recorded.payment.amount),
                recorded.payment.merchant,
                formatDate(todayIso(new Date(recorded.payment.created_at))),
                accountNames[recorded.sub.account],
              )
            : ''
        }
        confirmLabel={s.samePayment}
        onCancel={() => setRecorded(null)}
        onConfirm={() => recorded && savePaid(recorded.sub, recorded.payment)}
        other={{ label: s.anotherPayment, onPress: () => recorded && savePaid(recorded.sub) }}
      />
      <ConfirmDialog
        visible={unpaying !== null}
        tone="warning"
        Icon={RotateCcw}
        title={s.unpaidTitle(unpaying?.name ?? null)}
        body={
          unpaid?.fromBank
            ? s.unpaidBankBody(unpaidAccount)
            : s.unpaidBody(formatEgp(unpaid?.amount ?? 0), unpaidAccount)
        }
        confirmLabel={s.markUnpaid}
        onCancel={() => setUnpaying(null)}
        onConfirm={async () => {
          const sub = unpaying;
          setUnpaying(null);
          if (sub) await markUnpaid(db, sub.id);
          await load();
        }}
      />
      <ConfirmDialog
        visible={confirming === 'delete'}
        Icon={Trash2}
        title={s.deleteTitle(name.trim() || null)}
        body={s.deleteBody}
        confirmLabel={common.delete}
        onCancel={() => setConfirming(null)}
        onConfirm={async () => {
          setConfirming(null);
          await remove();
        }}
      />
      <ConfirmDialog
        visible={confirming === 'cancel'}
        tone="warning"
        Icon={Ban}
        title={s.cancelledTitle(name.trim() || null)}
        body={s.cancelledBody}
        confirmLabel={s.yesCancelled}
        onCancel={() => setConfirming(null)}
        onConfirm={async () => {
          setConfirming(null);
          const sub = subs.find((x) => x.id === editingId);
          if (sub) await cancel(sub);
          resetForm();
        }}
      />
      <IconPicker
        visible={pickingIcon}
        name={name}
        value={icon}
        onClose={() => setPickingIcon(false)}
        onPick={(key) => {
          setPickedIcon({ key });
          setPickingIcon(false);
        }}
      />
      <CalendarPicker
        visible={pickingDate}
        title={s.nextRenewal}
        value={renews}
        onClose={() => setPickingDate(false)}
        onDone={(iso) => {
          setRenews(iso);
          setPickingDate(false);
        }}
      />
      <KeyboardRoom />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  subItem: { paddingVertical: 12, gap: 10 },
  subRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  editBadge: {
    position: 'absolute',
    end: -4,
    bottom: -4,
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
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
    justifyContent: 'space-between',
    borderRadius: 12,
    paddingVertical: 9,
    paddingHorizontal: 14,
  },
  paidLabel: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  undoText: { fontFamily: fonts.medium, fontSize: 13 },
  paidText: { fontFamily: fonts.medium, fontSize: 14 },
  page: { paddingBottom: SPACE.bottom },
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
  badge: { borderWidth: 1, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 1 },
  badgeText: { fontFamily: fonts.medium, fontSize: 11 },
  addRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60 },
  form: { gap: SPACE.form, paddingVertical: SPACE.inner },
  formHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  formTitle: { fontFamily: fonts.medium, fontSize: 14 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderWidth: 1.5, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 7 },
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
  addButtonText: { fontFamily: fonts.bold, fontSize: 15 },
  actionRow: { flexDirection: 'row', gap: 8, marginTop: 4 },
  saveButton: { flex: 1, marginTop: 0 },
  iconAction: { width: 50, borderWidth: 1.5, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
});
