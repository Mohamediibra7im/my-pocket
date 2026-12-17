// Shared layout pieces so every page lines up the same way.
import { Children, Fragment, type ReactNode } from 'react';
import { router } from 'expo-router';
import { ChevronLeft } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { fonts, useTheme } from '../theme';

export const PAGE_PADDING = 20;
/** Fixed widths so inputs and units line up in one column across a page. */
export const FIELD_WIDTH = 132;
export const LEAD_WIDTH = 18;

/**
 * Size of the big amount field: as wide as its digits (so the number and EGP stay together),
 * with the font shrinking for long numbers so they always fit on one line.
 */
export function amountStyle(text: string, baseSize: number) {
  const len = Math.max(1, text.length);
  const fontSize = len <= 5 ? baseSize : len <= 7 ? Math.round(baseSize * 0.8) : Math.round(baseSize * 0.65);
  return { fontSize, width: Math.ceil(len * fontSize * 0.64) + 8 };
}

/**
 * Big page title, aligned with the page content (replaces the navigator header).
 * `flush` drops the side padding when the page around it is already padded.
 */
export function ScreenTitle({ title, subtitle, flush = false }: { title: string; subtitle?: string; flush?: boolean }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.titleWrap, { paddingTop: insets.top + 16 }, flush && { paddingHorizontal: 0 }]}>
      <Text style={[styles.title, { color: theme.text }]} accessibilityRole="header">
        {title}
      </Text>
      {subtitle && <Text style={[styles.subtitle, { color: theme.muted }]}>{subtitle}</Text>}
    </View>
  );
}

/** A sub-page's back button, title (with an optional small action on its right) and subtitle. */
export function SubHeader({ title, subtitle, action }: { title: string; subtitle?: string; action?: ReactNode }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.titleWrap, { paddingTop: insets.top + 8 }]}>
      <Pressable
        onPress={() => (router.canGoBack() ? router.back() : router.replace('/settings'))}
        accessibilityRole="button"
        accessibilityLabel="Back"
        hitSlop={10}
        style={({ pressed }) => [styles.back, { backgroundColor: theme.raised, opacity: pressed ? 0.6 : 1 }]}
      >
        <ChevronLeft color={theme.text} size={20} />
      </Pressable>
      <View style={styles.titleRow}>
        <Text style={[styles.title, { color: theme.text }]} accessibilityRole="header">
          {title}
        </Text>
        {action}
      </View>
      {subtitle && <Text style={[styles.subtitle, { color: theme.muted }]}>{subtitle}</Text>}
    </View>
  );
}

/** A titled group: small heading (with optional things on its right) and hint above a card. */
export function Section({
  title,
  hint,
  right,
  children,
}: {
  title: string;
  hint?: string;
  right?: ReactNode;
  children: ReactNode;
}) {
  const theme = useTheme();
  return (
    <View style={styles.section}>
      <View style={styles.sectionHead}>
        <View style={styles.sectionTitleRow}>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>{title}</Text>
          {right}
        </View>
        {hint ? <Text style={[styles.hint, { color: theme.muted }]}>{hint}</Text> : null}
      </View>
      {children}
    </View>
  );
}

/**
 * A rounded card. In a list card (the default) rows are separated by thin lines;
 * `plain` cards hold a form or a block of content and get even spacing instead.
 */
export function Card({ children, style, plain = false }: { children: ReactNode; style?: ViewStyle; plain?: boolean }) {
  const theme = useTheme();
  const surface = [styles.card, { backgroundColor: theme.card, borderColor: theme.line }];
  if (plain) return <View style={[...surface, styles.plain, style]}>{children}</View>;
  const items = Children.toArray(children).filter(Boolean);
  return (
    <View style={[...surface, style]}>
      {items.map((child, i) => (
        <Fragment key={i}>
          {i > 0 && <View style={[styles.divider, { backgroundColor: theme.line }]} />}
          {child}
        </Fragment>
      ))}
    </View>
  );
}

/**
 * One row of a card: [lead] label ......... [ value  unit ].
 * The unit sits inside the box, and every box has the same width and reaches the card's edge,
 * so values line up and nothing is left empty on the right.
 */
export function FieldRow({
  lead,
  label,
  field,
  unit,
  invalid = false,
}: {
  lead?: ReactNode;
  label: string;
  field: ReactNode;
  unit?: string;
  invalid?: boolean;
}) {
  const theme = useTheme();
  return (
    <View style={styles.row}>
      <View style={styles.lead}>{lead}</View>
      <Text style={[styles.label, { color: theme.text }]} numberOfLines={1}>
        {label}
      </Text>
      <View
        style={[
          styles.fieldBox,
          { backgroundColor: theme.background, borderColor: invalid ? theme.danger : theme.line },
        ]}
      >
        {field}
        {unit && <Text style={[styles.unit, { color: theme.muted }]}>{unit}</Text>}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  titleWrap: { paddingHorizontal: PAGE_PADDING, paddingBottom: 4, gap: 2 },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  title: { flexShrink: 1, fontFamily: fonts.bold, fontSize: 28 },
  back: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  subtitle: { fontFamily: fonts.regular, fontSize: 14 },
  section: { gap: 8, marginTop: 18 },
  sectionHead: { gap: 2 },
  sectionTitleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  sectionTitle: { fontFamily: fonts.bold, fontSize: 17 },
  hint: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 19 },
  card: { borderWidth: 1, borderRadius: 18, paddingHorizontal: 14 },
  divider: { height: 1 },
  plain: { paddingVertical: 16, gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 54 },
  lead: { width: LEAD_WIDTH, alignItems: 'center' },
  label: { flex: 1, fontFamily: fonts.medium, fontSize: 15 },
  fieldBox: {
    width: FIELD_WIDTH,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 10,
  },
  unit: { fontFamily: fonts.medium, fontSize: 13, marginLeft: 6 },
});
