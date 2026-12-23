import type { ReactNode } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { fonts, useTheme } from '../theme';
import { FieldError } from './FieldError';
import { CARD_RADIUS, SPACE } from './ui';
import { common } from '../i18n/common';
import { defineStrings } from '../i18n/lang';

const s = defineStrings({
  en: { amountIn: (label: string) => `${label}, amount in ${common.currency}` },
  ar: { amountIn: (label: string) => `${label}، المبلغ بالجنيه` },
});

/**
 * The amount you're entering, as a card: a label and the currency on top, the big number below
 * (left-aligned, so long amounts never get cut), and an optional note at the bottom.
 * Money in is green; spending is plain.
 */
export function AmountCard({
  label,
  tone,
  value,
  onChangeText,
  onFocus,
  autoFocus,
  error,
  note,
}: {
  label: string;
  tone: 'in' | 'out';
  value: string;
  onChangeText: (text: string) => void;
  onFocus?: () => void;
  autoFocus?: boolean;
  error?: string | null;
  note?: ReactNode;
}) {
  const theme = useTheme();
  const accent = tone === 'in' ? theme.success : theme.text;
  // Long amounts step down a little so they stay on one line.
  const size = value.length <= 7 ? 44 : value.length <= 9 ? 36 : 30;
  return (
    <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.line }]}>
      <View style={styles.top}>
        <View style={styles.labelRow}>
          <View style={[styles.dot, { backgroundColor: tone === 'in' ? theme.success : theme.muted }]} />
          <Text style={[styles.label, { color: theme.muted }]}>{label}</Text>
        </View>
        <View style={[styles.currency, { backgroundColor: theme.raised }]}>
          <Text style={[styles.currencyText, { color: theme.muted }]}>{common.currency}</Text>
        </View>
      </View>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        onFocus={onFocus}
        autoFocus={autoFocus}
        placeholder="0.00"
        placeholderTextColor={theme.line}
        keyboardType="decimal-pad"
        maxLength={12}
        // No lineHeight: a box shorter than the font's own line lets the number slide up and down inside it (Android).
        style={[styles.input, { color: value ? accent : theme.text, fontSize: size }]}
        accessibilityLabel={s.amountIn(label)}
      />
      <FieldError message={error ?? null} />
      {note}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: CARD_RADIUS, padding: SPACE.inner, gap: 6 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  labelRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  label: { fontFamily: fonts.medium, fontSize: 13 },
  currency: { borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 },
  currencyText: { fontFamily: fonts.bold, fontSize: 12, letterSpacing: 0.5 },
  input: { fontFamily: fonts.bold, padding: 0, borderWidth: 0 },
});
