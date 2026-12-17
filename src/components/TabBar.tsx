import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import type { BottomTabBarProps } from 'expo-router/tabs';
import { House, List, Plus, Repeat, Settings, type LucideIcon } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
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
  useEffect(() => {
    const i = slots.indexOf(activeName as (typeof slots)[number]);
    if (width && i >= 0) {
      x.value = withSpring(i * slotWidth + (slotWidth - INDICATOR) / 2, { damping: 18, stiffness: 220 });
    }
  }, [activeName, width, slotWidth, x]);
  const indicator = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));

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
            <View key="add" style={styles.slot}>
              <Pressable
                onPress={() => {
                  if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                  router.push('/add');
                }}
                accessibilityRole="button"
                accessibilityLabel="Add spending"
                style={({ pressed }) => [
                  styles.add,
                  { backgroundColor: theme.text, transform: [{ scale: pressed ? 0.92 : 1 }] },
                ]}
              >
                <Plus color={theme.background} size={22} strokeWidth={2.5} />
              </Pressable>
            </View>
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
            <Icon color={color} size={22} strokeWidth={focused ? 2.2 : 1.7} />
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
  bar: { flexDirection: 'row', borderTopWidth: 1, paddingTop: 10 },
  indicator: { position: 'absolute', top: -1, left: 0, width: INDICATOR, height: 2, borderRadius: 1 },
  slot: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 4, minHeight: 48 },
  label: { fontSize: 11, lineHeight: 15 },
  add: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
});
