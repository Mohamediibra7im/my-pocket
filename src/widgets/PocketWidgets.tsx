'use no memo';
// Home screen widgets. They are drawn by react-native-android-widget from these plain functions:
// no hooks, no async, only its primitives. Data comes in as a WidgetSummary saved by the app.
import { FlexWidget, SvgWidget, TextWidget } from 'react-native-android-widget';
import { formatEgp } from '../core/money';
import type { WidgetSummary } from '../core/widgetSummary';
import { common } from '../i18n/common';
import { defineStrings, isArabic } from '../i18n/lang';
import { currentTheme, fonts as F, type Theme } from '../theme';

const s = defineStrings({
  en: {
    leftThisMonth: 'Left this month',
    thisWeek: (amount: string) => `This week · ${amount} ${common.currency}`,
    overWeek: (amount: string) => `Over this week by ${amount}`,
    recordYourSalary: 'Record your salary',
    monthStarts: 'Your month starts when it lands',
    accountsLater: "What's left in each account shows here after your first salary.",
    addSpending: '+  Add spending',
    recordSalary: '+  Record salary',
  },
  ar: {
    leftThisMonth: 'المتبقي هذا الشهر',
    thisWeek: (amount: string) => `هذا الأسبوع · ${amount} ${common.currency}`,
    overWeek: (amount: string) => `تجاوزت هذا الأسبوع بـ ${amount}`,
    recordYourSalary: 'سجّل راتبك',
    monthStarts: 'يبدأ شهرك عند وصول الراتب',
    accountsLater: 'المتبقي في كل حساب يظهر هنا بعد أول راتب.',
    addSpending: '+  إضافة مصروف',
    recordSalary: '+  تسجيل الراتب',
  },
});

/** The widget's colours, from the app's theme as it is when the widget is drawn. */
const hex = (c: string) => c as `#${string}`;
const palette = (t: Theme) => ({
  ground: hex(t.background),
  line: hex(t.line),
  text: hex(t.text),
  muted: hex(t.muted),
  success: hex(t.success),
  warning: hex(t.warning),
  danger: hex(t.danger),
});
type C = ReturnType<typeof palette>;

// The widget is drawn off-screen to a picture, always left-to-right, so in Arabic its rows are
// turned around here and things line up on the right.
const flip = isArabic;
const row = <T,>(items: T[]) => (flip ? [...items].reverse() : items);
/** Where things line up: the reading side. */
const start = flip ? ('flex-end' as const) : ('flex-start' as const);

// The logo, as in the app: a dark wallet with a cream card sliding out (edged on light ground).
const logo = (t: Theme) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="12 14 96 96" width="96" height="96">
<rect x="30" y="22" width="58" height="38" rx="6" fill="#F3ECE2"${t.dark ? '' : ` stroke="${t.muted}" stroke-opacity="0.45" stroke-width="1.2"`}/>
<rect x="38" y="30" width="12" height="9" rx="2" fill="#E7B855"/>
<rect x="18" y="44" width="84" height="56" rx="14" fill="#3A352F"/>
<line x1="26" y1="56" x2="94" y2="56" stroke="#4A443C" stroke-width="2"/></svg>`;

type Props = { summary: WidgetSummary | null; width: number };

function Header({ title, C, t }: { title: string; C: C; t: Theme }) {
  return (
    <FlexWidget style={{ flexDirection: 'row', alignItems: 'center', flexGap: 8 }}>
      {row([
        <SvgWidget key="logo" svg={logo(t)} style={{ width: 22, height: 22 }} />,
        <TextWidget key="title" text={title} style={{ fontSize: 13, fontFamily: F.medium, color: C.muted }} />,
      ])}
    </FlexWidget>
  );
}

const SALARY = 'mypocket://income?type=salary';

/** The month's total, a thin bar of how much is left, and this week's spending money. */
function Month({ summary, width, C }: { summary: WidgetSummary; width: number; C: C }) {
  const left = summary.left ?? 0;
  const share = summary.allocated > 0 ? Math.max(0, Math.min(1, left / summary.allocated)) : 0;
  const barWidth = Math.max(40, width);
  const week = summary.week;
  return (
    <FlexWidget style={{ flexDirection: 'column', flexGap: 10, width: 'match_parent', alignItems: start }}>
      <FlexWidget style={{ flexDirection: 'row', alignItems: 'flex-end', flexGap: 4 }}>
        {row([
          <TextWidget
            key="amount"
            text={formatEgp(left)}
            maxLines={1}
            style={{ fontSize: 32, fontFamily: F.bold, color: left < 0 ? C.danger : C.text }}
          />,
          <TextWidget
            key="currency"
            text={common.currency}
            style={{ fontSize: 13, fontFamily: F.medium, color: C.muted, marginBottom: 6 }}
          />,
        ])}
      </FlexWidget>
      <FlexWidget
        style={{
          width: barWidth,
          height: 6,
          borderRadius: 3,
          backgroundColor: C.line,
          flexDirection: 'row',
          justifyContent: start,
        }}
      >
        <FlexWidget
          style={{
            width: Math.max(6, Math.round(barWidth * share)),
            height: 6,
            borderRadius: 3,
            backgroundColor: share < 0.1 ? C.danger : share < 0.25 ? C.warning : C.success,
          }}
        />
      </FlexWidget>
      {week && (
        <TextWidget
          text={week.allowance >= 0 ? s.thisWeek(formatEgp(week.allowance)) : s.overWeek(formatEgp(-week.allowance))}
          maxLines={1}
          truncate="END"
          style={{ fontSize: 13, fontFamily: F.regular, color: week.allowance >= 0 ? C.muted : C.danger }}
        />
      )}
    </FlexWidget>
  );
}

/** Before the first salary: what to do. The whole block opens Income. */
function Empty({ width, C }: { width: number; C: C }) {
  return (
    <FlexWidget
      clickAction="OPEN_URI"
      clickActionData={{ uri: SALARY }}
      style={{ flexDirection: 'column', flexGap: 4, width: 'match_parent', alignItems: start }}
    >
      <TextWidget
        text={s.recordYourSalary}
        maxLines={2}
        style={{ fontSize: 18, fontFamily: F.bold, color: C.text, width }}
      />
      <TextWidget
        text={s.monthStarts}
        maxLines={2}
        style={{ fontSize: 13, fontFamily: F.regular, color: C.muted, width }}
      />
    </FlexWidget>
  );
}

/** A full-width button inside the widget. */
function Button({ label, uri, C }: { label: string; uri: string; C: C }) {
  return (
    <FlexWidget
      clickAction="OPEN_URI"
      clickActionData={{ uri }}
      style={{
        width: 'match_parent',
        height: 38,
        borderRadius: 12,
        backgroundColor: C.text,
        flexDirection: 'row',
        justifyContent: 'center',
        alignItems: 'center',
      }}
    >
      <TextWidget text={label} style={{ fontSize: 13, fontFamily: F.bold, color: C.ground }} />
    </FlexWidget>
  );
}

/** Small: the month left and this week, the whole widget opens the app. */
export function PocketSmall({ summary, width }: Props) {
  const t = currentTheme();
  const C = palette(t);
  const inner = width - 32;
  const ready = summary !== null && summary.left !== null;
  return (
    <FlexWidget
      clickAction="OPEN_APP"
      style={{
        width: 'match_parent',
        height: 'match_parent',
        backgroundColor: C.ground,
        borderRadius: 24,
        padding: 16,
        flexDirection: 'column',
        justifyContent: 'space-between',
        alignItems: start,
      }}
    >
      {/* No fragments here: the widget renderer can't draw them. */}
      <Header title={ready ? s.leftThisMonth : common.appName} C={C} t={t} />
      {ready ? <Month summary={summary} width={inner} C={C} /> : <Empty width={inner} C={C} />}
    </FlexWidget>
  );
}

/** Wide: the month on the reading side; on the other the top accounts and a button to add spending. */
export function PocketWide({ summary, width }: Props) {
  const t = currentTheme();
  const C = palette(t);
  const column = Math.floor((width - 32 - 16) / 2);
  const ready = summary && summary.left !== null;
  return (
    <FlexWidget
      clickAction="OPEN_APP"
      style={{
        width: 'match_parent',
        height: 'match_parent',
        backgroundColor: C.ground,
        borderRadius: 24,
        padding: 16,
        flexDirection: 'row',
        flexGap: 16,
      }}
    >
      {row([
        <FlexWidget
          key="month"
          style={{
            width: column,
            height: 'match_parent',
            flexDirection: 'column',
            justifyContent: 'space-between',
            alignItems: start,
          }}
        >
          <Header title={ready ? s.leftThisMonth : common.appName} C={C} t={t} />
          {ready ? <Month summary={summary} width={column} C={C} /> : <Empty width={column} C={C} />}
        </FlexWidget>,
        <FlexWidget
          key="accounts"
          style={{
            width: column,
            height: 'match_parent',
            flexDirection: 'column',
            justifyContent: 'space-between',
            alignItems: start,
          }}
        >
          {ready ? (
            <FlexWidget style={{ flexDirection: 'column', flexGap: 6, width: 'match_parent' }}>
              {(summary?.accounts ?? []).map((a) => (
                <FlexWidget
                  key={a.name}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: start,
                    flexGap: 8,
                    width: 'match_parent',
                  }}
                >
                  {row([
                    <FlexWidget
                      key="dot"
                      style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: hex(a.color) }}
                    />,
                    <TextWidget
                      key="name"
                      text={a.name}
                      maxLines={1}
                      truncate="END"
                      style={{ fontSize: 13, fontFamily: F.medium, color: C.text, width: column - 16 - 76 }}
                    />,
                    <TextWidget
                      key="left"
                      text={formatEgp(a.left)}
                      maxLines={1}
                      style={{
                        fontSize: 13,
                        fontFamily: F.bold,
                        color: a.left < 0 ? C.danger : C.text,
                        width: 60,
                        textAlign: isArabic ? 'left' : 'right',
                      }}
                    />,
                  ])}
                </FlexWidget>
              ))}
            </FlexWidget>
          ) : (
            <TextWidget
              text={s.accountsLater}
              maxLines={3}
              style={{ fontSize: 13, fontFamily: F.regular, color: C.muted, width: column }}
            />
          )}
          {ready ? (
            <Button label={s.addSpending} uri="mypocket://add" C={C} />
          ) : (
            <Button label={s.recordSalary} uri={SALARY} C={C} />
          )}
        </FlexWidget>,
      ])}
    </FlexWidget>
  );
}
