import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState, type ReactNode } from 'react';
import {
  CalendarDays,
  Check,
  ChevronRight,
  CreditCard,
  Plus,
  Smartphone,
  Trash2,
  X,
} from 'lucide-react-native';
import { Toggle } from './Toggle';
import { DayTimePicker } from './DayTimePicker';
import { formatTime, ordinal } from '../core/reminders';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { KeyboardRoom } from './KeyboardRoom';
import { ServiceIcon } from './ServiceIcon';
import { sourceIconKey } from '../core/banks';
import { Card, FieldRow, PAGE_PADDING, Section, SPACE, SubHeader } from './ui';
import { isSpending, type AccountKey, type Plan } from '../core/budget';
import { formatEgp, parseAmount } from '../core/money';
import { usualPayer } from '../core/subscriptions';
import { checkIdentifier, checkName, checkPercents } from '../core/validation';
import { FieldError } from './FieldError';
import {
  addSource,
  updateSource,
  getBalances,
  getLastSplit,
  getPlan,
  getSchedules,
  getSources,
  getSubscriptions,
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
import { askForNotifications, rescheduleNotifications } from '../db/notifications';
import { rereadSms } from '../db/smsSync';
import { getPayType, setPayType, type PayType } from '../db/flags';
import { common, withCurrency } from '../i18n/common';
import { defineStrings, flipX } from '../i18n/lang';

const s = defineStrings({
  en: {
    paysFrom: 'Pays from',
    cardAny: 'Each shop uses the account you last chose for it. A new shop uses your main account.',
    cardOne: (account: string) => `Every payment comes out of ${account}. You can pick more than one account.`,
    cardMany:
      'Each shop uses the account you last chose for it. A new shop uses your main account if it’s one of these; if not, it waits for review.',
    kept: {
      daily: 'Used for your daily spending',
      savings: 'Used for your goals',
    } as Record<string, string>,
    titles: {
      sources: { title: 'Cards & wallets', subtitle: 'My Pocket finds these in your bank and wallet messages' },
      accounts: { title: 'Accounts', subtitle: 'Add, rename, recolour or delete' },
      reminders: { title: 'Reminders', subtitle: 'Day and time for each one' },
      split: { title: 'Monthly split', subtitle: 'Fixed amounts, shares and extra money' },
    },
    percent: '%',
    nameField: 'Name',
    nameTaken: 'Another account already has this name',
    toAccount: (name: string) => `To ${name}`,
    numberAdded: 'This number is already added',
    amountsError: 'Amounts are numbers like 2000 or 1500.50',
    addTo: (section: string) => `Add an account to ${section}`,
    takeOut: (name: string, section: string) => `Take ${name} out of ${section}`,
    nowFixed: (name: string) => `${name} · now fixed`,
    nowShare: (name: string) => `${name} · now a share`,
    movesHere: 'An account is either fixed or a share, so one from the other list moves here.',
    monthlyAmount: (name: string) => `${name} monthly amount`,
    sharePercent: (name: string) => `${name} share in percent`,
    noSources: 'No cards or wallets yet',
    noSourcesBody: 'Add each card by its last 4 digits and each wallet by its number, so My Pocket can read their messages.',
    addSourceAction: 'Add a card or wallet',
    yourSources: 'Your cards and wallets',
    yourSourcesHint: 'Add each card by its last 4 digits, or a wallet by its number.',
    editName: (name: string) => `Edit ${name}`,
    editSource: 'Edit card or wallet',
    newSource: 'New card or wallet',
    sourceNamePlaceholder: 'Name, e.g. QNB card',
    sourceNameLabel: 'Source name',
    identifier: 'Last 4 digits or wallet number',
    addSourceButton: 'Add card or wallet',
    yourAccounts: 'Your accounts',
    yourAccountsHint: 'Tap one to rename it, change its colour or make it the main one.',
    mainAccount: 'Main account',
    mainHint:
      'Clear bank messages are recorded here on their own, unless the card has its own account. Only unclear ones and money coming in wait for review.',
    newAccount: 'New account',
    editAccount: 'Edit account',
    cancelAdding: 'Cancel adding',
    cancelEditing: 'Cancel editing',
    accountNamePlaceholder: 'Name, e.g. Car',
    accountName: 'Account name',
    colour: (c: string) => `Colour ${c}`,
    startsAtZero: `It starts at 0 ${common.currency}. Set its amount or share in Monthly split.`,
    addAccount: 'Add account',
    addAnAccount: 'Add an account',
    deleteName: (name: string) => `Delete ${name}`,
    income: 'How your income comes in',
    pay: { salary: 'Monthly salary', varies: 'Income varies' } as Record<PayType, string>,
    monthRuns: 'Your month runs from the 1st to the last day',
    yourReminders: 'Your reminders',
    yourRemindersHint: 'Tap one to choose its day and time.',
    day: (day: number) => ordinal(day),
    reminderLabel: (name: string, day: number, time: string) => `${name}: ${ordinal(day)} at ${time}`,
    fixedTitle: 'Fixed every month',
    paidFirst: "Paid first from each month's income.",
    nothingFixed: 'Nothing fixed: all income is shared.',
    sharesTitle: 'Shares of the rest',
    sharesHint: "What's left after the fixed amounts, by percent.",
    noShares: (amount: string) => `No shares: anything above ${withCurrency(amount)} goes by the extra-money split.`,
    addsTo100: (amount: string) => `Adds up to 100% of what's left after ${withCurrency(amount)}`,
    addsTo: (n: number) => `Adds up to ${n}%, needs 100%`,
    extraTitle: 'Extra money',
    extraHint: 'How freelance money and bonuses are split.',
    extraShare: (name: string) => `${name} share of extra money`,
    extraAddsTo100: 'Adds up to 100%',
    saved: 'Saved',
    fixFields: 'Fix the fields above',
    removeTitle: (name: string) => `Remove ${name}?`,
    thisCard: 'this card',
    removeBody: "Its messages won't be read anymore. Movements you already have stay, with their amounts.",
    remove: 'Remove',
    deleteTitle: (name: string) => `Delete ${name}?`,
    thisAccount: 'this account',
    leftBody: (amount: string, to: string) => `The ${withCurrency(amount)} left in it moves to ${to}.`,
    overBody: (amount: string, to: string) => `It’s over by ${withCurrency(amount)} this month, and ${to} covers that.`,
    shareBody: (percent: number, to: string) => `From your next income, ${to} also gets its ${percent}% share.`,
    fixedBody: (to: string, now: string, then: string) =>
      `From your next income, ${to} gets ${withCurrency(then)} instead of ${now}.`,
    setItBody: (to: string) => `Its share goes to the other accounts, so set what ${to} gets in Monthly split.`,
    extraBody: (percent: number, to: string) => `Its ${percent}% of extra money goes to ${to}.`,
    subsBody: (to: string) => `Its subscriptions are paid from ${to}.`,
    leavesBody: 'It leaves your monthly split.',
    freedBody: (amount: string) => `Its ${withCurrency(amount)} a month goes to the accounts with a share.`,
    keepsName: 'Past movements keep its name.',
    moveItTo: (name: string) => `Move it to ${name}`,
  },
  ar: {
    paysFrom: 'الدفع من',
    cardAny: 'كل متجر يستخدم آخر حساب اخترته له، والمتجر الجديد يستخدم حسابك الرئيسي.',
    cardOne: (account: string) => `كل عملية تُخصم من ${account}. يمكنك اختيار أكثر من حساب.`,
    cardMany:
      'كل متجر يستخدم آخر حساب اخترته له. المتجر الجديد يستخدم حسابك الرئيسي إن كان من بينها، وإلا ينتظر مراجعتك.',
    kept: {
      daily: 'يُستخدم لمصروفك اليومي',
      savings: 'يُستخدم لأهدافك',
    },
    titles: {
      sources: { title: 'البطاقات والمحافظ', subtitle: 'محفظتي تتعرّف عليها من رسائل البنك والمحفظة' },
      accounts: { title: 'الحسابات', subtitle: 'إضافة أو إعادة تسمية أو تغيير اللون أو الحذف' },
      reminders: { title: 'التذكيرات', subtitle: 'اليوم والوقت لكل تذكير' },
      split: { title: 'التقسيم الشهري', subtitle: 'مبالغ ثابتة ونِسَب والأموال الإضافية' },
    },
    percent: '٪',
    nameField: 'الاسم',
    nameTaken: 'يوجد حساب آخر بنفس الاسم',
    toAccount: (name: string) => `إلى ${name}`,
    numberAdded: 'هذا الرقم مضاف بالفعل',
    amountsError: 'المبالغ أرقام مثل 2000 أو 1500.50',
    addTo: (section: string) => `إضافة حساب إلى ${section}`,
    takeOut: (name: string, section: string) => `إخراج ${name} من ${section}`,
    nowFixed: (name: string) => `${name} · ثابت الآن`,
    nowShare: (name: string) => `${name} · نسبة الآن`,
    movesHere: 'الحساب إما ثابت أو نسبة، فالحساب الموجود في القائمة الأخرى ينتقل إلى هنا.',
    monthlyAmount: (name: string) => `المبلغ الشهري لـ ${name}`,
    sharePercent: (name: string) => `نسبة ${name} بالمئة`,
    noSources: 'لا توجد بطاقات أو محافظ بعد',
    noSourcesBody: 'أضف كل بطاقة بآخر 4 أرقام وكل محفظة برقمها، لتقرأ محفظتي رسائلها.',
    addSourceAction: 'إضافة بطاقة أو محفظة',
    yourSources: 'بطاقاتك ومحافظك',
    yourSourcesHint: 'أضف البطاقة بآخر 4 أرقام، أو المحفظة برقمها.',
    editName: (name: string) => `تعديل ${name}`,
    editSource: 'تعديل البطاقة أو المحفظة',
    newSource: 'بطاقة أو محفظة جديدة',
    sourceNamePlaceholder: 'الاسم، مثل بطاقة QNB',
    sourceNameLabel: 'اسم البطاقة أو المحفظة',
    identifier: 'آخر 4 أرقام أو رقم المحفظة',
    addSourceButton: 'إضافة البطاقة أو المحفظة',
    yourAccounts: 'حساباتك',
    yourAccountsHint: 'اضغط على حساب لتغيير اسمه أو لونه أو جعله الرئيسي.',
    mainAccount: 'الحساب الرئيسي',
    mainHint:
      'رسائل البنك الواضحة تُسجَّل هنا تلقائيًا، إلا إذا كان للبطاقة حسابها. غير الواضح والأموال الواردة فقط تنتظر مراجعتك.',
    newAccount: 'حساب جديد',
    editAccount: 'تعديل الحساب',
    cancelAdding: 'إلغاء الإضافة',
    cancelEditing: 'إلغاء التعديل',
    accountNamePlaceholder: 'الاسم، مثل السيارة',
    accountName: 'اسم الحساب',
    colour: (c: string) => `اللون ${c}`,
    startsAtZero: `يبدأ من 0 ${common.currency}. حدّد مبلغه أو نسبته في التقسيم الشهري.`,
    addAccount: 'إضافة الحساب',
    addAnAccount: 'إضافة حساب',
    deleteName: (name: string) => `حذف ${name}`,
    income: 'كيف يصلك دخلك',
    pay: { salary: 'راتب شهري', varies: 'دخل غير ثابت' },
    monthRuns: 'شهرك يبدأ يوم 1 وينتهي آخر الشهر',
    yourReminders: 'تذكيراتك',
    yourRemindersHint: 'اضغط على تذكير لاختيار يومه ووقته.',
    day: (day: number) => `يوم ${day}`,
    reminderLabel: (name: string, day: number, time: string) => `${name}: يوم ${day} الساعة ${time}`,
    fixedTitle: 'ثابت كل شهر',
    paidFirst: 'يُدفع أولًا من دخل كل شهر.',
    nothingFixed: 'لا شيء ثابت: الدخل كله يُقسَّم بالنِّسَب.',
    sharesTitle: 'نِسَب الباقي',
    sharesHint: 'ما يتبقى بعد المبالغ الثابتة، بالنسبة المئوية.',
    noShares: (amount: string) => `لا توجد نِسَب: ما يزيد على ${withCurrency(amount)} يُقسَّم حسب تقسيم الأموال الإضافية.`,
    addsTo100: (amount: string) => `المجموع 100٪ مما يتبقى بعد ${withCurrency(amount)}`,
    addsTo: (n: number) => `المجموع ${n}٪، والمطلوب 100٪`,
    extraTitle: 'الأموال الإضافية',
    extraHint: 'كيف تُقسَّم أموال العمل الحر والمكافآت.',
    extraShare: (name: string) => `نسبة ${name} من الأموال الإضافية`,
    extraAddsTo100: 'المجموع 100٪',
    saved: 'تم الحفظ',
    fixFields: 'صحّح الحقول أعلاه',
    removeTitle: (name: string) => `إزالة ${name}؟`,
    thisCard: 'هذه البطاقة',
    removeBody: 'لن تُقرأ رسائلها بعد الآن. الحركات المسجّلة تبقى بمبالغها.',
    remove: 'إزالة',
    deleteTitle: (name: string) => `حذف ${name}؟`,
    thisAccount: 'هذا الحساب',
    leftBody: (amount: string, to: string) => `المتبقي فيه، ${withCurrency(amount)}، ينتقل إلى ${to}.`,
    overBody: (amount: string, to: string) => `تجاوز ميزانيته بـ ${withCurrency(amount)} هذا الشهر، ويغطيها ${to}.`,
    shareBody: (percent: number, to: string) => `من الدخل القادم تُضاف نسبته ${percent}٪ إلى ${to}.`,
    fixedBody: (to: string, now: string, then: string) =>
      `من الدخل القادم يحصل ${to} على ${withCurrency(then)} بدلًا من ${now}.`,
    setItBody: (to: string) => `تذهب نسبته إلى الحسابات الأخرى، فحدّد مبلغ ${to} من التقسيم الشهري.`,
    extraBody: (percent: number, to: string) => `نسبته ${percent}٪ من الأموال الإضافية تذهب إلى ${to}.`,
    subsBody: (to: string) => `اشتراكاته تُدفع من ${to}.`,
    leavesBody: 'سيُحذف من تقسيمك الشهري.',
    freedBody: (amount: string) => `مبلغه الشهري، ${withCurrency(amount)}، يذهب إلى الحسابات ذات النِّسَب.`,
    keepsName: 'الحركات السابقة تحتفظ باسمه.',
    moveItTo: (name: string) => `انقله إلى ${name}`,
  },
});

// Kept left to right (U+2066 to U+2069), or Arabic would put the dots after the digits.
const cardNumber = (src: Source) =>
  src.identifier.length === 4 ? `\u2066•••• ${src.identifier}\u2069` : src.identifier;

/**
 * A card or an account in its list: icon, name and delete button (or arrow) on one line, its tags on
 * the next. Text is lined up by the layout, so a Latin name sits on the right side in Arabic too.
 */
function ItemRow({
  icon,
  name,
  badge,
  details,
  tags,
  onPress,
  onDelete,
}: {
  icon: ReactNode;
  name: string;
  badge?: string;
  details?: string;
  tags: ReactNode[];
  onPress: () => void;
  onDelete?: () => void;
}) {
  const theme = useTheme();
  return (
    <View style={styles.item}>
      <View style={styles.itemHead}>
        <Pressable
          onPress={onPress}
          accessibilityRole="button"
          accessibilityLabel={s.editName(name)}
          style={({ pressed }) => [styles.itemMain, { opacity: pressed ? 0.6 : 1 }]}
        >
          {icon}
          <View style={styles.itemText}>
            <View style={styles.nameLine}>
              <Text numberOfLines={1} style={[styles.rowTitle, { color: theme.text, flexShrink: 1 }]}>
                {name}
              </Text>
              {badge && (
                <Text style={[styles.badge, { color: theme.success, backgroundColor: `${theme.success}1F` }]}>{badge}</Text>
              )}
            </View>
            {details && <Text style={[styles.hint, { color: theme.muted }]}>{details}</Text>}
          </View>
          {!onDelete && (
            <View style={styles.iconButton}>
              <ChevronRight color={theme.muted} size={18} style={flipX} />
            </View>
          )}
        </Pressable>
        {onDelete && (
          <Pressable
            onPress={onDelete}
            accessibilityRole="button"
            accessibilityLabel={s.deleteName(name)}
            hitSlop={10}
            style={({ pressed }) => [
              styles.iconButton,
              { backgroundColor: `${theme.danger}1F`, opacity: pressed ? 0.6 : 1 },
            ]}
          >
            <Trash2 color={theme.danger} size={16} />
          </Pressable>
        )}
      </View>
      {tags.length > 0 && <View style={styles.tags}>{tags}</View>}
    </View>
  );
}

/** A small label under a row's name: an account's cards, or a card's accounts. */
function Tag({ lead, label }: { lead: ReactNode; label: string }) {
  const theme = useTheme();
  return (
    <View style={[styles.tag, { backgroundColor: theme.raised }]}>
      {lead}
      <Text numberOfLines={1} style={[styles.tagText, { color: theme.text }]}>
        {label}
      </Text>
    </View>
  );
}
/** The lists of Monthly split. An account is in Fixed, in Shares or in neither; Extra money is apart. */
type SplitList = 'fixed' | 'share' | 'extra';

/** The split's fields as one text, the same whatever order accounts were added in. */
const splitText = (
  modes: Record<AccountKey, 'fixed' | 'share' | null>,
  values: Record<AccountKey, string>,
  percents: Record<AccountKey, string>,
) => JSON.stringify(Object.keys(values).map((k) => [k, modes[k], modes[k] && values[k], percents[k]]));
// These accounts do a job in the app, so they can't be deleted.
const keptAccounts = s.kept;
// Reminders that belong to an account; they go when the account is deleted.
const reminderAccount: Partial<Record<ScheduleKey, AccountKey>> = { family: 'family', buffer: 'buffer' };
/** The account form's key while adding a new account. */
const NEW = 'new';

const poundsText = (piasters: number) => String(piasters / 100);
/** Empty or "0" means zero here. */
const toPiasters = (text: string) => (text.trim() === '' || Number(text) === 0 ? 0 : parseAmount(text));

export type SettingsSectionKey = 'sources' | 'accounts' | 'reminders' | 'split';

export const sectionTitles: Record<SettingsSectionKey, { title: string; subtitle: string }> = s.titles;

/** One part of Settings, shown on its own page. All parts share the same loading and checks. */
export function SettingsSection({ section }: { section: SettingsSectionKey }) {
  const theme = useTheme();
  const { formRef, ...keyboard } = useKeyboardScroll();
  const {
    names: accountNames,
    colors: accountColors,
    keys: activeKeys,
    main,
    setMain,
    save: saveAccount,
    add: addAccount,
    remove: removeAccount,
  } = useAccounts();
  // Which account is being renamed / recoloured (NEW: being added), and its draft values.
  const [editingAccount, setEditingAccount] = useState<AccountKey | null>(null);
  const [accountName, setAccountName] = useState('');
  const [accountColor, setAccountColor] = useState('');
  const db = useSQLiteContext();

  const [sources, setSources] = useState<Source[]>([]);
  // Per account: fixed (amount in EGP), share (percent of what's left) or neither, and its text.
  const [modes, setModes] = useState<Record<AccountKey, 'fixed' | 'share' | null> | null>(null);
  const [values, setValues] = useState<Record<AccountKey, string> | null>(null);
  // The accounts that get extra money, and their percent as text.
  const [percents, setPercents] = useState<Record<AccountKey, string> | null>(null);
  // The list you're picking an account for, and the field just added (it gets the keyboard).
  const [addingTo, setAddingTo] = useState<SplitList | null>(null);
  const [justAdded, setJustAdded] = useState<string | null>(null);
  const [schedules, setSchedules] = useState<Record<ScheduleKey, Schedule> | null>(null);
  const [picking, setPicking] = useState<ScheduleKey | null>(null);
  const [saved, setSaved] = useState(false);
  // The split as last loaded or saved, to tell whether anything was edited.
  const [loadedSplit, setLoadedSplit] = useState('');
  const [adding, setAdding] = useState(false);

  const [newName, setNewName] = useState('');
  const [newIdentifier, setNewIdentifier] = useState('');
  // The accounts this card or wallet pays from; none: the main account.
  const [newAccounts, setNewAccounts] = useState<AccountKey[]>([]);
  // Errors for empty fields show only after a first try at adding.
  const [triedSource, setTriedSource] = useState(false);
  // The card or wallet being edited (null: adding a new one), and the one waiting to be deleted.
  const [editingSource, setEditingSource] = useState<Source | null>(null);
  const [deletingSource, setDeletingSource] = useState<Source | null>(null);
  // The account waiting to be deleted, where its money goes, and what's left in each account.
  const [deletingAccount, setDeletingAccount] = useState<AccountKey | null>(null);
  const [moveTo, setMoveTo] = useState<AccountKey>('savings');
  const [left, setLeft] = useState<Record<AccountKey, number>>({});
  // The split as saved, what the latest salary gave each account, and the accounts that pay subscriptions.
  const [split, setSplit] = useState<{ plan: Plan; last: Record<AccountKey, number>; payers: AccountKey[] } | null>(null);
  const [pay, setPay] = useState<PayType>('salary');

  const load = useCallback(async () => {
    const [loadedSources, plan, sched, balances, payType, last, subs] = await Promise.all([
      getSources(db),
      getPlan(db),
      getSchedules(db),
      getBalances(db),
      getPayType(),
      getLastSplit(db),
      getSubscriptions(db),
    ]);
    setSplit({ plan, last, payers: subs.map((x) => x.account) });
    setSources(loadedSources);
    setPay(payType);
    setLeft(Object.fromEntries(balances.map((b) => [b.key, b.left])));
    const keys = Object.keys(plan.amounts) as AccountKey[];
    // One at 0 gets nothing, so it isn't listed until you add it.
    const loadedModes = Object.fromEntries(
      keys.map((k) => [k, plan.shares[k] ? ('share' as const) : plan.amounts[k] > 0 ? ('fixed' as const) : null]),
    );
    const loadedValues = Object.fromEntries(
      keys.map((k) => [k, k in plan.shares ? String(plan.shares[k]) : poundsText(plan.amounts[k])]),
    );
    const loadedPercents = Object.fromEntries(Object.entries(plan.extraPercents).map(([k, p]) => [k, String(p)]));
    setModes(loadedModes);
    setValues(loadedValues);
    setPercents(loadedPercents);
    setLoadedSplit(splitText(loadedModes, loadedValues, loadedPercents));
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
  const extraKeys = accountKeys.filter((k) => k in percents);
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
  const parsedPercents = Object.fromEntries(extraKeys.map((k) => [k, Number(percents[k] || 0)]));
  const percentsTotal = Object.values(parsedPercents).reduce((a, b) => a + b, 0);
  const percentError = checkPercents(parsedPercents);
  const valid = amountsValid && !shareError && !percentError;
  const changed = splitText(modes, values, percents) !== loadedSplit;
  const canSave = valid && changed;

  const accountNameCheck = checkName(accountName, s.nameField, { max: 20 });
  const accountNameTaken =
    accountNameCheck.ok &&
    activeKeys.some(
      (k) => k !== editingAccount && accountNames[k].toLowerCase() === accountNameCheck.value?.toLowerCase(),
    );
  const accountError = !accountNameCheck.ok
    ? accountNameCheck.error
    : accountNameTaken
      ? s.nameTaken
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

  // Takes effect right away, like the reminders.
  async function changeMain(key: AccountKey, on: boolean) {
    await setMain(on ? key : null);
    if (on) await askForNotifications(db, accountNames).catch(() => {});
  }

  function askDeleteAccount(key: AccountKey) {
    // Personal is spending money: into Daily, unless you pick another.
    setMoveTo(key === 'personal' ? 'daily' : 'savings');
    setDeletingAccount(key);
  }

  async function deleteAccount() {
    const key = deletingAccount;
    setDeletingAccount(null);
    if (!key) return;
    const amount = left[key] ?? 0;
    if (editingAccount === key) setEditingAccount(null);
    await removeAccount(key, { to: moveTo, amount, note: s.toAccount(accountNames[amount < 0 ? key : moveTo]) });
    await load();
  }

  /** What deleting an account into the picked one changes, line by line. */
  function deleteBody(key: AccountKey) {
    if (!split) return '';
    const { plan, last, payers } = split;
    const to = accountNames[moveTo];
    const money = left[key] ?? 0;
    const share = plan.shares[key] ?? 0;
    // What it gets a month: its fixed amount, or what its share gave last time.
    const gives = key in plan.shares ? (share > 0 ? (last[key] ?? 0) : 0) : plan.amounts[key];
    const extra = plan.extraPercents[key] ?? 0;
    const paysNext = isSpending(moveTo) ? moveTo : usualPayer(activeKeys.filter((k) => k !== key));
    return [
      money > 0 && s.leftBody(formatEgp(money), to),
      money < 0 && s.overBody(formatEgp(-money), to),
      gives === 0 && share === 0
        ? s.leavesBody
        : moveTo in plan.shares
          ? share > 0
            ? s.shareBody(share, to)
            : s.freedBody(formatEgp(gives))
          : gives > 0
            ? s.fixedBody(to, formatEgp(plan.amounts[moveTo]), formatEgp(plan.amounts[moveTo] + gives))
            : s.setItBody(to),
      extra > 0 && s.extraBody(extra, to),
      payers.includes(key) && s.subsBody(accountNames[paysNext]),
      s.keepsName,
    ]
      .filter(Boolean)
      .join(' ');
  }

  // A choice to make only when something has to go somewhere.
  const asksWhere =
    deletingAccount !== null &&
    ((left[deletingAccount] ?? 0) !== 0 ||
      (split?.plan.shares[deletingAccount] ?? 0) > 0 ||
      (split?.plan.amounts[deletingAccount] ?? 0) > 0 ||
      (split?.plan.extraPercents[deletingAccount] ?? 0) > 0 ||
      !!split?.payers.includes(deletingAccount));

  const nameCheck = checkName(newName, s.nameField, { max: 30 });
  const idCheck = checkIdentifier(newIdentifier);
  const duplicate = idCheck.ok && sources.some((x) => x.identifier === idCheck.value && x.id !== editingSource?.id);
  const sourceChanged =
    !editingSource ||
    newName.trim() !== editingSource.name ||
    newIdentifier !== editingSource.identifier ||
    newAccounts.join() !== activeKeys.filter((k) => editingSource.accounts.includes(k)).join();
  const sourceErrors = {
    name: !nameCheck.ok && (triedSource || newName !== '') ? nameCheck.error : null,
    identifier: duplicate
      ? s.numberAdded
      : !idCheck.ok && (triedSource || newIdentifier.replace(/\D/g, '').length >= 4)
        ? idCheck.error
        : null,
  };
  const amountsError = amountsValid ? null : s.amountsError;

  const fixedKeys = accountKeys.filter((k) => modes[k] === 'fixed');

  const lists: Record<SplitList, { title: string; keys: AccountKey[] }> = {
    fixed: { title: s.fixedTitle, keys: fixedKeys },
    share: { title: s.sharesTitle, keys: shareKeys },
    extra: { title: s.extraTitle, keys: extraKeys },
  };

  function putIn(list: SplitList, key: AccountKey) {
    if (list === 'extra') setPercents({ ...percents, [key]: '' });
    else {
      setModes({ ...modes, [key]: list });
      setValues({ ...values, [key]: '' });
    }
    setAddingTo(null);
    setJustAdded(`${list}:${key}`);
  }

  function takeOut(list: SplitList, key: AccountKey) {
    if (list === 'extra') setPercents(Object.fromEntries(Object.entries(percents!).filter(([k]) => k !== key)));
    else setModes({ ...modes, [key]: null });
    setJustAdded(null);
  }

  // One account in a list: its amount or percent, and a button that takes it out of the list.
  const splitRow = (list: SplitList, key: AccountKey) => {
    const fixed = list === 'fixed';
    const value = list === 'extra' ? percents[key] : values[key];
    return (
      <FieldRow
        key={key}
        lead={<View style={[styles.dot, { backgroundColor: accountColors[key] }]} />}
        label={accountNames[key]}
        unit={fixed ? common.currency : s.percent}
        invalid={fixed ? parsedAmounts[key] === null : !!(list === 'share' ? shareError : percentError)}
        field={
          <TextInput
            onFocus={keyboard.onFocus}
            autoFocus={justAdded === `${list}:${key}`}
            value={value}
            onChangeText={(t) =>
              list === 'extra' ? setPercents({ ...percents, [key]: t }) : setValues({ ...values, [key]: t })
            }
            placeholder="0"
            placeholderTextColor={theme.muted}
            keyboardType={fixed ? 'decimal-pad' : 'number-pad'}
            style={numberField(value)}
            maxLength={fixed ? 9 : 3}
            accessibilityLabel={
              fixed
                ? s.monthlyAmount(accountNames[key])
                : list === 'share'
                  ? s.sharePercent(accountNames[key])
                  : s.extraShare(accountNames[key])
            }
          />
        }
        end={
          <Pressable
            onPress={() => takeOut(list, key)}
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel={s.takeOut(accountNames[key], lists[list].title)}
            style={({ pressed }) => ({ opacity: pressed ? 0.5 : 1 })}
          >
            <X color={theme.muted} size={18} />
          </Pressable>
        }
      />
    );
  };

  // The last row of a list: tap it to pick one of the accounts that aren't in the list.
  const addToList = (list: SplitList) => {
    const others = accountKeys.filter((k) => !lists[list].keys.includes(k));
    if (others.length === 0) return null;
    const open = addingTo === list;
    const moves = (k: AccountKey) => list !== 'extra' && modes[k] !== null;
    return (
      <View key="add">
        <Pressable
          onPress={() => setAddingTo(open ? null : list)}
          accessibilityRole="button"
          accessibilityLabel={s.addTo(lists[list].title)}
          accessibilityState={{ expanded: open }}
          style={({ pressed }) => [styles.addRow, { opacity: pressed ? 0.6 : 1 }]}
        >
          <View style={[styles.sourceIcon, { backgroundColor: theme.raised }]}>
            {open ? (
              <X color={theme.text} size={18} strokeWidth={2.2} />
            ) : (
              <Plus color={theme.text} size={18} strokeWidth={2.2} />
            )}
          </View>
          <Text style={[styles.rowTitle, { color: theme.text }]}>{s.addAnAccount}</Text>
        </Pressable>
        {open && (
          <View style={styles.addChoices}>
            <View style={styles.chips}>
              {others.map((k) => (
                <Pressable
                  key={k}
                  onPress={() => putIn(list, k)}
                  accessibilityRole="button"
                  style={({ pressed }) => [
                    styles.chip,
                    styles.moveChip,
                    { borderColor: theme.line, opacity: pressed ? 0.6 : 1 },
                  ]}
                >
                  <View style={[styles.dot, { backgroundColor: accountColors[k] }]} />
                  <Text style={[styles.chipText, { color: theme.text }]}>
                    {!moves(k)
                      ? accountNames[k]
                      : modes[k] === 'fixed'
                        ? s.nowFixed(accountNames[k])
                        : s.nowShare(accountNames[k])}
                  </Text>
                </Pressable>
              ))}
            </View>
            {others.some(moves) && <Text style={[styles.hint, { color: theme.muted }]}>{s.movesHere}</Text>}
          </View>
        )}
      </View>
    );
  };

  // Whether a list of percents adds up to 100.
  const totalRow = (error: string | null, total: number, done: string) => (
    <View key="status" style={styles.status}>
      <Text style={[styles.statusText, { color: error === null ? theme.success : theme.warning }]}>
        {error === null ? done : Number.isInteger(total) && total !== 100 ? s.addsTo(total) : error}
      </Text>
    </View>
  );

  async function add() {
    setTriedSource(true);
    if (!nameCheck.ok || !nameCheck.value || !idCheck.ok || duplicate) return;
    const values = { name: nameCheck.value, identifier: idCheck.value, accounts: newAccounts };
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
    setNewAccounts([]);
    setTriedSource(false);
    setAdding(false);
    setEditingSource(null);
  }

  function editSource(source: Source) {
    setEditingSource(source);
    setNewName(source.name);
    setNewIdentifier(source.identifier);
    setNewAccounts(activeKeys.filter((k) => source.accounts.includes(k)));
    setTriedSource(false);
    setAdding(true);
  }

  async function remove(id: number) {
    await removeSource(db, id);
    if (editingSource?.id === id) closeSourceForm();
    setSources(await getSources(db));
  }

  async function changePay(next: PayType) {
    setPay(next);
    await setPayType(next);
    // The salary-day reminder goes away (or comes back) right now.
    rescheduleNotifications(db, accountNames);
  }

  async function save() {
    if (!canSave || !schedules) return;
    const amounts = Object.fromEntries(accountKeys.map((k) => [k, parsedAmounts[k] ?? 0])) as Plan['amounts'];
    await savePlan(db, { amounts, shares, extraPercents: parsedPercents });
    setAddingTo(null);
    // Loaded again, so an account left at 0 leaves the list.
    await load();
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }

  const input = [styles.input, { color: theme.text, backgroundColor: theme.background, borderColor: theme.line }];
  // Number fields sit inside FieldRow's bordered box, so they carry no border of their own. They
  // fill the box and end at the unit, so long numbers are never cut and digits line up in a column.
  const numberField = (_value: string) => [styles.numberInput, { color: theme.text }];

  // Adding or editing a card: shown in place of the edited row, or under the list.
  const sourceForm = (
    <View ref={formRef} style={styles.form}>
      <View style={styles.formHead}>
        <Text style={[styles.formTitle, { color: theme.text }]}>
          {editingSource ? s.editSource : s.newSource}
        </Text>
        <Pressable
          onPress={closeSourceForm}
          accessibilityRole="button"
          accessibilityLabel={common.cancel}
          hitSlop={10}
        >
          <X color={theme.muted} size={18} />
        </Pressable>
      </View>
      <TextInput
        onFocus={keyboard.onFocus}
        value={newName}
        onChangeText={setNewName}
        placeholder={s.sourceNamePlaceholder}
        placeholderTextColor={theme.muted}
        style={[input, sourceErrors.name && styles.invalid]}
        maxLength={40}
        accessibilityLabel={s.sourceNameLabel}
      />
      <FieldError message={sourceErrors.name} />
      <TextInput
        onFocus={keyboard.onFocus}
        value={newIdentifier}
        onChangeText={setNewIdentifier}
        placeholder={s.identifier}
        placeholderTextColor={theme.muted}
        keyboardType="phone-pad"
        style={[input, sourceErrors.identifier && styles.invalid]}
        maxLength={16}
        accessibilityLabel={s.identifier}
      />
      <FieldError message={sourceErrors.identifier} />
      <View style={{ gap: 8, paddingVertical: 4 }}>
        <Text style={[styles.formTitle, { color: theme.text }]}>{s.paysFrom}</Text>
        <View style={styles.chips}>
          <Pressable
            onPress={() => setNewAccounts([])}
            accessibilityRole="checkbox"
            aria-checked={newAccounts.length === 0}
            style={[
              styles.chip,
              { borderColor: theme.line },
              newAccounts.length === 0 && { borderColor: theme.text, backgroundColor: theme.text },
            ]}
          >
            <Text
              style={[styles.chipText, { color: newAccounts.length === 0 ? theme.background : theme.text }]}
            >
              {s.mainAccount}
            </Text>
          </Pressable>
          {activeKeys.map((key) => {
            const selected = newAccounts.includes(key);
            return (
              <Pressable
                key={key}
                onPress={() =>
                  // Kept in the accounts' own order, so picking the same ones again is no change.
                  setNewAccounts(activeKeys.filter((k) => (k === key ? !selected : newAccounts.includes(k))))
                }
                accessibilityRole="checkbox"
                aria-checked={selected}
                style={[
                  styles.chip,
                  { borderColor: selected ? accountColors[key] : theme.line },
                  selected && { backgroundColor: accountColors[key] },
                ]}
              >
                <Text style={[styles.chipText, { color: selected && theme.dark ? theme.background : theme.text }]}>
                  {accountNames[key]}
                </Text>
              </Pressable>
            );
          })}
        </View>
        <Text style={[styles.hint, { color: theme.muted }]}>
          {newAccounts.length === 0
            ? s.cardAny
            : newAccounts.length === 1
              ? s.cardOne(accountNames[newAccounts[0]])
              : s.cardMany}
        </Text>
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
          {!editingSource ? s.addSourceButton : sourceChanged ? common.saveChanges : common.noChanges}
        </Text>
      </Pressable>
    </View>
  );

  return (
    <ScrollView {...keyboard.scrollProps} contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
      <SubHeader title={sectionTitles[section].title} subtitle={sectionTitles[section].subtitle} />
      <View style={styles.body}>
        {/* Sources */}
        {section === 'sources' && sources.length === 0 && !adding && (
          <EmptyState
            Icon={CreditCard}
            color={theme.info}
            title={s.noSources}
            body={s.noSourcesBody}
            action={s.addSourceAction}
            onAction={() => setAdding(true)}
          />
        )}
        {section === 'sources' && (sources.length > 0 || adding) && (
          <Section title={s.yourSources} hint={s.yourSourcesHint}>
            <Card>
              {sources.map((src) =>
                src.id === editingSource?.id ? (
                  <View key={src.id}>{sourceForm}</View>
                ) : (
                  <Appear index={0} key={src.id} exiting={exit} layout={reflow}>
                    <ItemRow
                      icon={
                        sourceIconKey(src.name, src.identifier) ? (
                          <ServiceIcon iconKey={sourceIconKey(src.name, src.identifier)} name={src.name} size={36} />
                        ) : (
                          <View style={[styles.sourceIcon, { backgroundColor: theme.raised }]}>
                            {src.identifier.length === 4 ? (
                              <CreditCard color={theme.muted} size={18} />
                            ) : (
                              <Smartphone color={theme.muted} size={18} />
                            )}
                          </View>
                        )
                      }
                      name={src.name}
                      details={cardNumber(src)}
                      tags={
                        src.accounts.length === 0
                          ? [<Tag key="main" lead={<View style={[styles.dot, { backgroundColor: theme.muted }]} />} label={s.mainAccount} />]
                          : src.accounts.map((key) => (
                              <Tag
                                key={key}
                                lead={<View style={[styles.dot, { backgroundColor: accountColors[key] }]} />}
                                label={accountNames[key]}
                              />
                            ))
                      }
                      onPress={() => editSource(src)}
                      onDelete={() => setDeletingSource(src)}
                    />
                  </Appear>
                ),
              )}
              {adding && !editingSource ? (
                sourceForm
              ) : (
                <Pressable
                  onPress={() => {
                    closeSourceForm();
                    setAdding(true);
                  }}
                  accessibilityRole="button"
                  style={({ pressed }) => [styles.addRow, { opacity: pressed ? 0.6 : 1 }]}
                >
                  <View style={[styles.sourceIcon, { backgroundColor: theme.raised }]}>
                    <Plus color={theme.text} size={18} strokeWidth={2.2} />
                  </View>
                  <Text style={[styles.rowTitle, { color: theme.text }]}>{s.addSourceAction}</Text>
                </Pressable>
              )}
            </Card>
          </Section>
        )}

        {/* Accounts: add, rename, recolour, delete */}
        {section === 'accounts' && (
          <Section title={s.yourAccounts} hint={s.yourAccountsHint}>
            <Card>
              {[...activeKeys, ...(addingAccount ? [NEW] : [])].map((key) =>
                editingAccount === key ? (
                  <View key={key} style={styles.form}>
                    <View style={styles.formHead}>
                      <Text style={[styles.formTitle, { color: theme.text }]}>
                        {addingAccount ? s.newAccount : s.editAccount}
                      </Text>
                      <Pressable
                        onPress={() => setEditingAccount(null)}
                        accessibilityRole="button"
                        accessibilityLabel={addingAccount ? s.cancelAdding : s.cancelEditing}
                        hitSlop={10}
                      >
                        <X color={theme.muted} size={18} />
                      </Pressable>
                    </View>
                    <TextInput
                      onFocus={keyboard.onFocus}
                      value={accountName}
                      onChangeText={setAccountName}
                      placeholder={addingAccount ? s.accountNamePlaceholder : s.accountName}
                      placeholderTextColor={theme.muted}
                      style={[input, shownAccountError && styles.invalid]}
                      maxLength={30}
                      autoFocus={addingAccount}
                      accessibilityLabel={s.accountName}
                    />
                    <FieldError message={shownAccountError} />
                    <View style={styles.swatches}>
                      {palette.map((c) => (
                        <Pressable
                          key={c}
                          onPress={() => setAccountColor(c)}
                          accessibilityRole="radio"
                          accessibilityState={{ selected: c === accountColor }}
                          accessibilityLabel={s.colour(c)}
                          style={[
                            styles.swatch,
                            { backgroundColor: c, borderColor: c === accountColor ? theme.text : 'transparent' },
                          ]}
                        >
                          {c === accountColor && (
                            <Check color={theme.dark ? theme.background : theme.text} size={16} strokeWidth={3} />
                          )}
                        </Pressable>
                      ))}
                    </View>
                    {addingAccount ? (
                      <Text style={[styles.hint, { color: theme.muted }]}>
                        {s.startsAtZero}
                      </Text>
                    ) : (
                      <View style={styles.accountRow}>
                        <View style={{ flex: 1, gap: 2 }}>
                          <Text style={[styles.rowTitle, { color: theme.text }]}>{s.mainAccount}</Text>
                          <Text style={[styles.hint, { color: theme.muted }]}>{s.mainHint}</Text>
                        </View>
                        <Toggle
                          value={main === key}
                          onValueChange={(on) => changeMain(key, on)}
                          accessibilityLabel={s.mainAccount}
                        />
                      </View>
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
                        {addingAccount ? s.addAccount : accountChanged ? common.save : common.noChanges}
                      </Text>
                    </Pressable>
                  </View>
                ) : (
                  <ItemRow
                    key={key}
                    icon={<View style={[styles.sourceIcon, { backgroundColor: accountColors[key] }]} />}
                    name={accountNames[key]}
                    badge={main === key ? s.mainAccount : undefined}
                    details={keptAccounts[key]}
                    tags={sources
                      .filter((src) => src.accounts.includes(key))
                      .map((src) => {
                        const brand = sourceIconKey(src.name, src.identifier);
                        const Icon = src.identifier.length === 4 ? CreditCard : Smartphone;
                        return (
                          <Tag
                            key={src.id}
                            lead={
                              brand ? (
                                <ServiceIcon iconKey={brand} name={src.name} size={18} />
                              ) : (
                                <Icon color={theme.muted} size={14} />
                              )
                            }
                            label={brand ? cardNumber(src) : `${src.name} ${cardNumber(src)}`}
                          />
                        );
                      })}
                    onPress={() => startEditingAccount(key)}
                    onDelete={keptAccounts[key] ? undefined : () => askDeleteAccount(key)}
                  />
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
                  <Text style={[styles.rowTitle, { color: theme.text }]}>{s.addAnAccount}</Text>
                </Pressable>
              )}
            </Card>
          </Section>
        )}

        {/* Dates */}
        {section === 'reminders' && (
          <Section title={s.income}>
            {/* The switch stands on its own: a card around it only added an empty frame. */}
            <View style={{ gap: 8 }}>
              <Choices
                options={(['salary', 'varies'] as const).map((key) => ({ key, label: s.pay[key] }))}
                value={pay}
                onChange={changePay}
              />
              {pay === 'varies' && <Text style={[styles.hint, { color: theme.muted }]}>{s.monthRuns}</Text>}
            </View>
          </Section>
        )}
        {section === 'reminders' && <NotificationsCard />}
        {section === 'reminders' && (
          <Section title={s.yourReminders} hint={s.yourRemindersHint}>
            <Card>
              {(Object.keys(schedules) as ScheduleKey[])
                .filter((key) => {
                  if (key === 'salary' && pay === 'varies') return false;
                  const account = reminderAccount[key];
                  return !account || activeKeys.includes(account);
                })
                .map((key) => (
                <Pressable
                  key={key}
                  onPress={() => setPicking(key)}
                  accessibilityRole="button"
                  accessibilityLabel={s.reminderLabel(scheduleNames[key], schedules[key].day, formatTime(schedules[key].minute))}
                  style={({ pressed }) => [styles.reminderRow, { opacity: pressed ? 0.7 : 1 }]}
                >
                  <View style={[styles.sourceIcon, { backgroundColor: theme.raised }]}>
                    <CalendarDays color={theme.muted} size={18} />
                  </View>
                  <Text style={[styles.rowTitle, styles.reminderName, { color: theme.text }]}>
                    {scheduleNames[key]}
                  </Text>
                  <View style={[styles.pill, { backgroundColor: theme.raised, borderColor: theme.line }]}>
                    <Text style={[styles.pillText, { color: theme.text }]}>{s.day(schedules[key].day)}</Text>
                    <Text style={[styles.pillText, { color: theme.muted }]}>{formatTime(schedules[key].minute)}</Text>
                  </View>
                  <ChevronRight color={theme.muted} size={18} style={flipX} />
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
            <Section title={s.fixedTitle} hint={s.paidFirst}>
              <Card>
                {fixedKeys.length === 0 && (
                  <Text style={[styles.emptyLine, { color: theme.muted }]}>{s.nothingFixed}</Text>
                )}
                {fixedKeys.map((key) => splitRow('fixed', key))}
                {addToList('fixed')}
              </Card>
              <FieldError message={amountsError} />
            </Section>

            <Section title={s.sharesTitle} hint={s.sharesHint}>
              <Card>
                {shareKeys.length === 0 && (
                  <Text style={[styles.emptyLine, { color: theme.muted }]}>{s.noShares(formatEgp(fixedSum))}</Text>
                )}
                {shareKeys.map((key) => splitRow('share', key))}
                {addToList('share')}
                {shareKeys.length > 0 && totalRow(shareError, sharesTotal, s.addsTo100(formatEgp(fixedSum)))}
              </Card>
            </Section>

            <Section title={s.extraTitle} hint={s.extraHint}>
              <Card>
                {extraKeys.map((key) => splitRow('extra', key))}
                {addToList('extra')}
                {totalRow(percentError, percentsTotal, s.extraAddsTo100)}
              </Card>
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
                {saved ? s.saved : !changed ? common.noChanges : valid ? common.saveChanges : s.fixFields}
              </Text>
            </Pressable>
          </>
        )}
      </View>
      <ConfirmDialog
        visible={deletingSource !== null}
        Icon={Trash2}
        title={s.removeTitle(deletingSource?.name ?? s.thisCard)}
        body={s.removeBody}
        confirmLabel={s.remove}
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
        title={s.deleteTitle(deletingAccount ? accountNames[deletingAccount] : s.thisAccount)}
        body={deletingAccount ? deleteBody(deletingAccount) : ''}
        confirmLabel={common.delete}
        onCancel={() => setDeletingAccount(null)}
        onConfirm={deleteAccount}
      >
        {asksWhere && (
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
                    accessibilityLabel={s.moveItTo(accountNames[k])}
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
                    <Text style={[styles.chipText, { color: selected && theme.dark ? theme.background : theme.text }]}>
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

/** A small segmented choice, like the ones in Settings. */
function Choices<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { key: T; label: string }[];
  value: T;
  onChange: (key: T) => void;
}) {
  const theme = useTheme();
  return (
    <View style={[styles.choices, { backgroundColor: theme.raised, borderColor: theme.line }]}>
      {options.map((o) => {
        const selected = o.key === value;
        return (
          <Pressable
            key={o.key}
            onPress={() => !selected && onChange(o.key)}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
            style={[styles.choice, selected && { backgroundColor: theme.text }]}
          >
            <Text style={[styles.choiceText, { color: selected ? theme.background : theme.muted }]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  accountRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, paddingVertical: 12 },
  item: { minHeight: 60, paddingVertical: 12, gap: 10, justifyContent: 'center' },
  itemHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  // The delete button sits beside this, not inside. Its padding cancels the row's, so the whole height can be tapped.
  itemMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, marginVertical: -12 },
  itemText: { flex: 1, gap: 2, alignItems: 'flex-start' },
  // Under the name: past the icon and its gap.
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingStart: 48 },
  tag: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4, minHeight: 26, maxWidth: '100%' },
  tagText: { fontFamily: fonts.medium, fontSize: 12, lineHeight: 18, flexShrink: 1 },
  nameLine: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  badge: { fontFamily: fonts.medium, fontSize: 11.5, lineHeight: 17, paddingHorizontal: 7, paddingVertical: 1, borderRadius: 6, overflow: 'hidden' },
  swatches: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  swatch: { width: 34, height: 34, borderRadius: 17, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  page: { paddingBottom: SPACE.bottom },
  body: { paddingHorizontal: PAGE_PADDING },
  hint: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 19 },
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
  addRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, paddingVertical: 12 },
  status: { paddingVertical: 12, gap: 10 },
  statusText: { fontFamily: fonts.medium, fontSize: 13 },
  // Same as FieldRow's unit text.
  // Same height as a number field, so rows don't jump when you start moving accounts.
  addChoices: { gap: 10, paddingBottom: 14 },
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
  choices: { flexDirection: 'row', borderWidth: 1, borderRadius: 12, padding: 3, gap: 3 },
  choice: { flex: 1, alignItems: 'center', paddingHorizontal: 10, paddingVertical: 10, borderRadius: 9 },
  choiceText: { fontFamily: fonts.medium, fontSize: 14 },
});
