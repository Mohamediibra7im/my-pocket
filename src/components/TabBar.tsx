import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import type { BottomTabBarProps } from 'expo-router/tabs';
import { House, List, Plus, Repeat, Settings, type LucideIcon } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Keyboard, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { fonts, useTheme } from '../theme';

// Five equal slots; the "+" takes the middle one.
const slots = ['index', 'activity', 'add', 'subscriptions', 'settings'] as const;
const tabs: Record<string, { label: string; Icon: LucideIcon }> = {
  index: { label: 'Home', Icon: House },
  activity: { label: 'Activity', Icon: List },
  subscriptions: { label: 'Subs', Icon: Repeat },
  settings: { label: 'Settings', Icon: Settings },
};
const INDICATOR = 28;

/** Flat bar on the bottom edge. A short line slides along the top to the active tab. */
export function TabBar({ state, navigateToTab }: BottomTabBarProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [width, setWidth] = useState(0);

  const activeName = state.routes[state.index]?.name;
  const slotWidth = width / slots.length;
  const x = useSharedValue(0);
  const placed = useRef(false);
  useEffect(() => {
    const i = slots.indexOf(activeName as (typeof slots)[number]);
    if (!width || i < 0) return;
    const target = i * slotWidth + (slotWidth - INDICATOR) / 2;
    // First time: jump straight to the active tab. After that: slide.
    x.value = placed.current ? withTiming(target, { duration: 260, easing: Easing.out(Easing.cubic) }) : target;
    placed.current = true;
  }, [activeName, width, slotWidth, x]);
  const indicator = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));

  // On Android the window shrinks for the keyboard; without this the bar would sit on top of it
  // and cover the field you're typing in.
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const shown = Keyboard.addListener('keyboardDidShow', () => setKeyboardOpen(true));
    const hidden = Keyboard.addListener('keyboardDidHide', () => setKeyboardOpen(false));
    return () => {
      shown.remove();
      hidden.remove();
    };
  }, []);
  if (keyboardOpen) return null;

  return (
    <View
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={[
        styles.bar,
        { backgroundColor: theme.card, borderTopColor: theme.line, paddingBottom: Math.max(insets.bottom, 8) },
      ]}
    >
      {width > 0 && <Animated.View style={[styles.indicator, { backgroundColor: theme.text }, indicator]} />}

      {slots.map((name) => {
        if (name === 'add') {
          return (
            <Pressable
              key="add"
              onPress={() => {
                if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                router.push('/add');
              }}
              accessibilityRole="button"
              accessibilityLabel="Add spending"
              style={({ pressed }) => [styles.slot, { transform: [{ scale: pressed ? 0.92 : 1 }] }]}
            >
              <View style={[styles.icon, styles.add, { backgroundColor: theme.text }]}>
                <Plus color={theme.background} size={20} strokeWidth={2.6} />
              </View>
              <Text style={[styles.label, { color: theme.text, fontFamily: fonts.bold }]}>Add</Text>
            </Pressable>
          );
        }

        const route = state.routes.find((r) => r.name === name);
        if (!route) return <View key={name} style={styles.slot} />;
        const { label, Icon } = tabs[name];
        const focused = activeName === name;
        const color = focused ? theme.text : theme.muted;
        return (
          <Pressable
            key={name}
            onPress={() => {
              if (focused) return;
              if (Platform.OS !== 'web') Haptics.selectionAsync();
              navigateToTab(route.key);
            }}
            accessibilityRole="tab"
            accessibilityState={{ selected: focused }}
            accessibilityLabel={label}
            style={({ pressed }) => [styles.slot, { opacity: pressed ? 0.6 : 1 }]}
          >
            <View style={styles.icon}>
              <Icon color={color} size={22} strokeWidth={focused ? 2.2 : 1.7} />
            </View>
            <Text style={[styles.label, { color, fontFamily: focused ? fonts.bold : fonts.medium }]} numberOfLines={1}>
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', borderTopWidth: 1, paddingTop: 8 },
  indicator: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: INDICATOR,
    height: 2,
    borderBottomLeftRadius: 2,
    borderBottomRightRadius: 2,
  },
  // Every slot has the same shape (32px icon box + label), so icons share one line and labels another.
  slot: { flex: 1, alignItems: 'center', justifyContent: 'flex-start', gap: 4 },
  icon: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  add: { borderRadius: 10 },
  label: { fontSize: 11, lineHeight: 15 },
});
