import * as Haptics from 'expo-haptics';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { Appear, swap } from './motion';
import Svg, { Circle, G } from 'react-native-svg';
import { donutSegments } from '../core/donut';
import { formatEgp } from '../core/money';
import { fonts, useTheme } from '../theme';
import { common, withCurrency } from '../i18n/common';
import { defineStrings } from '../i18n/lang';

const s = defineStrings({
  en: {
    percent: (n: number) => `${n}%`,
    partLabel: (label: string, n: number) => `${label}: ${n} percent`,
    tapPart: `${common.currency} · tap a part`,
  },
  ar: {
    percent: (n: number) => `${n}٪`,
    partLabel: (label: string, n: number) => `${label}: ${n}٪`,
    tapPart: `${common.currency} · اضغط على جزء`,
  },
});

type Part<K extends string> = { key: K; value: number; label: string; color: string };

const SIZE = 248;
const STROKE = 26;
const RADIUS = (SIZE - STROKE - 12) / 2;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;
const GAP = 4; // px of empty ring between segments

/** Money split as a ring. Tap a segment to see its share; tap it again (or the middle) to go back to the total. */
/**
 * `center` replaces the total in the middle when the page already shows it (the Report does).
 */
export function Donut<K extends string>({
  parts,
  title,
  center,
}: {
  parts: Part<K>[];
  title: string;
  center?: { value: string; caption: string };
}) {
  const theme = useTheme();
  const [selected, setSelected] = useState<K | null>(null);
  const segments = donutSegments(parts);
  const total = segments.reduce((sum, seg) => sum + seg.value, 0);
  const active = segments.find((seg) => seg.key === selected);
  const activePart = parts.find((p) => p.key === selected);

  function toggle(key: K) {
    if (Platform.OS !== 'web') Haptics.selectionAsync();
    setSelected(selected === key ? null : key);
  }

  // Each part is a whole circle with only its slice drawn, and Android hit-tests the whole circle,
  // so a tap anywhere picked the last part. Work out the part from where the ring was touched.
  function onRingPress(x: number, y: number) {
    const dx = x - SIZE / 2;
    const dy = y - SIZE / 2;
    const distance = Math.hypot(dx, dy);
    if (distance < RADIUS - STROKE || distance > RADIUS + STROKE) return;
    // Angle from 12 o'clock, clockwise, as a share of the circle (the ring starts at the top).
    let angle = Math.atan2(dy, dx) + Math.PI / 2;
    if (angle < 0) angle += 2 * Math.PI;
    const at = angle / (2 * Math.PI);
    const hit = segments.find((seg) => at >= seg.start && at < seg.end);
    if (hit) toggle(hit.key);
  }

  return (
    <View style={styles.wrap}>
      <Appear>
        <Pressable onPress={(e) => onRingPress(e.nativeEvent.locationX, e.nativeEvent.locationY)}>
        <Svg width={SIZE} height={SIZE} pointerEvents="none">
          <Circle cx={SIZE / 2} cy={SIZE / 2} r={RADIUS} stroke={theme.line} strokeWidth={STROKE} fill="none" />
          <G transform={`rotate(-90 ${SIZE / 2} ${SIZE / 2})`}>
            {segments.map((seg) => {
              const part = parts.find((p) => p.key === seg.key)!;
              const length = Math.max(0, (seg.end - seg.start) * CIRCUMFERENCE - (segments.length > 1 ? GAP : 0));
              const dimmed = selected !== null && selected !== seg.key;
              return (
                <Circle
                  key={seg.key}
                  cx={SIZE / 2}
                  cy={SIZE / 2}
                  r={RADIUS}
                  fill="none"
                  stroke={part.color}
                  strokeWidth={selected === seg.key ? STROKE + 10 : STROKE}
                  strokeOpacity={dimmed ? 0.3 : 1}
                  strokeDasharray={`${length} ${CIRCUMFERENCE}`}
                  strokeDashoffset={-seg.start * CIRCUMFERENCE}
                  accessibilityLabel={s.partLabel(part.label, seg.percent)}
                />
              );
            })}
          </G>
        </Svg>
        </Pressable>
      </Appear>

      <Pressable
        style={styles.center}
        onPress={() => setSelected(null)}
        accessibilityRole="text"
        pointerEvents={selected ? 'auto' : 'box-none'}
      >
        <Animated.View key={selected ?? 'total'} entering={swap} style={styles.centerInner}>
          {active && activePart ? (
            <>
              <Text style={[styles.percent, { color: activePart.color }]}>{s.percent(active.percent)}</Text>
              <Text style={[styles.name, { color: theme.text }]}>{activePart.label}</Text>
              <Text style={[styles.sub, { color: theme.muted }]}>{withCurrency(formatEgp(active.value))}</Text>
            </>
          ) : (
            <>
              <Text style={[styles.sub, { color: theme.muted }]}>{title}</Text>
              <Text style={[styles.total, { color: theme.text }]} numberOfLines={1} adjustsFontSizeToFit>
                {center ? center.value : formatEgp(total)}
              </Text>
              <Text style={[styles.sub, { color: theme.muted }]}>{center ? center.caption : s.tapPart}</Text>
            </>
          )}
        </Animated.View>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignSelf: 'center', width: SIZE, height: SIZE, marginVertical: 8 },
  center: {
    position: 'absolute',
    top: SIZE / 2 - 55,
    left: SIZE / 2 - 80,
    width: 160,
    height: 110,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerInner: { alignItems: 'center', gap: 2 },
  total: { fontFamily: fonts.bold, fontSize: 32 },
  percent: { fontFamily: fonts.bold, fontSize: 36 },
  name: { fontFamily: fonts.medium, fontSize: 16 },
  sub: { fontFamily: fonts.regular, fontSize: 13 },
});
