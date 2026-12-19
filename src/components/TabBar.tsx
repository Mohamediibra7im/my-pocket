import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import type { BottomTabBarProps } from 'expo-router/tabs';
import { House, List, Plus, Repeat, Settings, type LucideIcon } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { I18nManager, Keyboard, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useBottomInset } from './useBottomInset';
import { fonts, useTheme } from '../theme';
import { defineStrings } from '../i18n/lang';

const s = defineStrings({
  en: { home: 'Home', activity: 'Activity', renewals: 'Renewals', settings: 'Settings', add: 'Add spending or money in' },
  ar: { home: 'الرئيسية', activity: 'الحركة', renewals: 'التجديدات', settings: 'الإعدادات', add: 'إضافة مصروف أو دخل' },
});

// Five equal slots, so the icons are evenly spaced and the "+" sits in the exact middle.
const slots = ['index', 'activity', 'add', 'subscriptions', 'settings'] as const;
const tabs: Record<string, { label: string; Icon: LucideIcon }> = {
  index: { label: s.home, Icon: House },
  activity: { label: s.activity, Icon: List },
  subscriptions: { label: s.renewals, Icon: Repeat },
  settings: { label: s.settings, Icon: Settings },
};

const INDICATOR = 28;
const PAD = 4;

/** Flat bar on the bottom edge. A short line slides along the top to the active tab. */
export function TabBar({ state, navigateToTab }: BottomTabBarProps) {
  const theme = useTheme();
  const bottomInset = useBottomInset();
  // Where each tab sits, so the line can slide to the middle of the active one.
  const [frames, setFrames] = useState<Record<string, { x: number; width: number }>>({});
  // Exact equal widths (flex alone lets a long label widen its slot).
  const [barWidth, setBarWidth] = useState(0);
  const slotWidth = barWidth ? (barWidth - PAD * 2) / slots.length : undefined;

  const activeName = state.routes[state.index]?.name;
  const x = useSharedValue(0);
  const placed = useRef(false);
  const frame = activeName ? frames[activeName] : undefined;
  useEffect(() => {
    if (!frame || !barWidth) return;
    let target = frame.x + (frame.width - INDICATOR) / 2;
    // Right-to-left: `left: 0` turns into the right edge, but frames and translateX stay physical.
    if (I18nManager.isRTL) target -= barWidth - INDICATOR;
    // First time: jump straight to the active tab. After that: slide.
    x.value = placed.current ? withTiming(target, { duration: 260, easing: Easing.out(Easing.cubic) }) : target;
    placed.current = true;
  }, [frame, x, barWidth]);
  const indicator = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));

  // Hidden while typing so it never sits on top of the keyboard.
  const [keyboardOpen, setKeyboardOpen] = useState(() => Keyboard.isVisible());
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
      onLayout={(e) => setBarWidth(e.nativeEvent.layout.width)}
      style={[
        styles.bar,
        { backgroundColor: theme.card, borderTopColor: theme.line, paddingBottom: Math.max(bottomInset, 8) },
      ]}
    >
      {frame && <Animated.View style={[styles.indicator, { backgroundColor: theme.text }, indicator]} />}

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
              accessibilityLabel={s.add}
              style={({ pressed }) => [
                styles.slot,
                styles.addSlot,
                { width: slotWidth, transform: [{ scale: pressed ? 0.92 : 1 }] },
              ]}
            >
              <View style={[styles.add, { backgroundColor: theme.text, shadowColor: theme.text }]}>
                <Plus color={theme.background} size={22} strokeWidth={2.6} />
              </View>
            </Pressable>
          );
        }

        const route = state.routes.find((r) => r.name === name);
        if (!route) return <View key={name} style={[styles.slot, { width: slotWidth }]} />;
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
            onLayout={(e) => {
              const { x: fx, width: fw } = e.nativeEvent.layout;
              setFrames((f) => (f[name]?.x === fx && f[name]?.width === fw ? f : { ...f, [name]: { x: fx, width: fw } }));
            }}
            style={({ pressed }) => [styles.slot, { width: slotWidth, opacity: pressed ? 0.6 : 1 }]}
          >
            <View style={styles.icon}>
              <Icon color={color} size={22} strokeWidth={focused ? 2.2 : 1.7} />
            </View>
            <Text
              style={[styles.label, { color, fontFamily: focused ? fonts.bold : fonts.medium }]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.85}
            >
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', borderTopWidth: 1, paddingTop: 7, paddingHorizontal: PAD },
  indicator: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: INDICATOR,
    height: 2,
    borderBottomLeftRadius: 2,
    borderBottomRightRadius: 2,
  },
  // Every tab has the same shape (26 icon box, 2 gap, 14 label = 42 high), so icons share one line
  // and labels another; the "+" is exactly that height, so it lines up with both.
  slot: { alignItems: 'center', justifyContent: 'flex-start', gap: 2, paddingHorizontal: 2 },
  icon: { width: 26, height: 26, alignItems: 'center', justifyContent: 'center' },
  label: { alignSelf: 'stretch', fontSize: 11, lineHeight: 14, textAlign: 'center' },
  addSlot: { justifyContent: 'center' },
  add: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 6,
    shadowOpacity: 0.25,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
  },
});
