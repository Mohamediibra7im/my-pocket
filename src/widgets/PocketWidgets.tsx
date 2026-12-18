'use no memo';
// Home screen widgets. They are drawn by react-native-android-widget from these plain functions:
// no hooks, no async, only its primitives. Data comes in as a WidgetSummary saved by the app.
import { FlexWidget, SvgWidget, TextWidget } from 'react-native-android-widget';
import { formatEgp } from '../core/money';
import type { WidgetSummary } from '../core/widgetSummary';

const C = {
  ground: '#1B1816',
  raised: '#2A2622',
  line: '#34302B',
  text: '#F3ECE2',
  muted: '#9A8F82',
  success: '#7CBE8E',
  warning: '#EBB84A',
  danger: '#E5735C',
  accent: '#E8825A',
} as const;

const F = { regular: 'Lexend_400Regular', medium: 'Lexend_500Medium', bold: 'Lexend_700Bold' };

// The logo, as in the app: a dark wallet with a cream card sliding out.
const LOGO = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="12 14 96 96" width="96" height="96">
<rect x="30" y="22" width="58" height="38" rx="6" fill="#F3ECE2"/>
<rect x="38" y="30" width="12" height="9" rx="2" fill="#E7B855"/>
<rect x="18" y="44" width="84" height="56" rx="14" fill="#3A352F"/>
<line x1="26" y1="56" x2="94" y2="56" stroke="#4A443C" stroke-width="2"/></svg>`;

type Props = { summary: WidgetSummary | null; width: number };

function Header({ title }: { title: string }) {
  return (
    <FlexWidget style={{ flexDirection: 'row', alignItems: 'center', flexGap: 8 }}>
      <SvgWidget svg={LOGO} style={{ width: 22, height: 22 }} />
      <TextWidget text={title} style={{ fontSize: 13, fontFamily: F.medium, color: C.muted }} />
    </FlexWidget>
  );
}

const SALARY = 'mypocket://income?type=salary';

/** The month's total, a thin bar of how much is left, and this week's spending money. */
function Month({ summary, width }: { summary: WidgetSummary; width: number }) {
  const left = summary.left ?? 0;
  const share = summary.allocated > 0 ? Math.max(0, Math.min(1, left / summary.allocated)) : 0;
  const barWidth = Math.max(40, width);
  const week = summary.week;
  return (
    <FlexWidget style={{ flexDirection: 'column', flexGap: 10, width: 'match_parent' }}>
      <FlexWidget style={{ flexDirection: 'row', alignItems: 'flex-end', flexGap: 4 }}>
        <TextWidget
          text={formatEgp(left)}
          maxLines={1}
          style={{ fontSize: 32, fontFamily: F.bold, color: left < 0 ? C.danger : C.text }}
        />
        <TextWidget text="EGP" style={{ fontSize: 13, fontFamily: F.medium, color: C.muted, marginBottom: 6 }} />
      </FlexWidget>
      <FlexWidget style={{ width: barWidth, height: 6, borderRadius: 3, backgroundColor: C.line }}>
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
          text={
            week.allowance >= 0
              ? `This week · ${formatEgp(week.allowance)} EGP`
              : `Over this week by ${formatEgp(-week.allowance)}`
          }
          maxLines={1}
          truncate="END"
          style={{ fontSize: 13, fontFamily: F.regular, color: week.allowance >= 0 ? C.muted : C.danger }}
        />
      )}
    </FlexWidget>
  );
}

/** Before the first salary: what to do. The whole block opens Income. */
function Empty({ width }: { width: number }) {
  return (
    <FlexWidget
      clickAction="OPEN_URI"
      clickActionData={{ uri: SALARY }}
      style={{ flexDirection: 'column', flexGap: 4, width: 'match_parent' }}
    >
      <TextWidget
        text="Record your salary"
        maxLines={2}
        style={{ fontSize: 18, fontFamily: F.bold, color: C.text, width }}
      />
      <TextWidget
        text="Your month starts when it lands"
        maxLines={2}
        style={{ fontSize: 13, fontFamily: F.regular, color: C.muted, width }}
      />
    </FlexWidget>
  );
}

/** A full-width button inside the widget. */
function Button({ label, uri }: { label: string; uri: string }) {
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
  const inner = width - 32;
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
      }}
    >
      {summary && summary.left !== null ? (
        <>
          <Header title="Left this month" />
          <Month summary={summary} width={inner} />
        </>
      ) : (
        <>
          <Header title="My Pocket" />
          <Empty width={inner} />
        </>
      )}
    </FlexWidget>
  );
}

/** Wide: the month on the left; on the right the top accounts and a button to add spending. */
export function PocketWide({ summary, width }: Props) {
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
      <FlexWidget
        style={{ width: column, height: 'match_parent', flexDirection: 'column', justifyContent: 'space-between' }}
      >
        <Header title={ready ? 'Left this month' : 'My Pocket'} />
        {ready ? <Month summary={summary} width={column} /> : <Empty width={column} />}
      </FlexWidget>
      <FlexWidget
        style={{ width: column, height: 'match_parent', flexDirection: 'column', justifyContent: 'space-between' }}
      >
        {ready ? (
          <FlexWidget style={{ flexDirection: 'column', flexGap: 6, width: 'match_parent' }}>
            {(summary?.accounts ?? []).map((a) => (
              <FlexWidget
                key={a.name}
                style={{ flexDirection: 'row', alignItems: 'center', flexGap: 8, width: 'match_parent' }}
              >
                <FlexWidget style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: a.color as `#${string}` }} />
                <TextWidget
                  text={a.name}
                  maxLines={1}
                  truncate="END"
                  style={{ fontSize: 13, fontFamily: F.medium, color: C.text, width: column - 16 - 76 }}
                />
                <TextWidget
                  text={formatEgp(a.left)}
                  maxLines={1}
                  style={{
                    fontSize: 13,
                    fontFamily: F.bold,
                    color: a.left < 0 ? C.danger : C.text,
                    width: 60,
                    textAlign: 'right',
                  }}
                />
              </FlexWidget>
            ))}
          </FlexWidget>
        ) : (
          <TextWidget
            text="What's left in each account shows here after your first salary."
            maxLines={3}
            style={{ fontSize: 13, fontFamily: F.regular, color: C.muted, width: column }}
          />
        )}
        {ready ? <Button label="+  Add spending" uri="mypocket://add" /> : <Button label="+  Record salary" uri={SALARY} />}
      </FlexWidget>
    </FlexWidget>
  );
}
