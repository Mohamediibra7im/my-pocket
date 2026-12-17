import * as Haptics from 'expo-haptics';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, Keyframe } from 'react-native-reanimated';
import Svg, { Circle, G } from 'react-native-svg';
import { donutSegments } from '../core/donut';
import { formatEgp } from '../core/money';
import { fonts, useTheme } from '../theme';

type Part<K extends string> = { key: K; value: number; label: string; color: string };

const SIZE = 248;
const STROKE = 26;
const RADIUS = (SIZE - STROKE - 12) / 2;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;
const GAP = 4; // px of empty ring between segments

// The ring turns into place as it appears.
const ringIn = new Keyframe({
  0: { opacity: 0, transform: [{ rotate: '-120deg' }, { scale: 0.8 }] },
  100: { opacity: 1, transform: [{ rotate: '0deg' }, { scale: 1 }] },
}).duration(700);

/** Money split as a ring. Tap a segment to see its share; tap it again (or the middle) to go back to the total. */
export function Donut<K extends string>({ parts, title }: { parts: Part<K>[]; title: string }) {
  const theme = useTheme();
  const [selected, setSelected] = useState<K | null>(null);
  const segments = donutSegments(parts);
  const total = segments.reduce((sum, s) => sum + s.value, 0);
  const active = segments.find((s) => s.key === selected);
  const activePart = parts.find((p) => p.key === selected);

  function toggle(key: K) {
    if (Platform.OS !== 'web') Haptics.selectionAsync();
    setSelected(selected === key ? null : key);
  }

  return (
    <View style={styles.wrap}>
      <Animated.View entering={ringIn}>
        <Svg width={SIZE} height={SIZE}>
          <Circle cx={SIZE / 2} cy={SIZE / 2} r={RADIUS} stroke={theme.line} strokeWidth={STROKE} fill="none" />
          <G transform={`rotate(-90 ${SIZE / 2} ${SIZE / 2})`}>
            {segments.map((s) => {
              const part = parts.find((p) => p.key === s.key)!;
              const length = Math.max(0, (s.end - s.start) * CIRCUMFERENCE - (segments.length > 1 ? GAP : 0));
              const dimmed = selected !== null && selected !== s.key;
              return (
                <Circle
                  key={s.key}
                  cx={SIZE / 2}
                  cy={SIZE / 2}
                  r={RADIUS}
                  fill="none"
                  stroke={part.color}
                  strokeWidth={selected === s.key ? STROKE + 10 : STROKE}
                  strokeOpacity={dimmed ? 0.3 : 1}
                  strokeDasharray={`${length} ${CIRCUMFERENCE}`}
                  strokeDashoffset={-s.start * CIRCUMFERENCE}
                  // react-native-svg leaks touch-responder props into the DOM on web; a plain click is enough there.
                  {...(Platform.OS === 'web'
                    ? ({ onClick: () => toggle(s.key) } as object)
                    : { onPress: () => toggle(s.key) })}
                  accessibilityLabel={`${part.label}: ${s.percent} percent`}
                />
              );
            })}
          </G>
        </Svg>
      </Animated.View>

      <Pressable
        style={styles.center}
        onPress={() => setSelected(null)}
        accessibilityRole="text"
        pointerEvents={selected ? 'auto' : 'box-none'}
      >
        <Animated.View key={selected ?? 'total'} entering={FadeIn.duration(180)} style={styles.centerInner}>
          {active && activePart ? (
            <>
              <Text style={[styles.percent, { color: activePart.color }]}>{active.percent}%</Text>
              <Text style={[styles.name, { color: theme.text }]}>{activePart.label}</Text>
              <Text style={[styles.sub, { color: theme.muted }]}>{formatEgp(active.value)} EGP</Text>
            </>
          ) : (
            <>
              <Text style={[styles.sub, { color: theme.muted }]}>{title}</Text>
              <Text style={[styles.total, { color: theme.text }]}>{formatEgp(total)}</Text>
              <Text style={[styles.sub, { color: theme.muted }]}>EGP · tap a part</Text>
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
    left: SIZE / 2 - 65,
    width: 130,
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
