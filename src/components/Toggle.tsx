import * as Haptics from 'expo-haptics';
import { Check } from 'lucide-react-native';
import { useEffect } from 'react';
import { Platform, Pressable, StyleSheet } from 'react-native';
import Animated, { interpolateColor, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { isArabic } from '../i18n/lang';
import { useTheme } from '../theme';

const WIDTH = 52;
const HEIGHT = 32;
const INSET = 4; // from the track's outer edge to the knob
const KNOB = HEIGHT - INSET * 2;
const STRETCH = 5; // the knob widens toward where it will go while held
const TRAVEL = (WIDTH - INSET * 2 - KNOB) * (isArabic ? -1 : 1);

/** On / off. The knob slides across and its tick appears; it moves only once `value` really changes. */
export function Toggle({
  value,
  onValueChange,
  disabled = false,
  accessibilityLabel,
}: {
  value: boolean;
  onValueChange: (value: boolean) => void;
  disabled?: boolean;
  accessibilityLabel: string;
}) {
  const theme = useTheme();
  const on = useSharedValue(value ? 1 : 0);
  const held = useSharedValue(0);
  useEffect(() => {
    on.value = withTiming(value ? 1 : 0, { duration: 220 });
  }, [value, on]);

  const track = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(on.value, [0, 1], [theme.raised, theme.success]),
    borderColor: interpolateColor(on.value, [0, 1], [theme.muted, theme.success]),
  }));
  const knob = useAnimatedStyle(() => {
    const extra = held.value * STRETCH;
    return {
      width: KNOB + extra,
      backgroundColor: interpolateColor(on.value, [0, 1], [theme.muted, theme.card]),
      // Held while on, it grows back toward off, so it never leaves the track.
      transform: [{ translateX: on.value * (TRAVEL - Math.sign(TRAVEL) * extra) }],
    };
  });
  const tick = useAnimatedStyle(() => ({ opacity: on.value, transform: [{ scale: 0.4 + on.value * 0.6 }] }));

  return (
    <Pressable
      onPress={() => {
        if (Platform.OS !== 'web') Haptics.selectionAsync();
        onValueChange(!value);
      }}
      onPressIn={() => {
        held.value = withTiming(1, { duration: 120 });
      }}
      onPressOut={() => {
        held.value = withTiming(0, { duration: 180 });
      }}
      disabled={disabled}
      hitSlop={8}
      accessibilityRole="switch"
      aria-checked={value}
      aria-disabled={disabled}
      accessibilityLabel={accessibilityLabel}
      style={disabled && { opacity: 0.4 }}
    >
      <Animated.View style={[styles.track, track]}>
        <Animated.View style={[styles.knob, knob]}>
          <Animated.View style={tick}>
            <Check color={theme.success} size={15} strokeWidth={3.5} />
          </Animated.View>
        </Animated.View>
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  track: {
    width: WIDTH,
    height: HEIGHT,
    borderRadius: 11,
    borderWidth: 1,
    padding: INSET - 1,
    alignItems: 'flex-start',
  },
  knob: { height: KNOB, borderRadius: 7, alignItems: 'center', justifyContent: 'center' },
});
