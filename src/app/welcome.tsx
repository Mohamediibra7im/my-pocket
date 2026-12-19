import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { Lock, MessageSquareText, PieChart, Users, Wallet, CalendarDays, Shuffle } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SPACE } from '../components/ui';
import { useBottomInset } from '../components/useBottomInset';
import { Logo } from '../components/Logo';
import { Appear } from '../components/motion';
import { parseAmount, toInputAmount } from '../core/money';
import { common } from '../i18n/common';
import { defineStrings, langChosen, setLang, type Lang } from '../i18n/lang';
import { useAccounts } from '../db/accounts';
import { markWelcomeSeen, setPayType, type PayType } from '../db/flags';
import { archiveAccount, getPlan, getSchedules, savePlan, saveSchedules } from '../db/repo';
import { smsSupported, turnOnSms } from '../db/smsSync';
import { accountColors, fonts, useTheme } from '../theme';

const s = defineStrings({
  en: {
    tagline: 'Every pound has a place.',
    points: [
      { title: 'Your income, split for you', body: 'Daily needs, personal, savings and a buffer, every month.' },
      { title: 'Reads your bank messages', body: 'Spending lands in the right account on its own.' },
      { title: 'Stays on your phone', body: 'No account, no server. Your numbers are yours.' },
    ],
    start: 'Get started',
    step: (n: number, of: number) => `Step ${n} of ${of}`,
    incomeTitle: 'How does your money come in?',
    incomeBody: 'This sets when your month starts and when the app reminds you.',
    salary: 'A monthly salary',
    salaryBody: 'It arrives around the same day each month.',
    varies: 'My income varies',
    variesBody: 'Freelance, business or several payments. The month runs 1st to last day.',
    salaryDay: 'Which day does it usually arrive?',
    planTitle: 'Your monthly plan',
    planBody: 'Fixed amounts are paid first from each month’s income. The rest is shared out by percent.',
    family: 'I send money to family every month',
    familyAmount: 'How much for family?',
    daily: 'Daily needs each month',
    dailyHint: 'Food, transport, bills. You can leave it at 0.',
    rest: 'The rest: Personal 40%, Savings 40%, Buffer 20%. Change it any time in Settings → Monthly split.',
    smsTitle: 'Read bank messages',
    smsBody:
      'The app reads SMS from your bank and wallets on this phone to record spending for you. Nothing leaves the phone.',
    smsAfter: 'Then add your cards and wallets in Settings → Cards & wallets, so the app knows which messages are yours.',
    smsOn: 'Turn on',
    smsIsOn: 'On',
    smsDenied: 'Allow SMS in Android settings to use this. You can do it later.',
    smsLater: 'Bank messages work in the installed Android app. You can add spending by hand or paste a message.',
    finish: 'Start using My Pocket',
    amountError: 'Enter an amount like 3000',
  },
  ar: {
    tagline: 'لكل جنيه مكانه.',
    points: [
      { title: 'دخلك مقسَّم تلقائيًا', body: 'احتياجات يومية وشخصية وادخار واحتياطي، كل شهر.' },
      { title: 'يقرأ رسائل البنك', body: 'المصروفات تُسجَّل في الحساب الصحيح وحدها.' },
      { title: 'يبقى على هاتفك', body: 'بلا حساب وبلا خادم. أرقامك ملكك.' },
    ],
    start: 'ابدأ',
    step: (n: number, of: number) => `الخطوة ${n} من ${of}`,
    incomeTitle: 'كيف يصلك دخلك؟',
    incomeBody: 'يحدد هذا بداية شهرك وموعد التذكيرات.',
    salary: 'راتب شهري',
    salaryBody: 'يصل في نفس اليوم تقريبًا كل شهر.',
    varies: 'دخلي غير ثابت',
    variesBody: 'عمل حر أو تجارة أو أكثر من دفعة. الشهر من أوله لآخره.',
    salaryDay: 'في أي يوم يصل عادةً؟',
    planTitle: 'خطتك الشهرية',
    planBody: 'المبالغ الثابتة تُدفع أولًا من دخل كل شهر، والباقي يُقسَّم بالنسب.',
    family: 'أرسل مالًا للعائلة كل شهر',
    familyAmount: 'كم للعائلة؟',
    daily: 'الاحتياجات اليومية شهريًا',
    dailyHint: 'أكل ومواصلات وفواتير. يمكنك تركها 0.',
    rest: 'الباقي: شخصي 40٪، ادخار 40٪، احتياطي 20٪. غيّره متى شئت من الإعدادات ← التقسيم الشهري.',
    smsTitle: 'قراءة رسائل البنك',
    smsBody: 'يقرأ التطبيق رسائل البنك والمحافظ على هذا الهاتف ليسجل مصروفاتك. لا شيء يغادر الهاتف.',
    smsAfter: 'بعدها أضف بطاقاتك ومحافظك من الإعدادات ← البطاقات والمحافظ، ليعرف التطبيق أي الرسائل تخصك.',
    smsOn: 'تفعيل',
    smsIsOn: 'مُفعَّل',
    smsDenied: 'اسمح بقراءة الرسائل من إعدادات أندرويد لتفعيله. يمكنك ذلك لاحقًا.',
    smsLater: 'رسائل البنك تعمل في تطبيق أندرويد المثبّت. يمكنك إضافة المصروف يدويًا أو لصق الرسالة.',
    finish: 'ابدأ استخدام محفظتي',
    amountError: 'اكتب مبلغًا مثل 3000',
  },
});

const pointIcons = [
  { Icon: PieChart, color: accountColors.family },
  { Icon: MessageSquareText, color: accountColors.daily },
  { Icon: Lock, color: accountColors.savings },
];

type Step = 'language' | 'intro' | 'income' | 'plan' | 'sms';
const days = Array.from({ length: 31 }, (_, i) => i + 1);

/**
 * First run: pick a language, then set income, the plan and bank messages, so the app starts
 * with your own numbers instead of anyone else's. Installs from before this existed skip it.
 */
export default function Welcome() {
  const theme = useTheme();
  const db = useSQLiteContext();
  const { reload } = useAccounts();
  const insets = useSafeAreaInsets();
  const bottomInset = useBottomInset();
  const [step, setStep] = useState<Step>(langChosen() ? 'intro' : 'language');
  const [pay, setPay] = useState<PayType>('salary');
  const [salaryDay, setSalaryDay] = useState(25);
  const [family, setFamily] = useState(false);
  const [familyText, setFamilyText] = useState('');
  const [dailyText, setDailyText] = useState('');
  const [sms, setSms] = useState<'off' | 'on' | 'denied'>('off');
  const [tried, setTried] = useState(false);
  const [saving, setSaving] = useState(false);

  // Empty means 0; anything typed must be a real amount.
  const amountOf = (text: string) => (text.trim() === '' ? 0 : parseAmount(text));
  const familyAmount = family ? amountOf(familyText) : 0;
  const dailyAmount = amountOf(dailyText);
  const planValid = familyAmount !== null && dailyAmount !== null && (!family || (familyAmount ?? 0) > 0);

  async function pickLanguage(next: Lang) {
    await setLang(next); // Restarts into the language when it changes; here otherwise.
    setStep('intro');
  }

  async function finish() {
    if (saving) return;
    setSaving(true);
    try {
      await setPayType(pay);
      const plan = await getPlan(db);
      plan.amounts.daily = dailyAmount ?? 0;
      if (family) plan.amounts.family = familyAmount ?? 0;
      await savePlan(db, plan);
      if (!family) await archiveAccount(db, 'family', null);
      // Reminders follow the month's start: the salary day, or the 1st.
      const start = pay === 'varies' ? 1 : salaryDay;
      const schedules = await getSchedules(db);
      for (const key of ['salary', 'family', 'savings', 'buffer'] as const) schedules[key].day = start;
      schedules.sweep.day = start === 1 ? 28 : start - 1;
      await saveSchedules(db, schedules);
      await markWelcomeSeen();
      await reload();
      router.replace('/');
    } finally {
      setSaving(false);
    }
  }

  const steps: Step[] = ['income', 'plan', 'sms'];
  const stepIndex = steps.indexOf(step);
  const input = [styles.input, { color: theme.text, backgroundColor: theme.background, borderColor: theme.line }];
  const invalid = { borderColor: theme.danger };

  const button = (label: string, onPress: () => void, disabled = false) => (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: theme.text, opacity: disabled ? 0.5 : 1, transform: [{ scale: pressed ? 0.98 : 1 }] },
      ]}
    >
      <Text style={[styles.buttonText, { color: theme.background }]}>{label}</Text>
    </Pressable>
  );

  const option = (selected: boolean, onPress: () => void, Icon: typeof Wallet, title: string, body: string) => (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      style={[
        styles.point,
        { backgroundColor: theme.card, borderColor: selected ? theme.text : theme.line, borderWidth: selected ? 1.5 : 1 },
      ]}
    >
      <View style={[styles.iconWrap, { backgroundColor: theme.raised }]}>
        <Icon color={selected ? theme.text : theme.muted} size={20} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[styles.pointTitle, { color: theme.text }]}>{title}</Text>
        <Text style={[styles.pointBody, { color: theme.muted }]}>{body}</Text>
      </View>
    </Pressable>
  );

  const page = (children: ReactNode, footer: ReactNode) => (
    <View style={[styles.page, { paddingTop: insets.top + 24, paddingBottom: bottomInset + 24 }]}>
      <ScrollView contentContainerStyle={{ gap: SPACE.block, paddingBottom: 12 }} keyboardShouldPersistTaps="handled">
        {stepIndex >= 0 && (
          <View style={styles.progress}>
            {steps.map((k, i) => (
              <View
                key={k}
                style={[styles.progressBar, { backgroundColor: i <= stepIndex ? theme.text : theme.raised }]}
              />
            ))}
          </View>
        )}
        {children}
      </ScrollView>
      {footer}
    </View>
  );

  const heading = (title: string, body?: string) => (
    <Appear key={title} style={{ gap: 6 }}>
      {stepIndex >= 0 && (
        <Text style={[styles.stepText, { color: theme.muted }]}>{s.step(stepIndex + 1, steps.length)}</Text>
      )}
      <Text style={[styles.title, { color: theme.text }]}>{title}</Text>
      {body && <Text style={[styles.body, { color: theme.muted }]}>{body}</Text>}
    </Appear>
  );

  if (step === 'language') {
    return (
      <View style={[styles.page, styles.center, { paddingTop: insets.top + 48, paddingBottom: bottomInset + 24 }]}>
        <Appear>
          <Logo size={112} />
        </Appear>
        <View style={{ gap: 10, alignSelf: 'stretch' }}>
          {/* Both in their own language: you can read yours whatever the phone is set to. */}
          {(
            [
              ['en', 'English', 'Choose the app language'],
              ['ar', 'العربية', 'اختر لغة التطبيق'],
            ] as const
          ).map(([key, label, hint], i) => (
            <Appear key={key} index={2 + i}>
              <Pressable
                onPress={() => pickLanguage(key)}
                accessibilityRole="button"
                style={({ pressed }) => [
                  styles.point,
                  { backgroundColor: theme.card, borderColor: theme.line, opacity: pressed ? 0.7 : 1 },
                ]}
              >
                <View style={{ flex: 1, gap: 2 }}>
                  <Text
                    style={[
                      styles.pointTitle,
                      { color: theme.text, fontFamily: key === 'ar' ? 'ReadexPro_500Medium' : fonts.medium },
                    ]}
                  >
                    {label}
                  </Text>
                  <Text
                    style={[
                      styles.pointBody,
                      { color: theme.muted, fontFamily: key === 'ar' ? 'ReadexPro_400Regular' : fonts.regular },
                    ]}
                  >
                    {hint}
                  </Text>
                </View>
              </Pressable>
            </Appear>
          ))}
        </View>
      </View>
    );
  }

  if (step === 'intro') {
    return (
      <View style={[styles.page, { paddingTop: insets.top + 48, paddingBottom: bottomInset + 24 }]}>
        <View style={styles.hero}>
          <Appear>
            <Logo size={132} />
          </Appear>
          <Appear index={2}>
            <Text style={[styles.name, { color: theme.text }]}>{common.appName}</Text>
          </Appear>
          <Appear index={3}>
            <Text style={[styles.tagline, { color: theme.muted }]}>{s.tagline}</Text>
          </Appear>
        </View>
        <View style={styles.points}>
          {s.points.map(({ title, body }, i) => {
            const { Icon, color } = pointIcons[i];
            return (
              <Appear
                index={4 + i}
                key={title}
                style={[styles.point, { backgroundColor: theme.card, borderColor: theme.line }]}
              >
                <View style={[styles.iconWrap, { backgroundColor: theme.raised }]}>
                  <Icon color={color} size={20} strokeWidth={2} />
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={[styles.pointTitle, { color: theme.text }]}>{title}</Text>
                  <Text style={[styles.pointBody, { color: theme.muted }]}>{body}</Text>
                </View>
              </Appear>
            );
          })}
        </View>
        <Appear index={8}>{button(s.start, () => setStep('income'))}</Appear>
      </View>
    );
  }

  if (step === 'income') {
    return page(
      <>
        {heading(s.incomeTitle, s.incomeBody)}
        <View style={{ gap: 10 }}>
          {option(pay === 'salary', () => setPay('salary'), CalendarDays, s.salary, s.salaryBody)}
          {option(pay === 'varies', () => setPay('varies'), Shuffle, s.varies, s.variesBody)}
        </View>
        {pay === 'salary' && (
          <Appear style={{ gap: 10 }}>
            <Text style={[styles.label, { color: theme.text }]}>{s.salaryDay}</Text>
            <View style={styles.days}>
              {days.map((d) => {
                const selected = d === salaryDay;
                return (
                  <Pressable
                    key={d}
                    onPress={() => setSalaryDay(d)}
                    accessibilityRole="radio"
                    accessibilityState={{ selected }}
                    style={[
                      styles.day,
                      {
                        backgroundColor: selected ? theme.text : theme.raised,
                        borderColor: selected ? theme.text : theme.line,
                      },
                    ]}
                  >
                    <Text style={[styles.dayText, { color: selected ? theme.background : theme.text }]}>{d}</Text>
                  </Pressable>
                );
              })}
            </View>
          </Appear>
        )}
      </>,
      button(common.next, () => setStep('plan')),
    );
  }

  if (step === 'plan') {
    const showErrors = tried && !planValid;
    return page(
      <>
        {heading(s.planTitle, s.planBody)}
        <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.line }]}>
          <View style={styles.switchRow}>
            <View style={[styles.iconWrap, { backgroundColor: theme.raised }]}>
              <Users color={accountColors.family} size={20} />
            </View>
            <Text style={[styles.pointTitle, { color: theme.text, flex: 1 }]}>{s.family}</Text>
            <Switch
              value={family}
              onValueChange={setFamily}
              trackColor={{ false: theme.raised, true: theme.success }}
              thumbColor={theme.dark ? theme.text : theme.card}
              accessibilityLabel={s.family}
            />
          </View>
          {family && (
            <View style={{ gap: 6 }}>
              <Text style={[styles.label, { color: theme.text }]}>{s.familyAmount}</Text>
              <View style={styles.amountRow}>
                <TextInput
                  value={familyText}
                  onChangeText={setFamilyText}
                  keyboardType="decimal-pad"
                  placeholder="0"
                  placeholderTextColor={theme.muted}
                  style={[input, showErrors && !(familyAmount && familyAmount > 0) && invalid]}
                />
                <Text style={[styles.currency, { color: theme.muted }]}>{common.currency}</Text>
              </View>
            </View>
          )}
        </View>
        <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.line }]}>
          <View style={styles.switchRow}>
            <View style={[styles.iconWrap, { backgroundColor: theme.raised }]}>
              <Wallet color={accountColors.daily} size={20} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[styles.pointTitle, { color: theme.text }]}>{s.daily}</Text>
              <Text style={[styles.pointBody, { color: theme.muted }]}>{s.dailyHint}</Text>
            </View>
          </View>
          <View style={styles.amountRow}>
            <TextInput
              value={dailyText}
              onChangeText={setDailyText}
              keyboardType="decimal-pad"
              placeholder="0"
              placeholderTextColor={theme.muted}
              style={[input, showErrors && dailyAmount === null && invalid]}
            />
            <Text style={[styles.currency, { color: theme.muted }]}>{common.currency}</Text>
          </View>
        </View>
        {showErrors && <Text style={[styles.pointBody, { color: theme.danger }]}>{s.amountError}</Text>}
        <Text style={[styles.body, { color: theme.muted }]}>{s.rest}</Text>
      </>,
      button(common.next, () => {
        setTried(true);
        if (!planValid) return;
        // Tidy what was typed ("3,000" → "3000") for when you come back to this step.
        if (dailyAmount) setDailyText(toInputAmount(dailyAmount));
        setStep('sms');
      }),
    );
  }

  const canRead = Platform.OS === 'android' && smsSupported();
  return page(
    <>
      {heading(s.smsTitle, s.smsBody)}
      <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.line }]}>
        <View style={styles.switchRow}>
          <View style={[styles.iconWrap, { backgroundColor: theme.raised }]}>
            <MessageSquareText color={sms === 'on' ? theme.success : theme.text} size={20} />
          </View>
          <Text style={[styles.pointTitle, { color: theme.text, flex: 1 }]}>{s.smsTitle}</Text>
          {canRead && (
            <Pressable
              disabled={sms === 'on'}
              onPress={async () => setSms((await turnOnSms(db)) ? 'on' : 'denied')}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.smallButton,
                {
                  backgroundColor: sms === 'on' ? theme.raised : theme.text,
                  borderColor: sms === 'on' ? theme.line : theme.text,
                  opacity: pressed ? 0.7 : 1,
                },
              ]}
            >
              <Text style={[styles.smallButtonText, { color: sms === 'on' ? theme.success : theme.background }]}>
                {sms === 'on' ? s.smsIsOn : s.smsOn}
              </Text>
            </Pressable>
          )}
        </View>
        <Text style={[styles.pointBody, { color: sms === 'denied' ? theme.warning : theme.muted }]}>
          {!canRead ? s.smsLater : sms === 'denied' ? s.smsDenied : s.smsAfter}
        </Text>
      </View>
    </>,
    button(s.finish, finish, saving),
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, paddingHorizontal: SPACE.page, justifyContent: 'space-between', gap: SPACE.block },
  center: { alignItems: 'center', justifyContent: 'center', gap: 40 },
  hero: { alignItems: 'center', gap: 10 },
  name: { fontFamily: fonts.bold, fontSize: 36, marginTop: 8 },
  tagline: { fontFamily: fonts.regular, fontSize: 16 },
  points: { gap: 10 },
  point: { flexDirection: 'row', alignItems: 'center', gap: 14, borderWidth: 1, borderRadius: 18, padding: 14 },
  iconWrap: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  pointTitle: { fontFamily: fonts.medium, fontSize: 15 },
  pointBody: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 19 },
  button: { borderRadius: 18, paddingVertical: 18, alignItems: 'center' },
  buttonText: { fontFamily: fonts.bold, fontSize: 16 },
  progress: { flexDirection: 'row', gap: 6 },
  progressBar: { flex: 1, height: 4, borderRadius: 2 },
  stepText: { fontFamily: fonts.medium, fontSize: 12.5 },
  title: { fontFamily: fonts.bold, fontSize: 26, lineHeight: 34 },
  body: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 21 },
  label: { fontFamily: fonts.medium, fontSize: 14 },
  days: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  day: { width: 42, height: 42, borderRadius: 10, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  dayText: { fontFamily: fonts.medium, fontSize: 14 },
  card: { borderWidth: 1, borderRadius: 18, padding: 14, gap: 12 },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  amountRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  input: { flex: 1, borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, height: 48, fontFamily: fonts.medium, fontSize: 16 },
  currency: { fontFamily: fonts.medium, fontSize: 14 },
  smallButton: { height: 34, paddingHorizontal: 14, borderRadius: 10, borderWidth: 1, justifyContent: 'center' },
  smallButtonText: { fontFamily: fonts.medium, fontSize: 13 },
});
