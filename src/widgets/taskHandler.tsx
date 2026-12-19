'use no memo';
// Android asks for a widget's picture when it's added, resized or due a refresh; this answers
// with the last summary the app saved. Clicks are OPEN_APP / OPEN_URI, handled by Android.
import Storage from 'expo-sqlite/kv-store';
import type { WidgetTaskHandlerProps } from 'react-native-android-widget';
import type { WidgetSummary } from '../core/widgetSummary';
import { getThemeChoice, setThemeChoice } from '../theme';
import { PocketSmall, PocketWide } from './PocketWidgets';

export const SUMMARY_KEY = 'widget-summary';
export const WIDGETS = { small: 'PocketSmall', wide: 'PocketWide' } as const;

export async function readSummary(): Promise<WidgetSummary | null> {
  try {
    const raw = await Storage.getItem(SUMMARY_KEY);
    return raw ? (JSON.parse(raw) as WidgetSummary) : null;
  } catch {
    return null;
  }
}

export function renderPocketWidget(name: string, summary: WidgetSummary | null, width: number) {
  return name === WIDGETS.wide ? (
    <PocketWide summary={summary} width={width} />
  ) : (
    <PocketSmall summary={summary} width={width} />
  );
}

export async function widgetTaskHandler(props: WidgetTaskHandlerProps) {
  switch (props.widgetAction) {
    case 'WIDGET_ADDED':
    case 'WIDGET_UPDATE':
    case 'WIDGET_RESIZED': {
      const summary = await readSummary();
      // Drawn without the app open: apply the light/dark choice first, as the app does at start.
      setThemeChoice(getThemeChoice(), false);
      props.renderWidget(renderPocketWidget(props.widgetInfo.widgetName, summary, props.widgetInfo.width));
      break;
    }
    default:
      break;
  }
}
