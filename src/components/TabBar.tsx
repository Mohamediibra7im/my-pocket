import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import type { BottomTabBarProps } from 'expo-router/tabs';
import { House, List, Plus, Repeat, Settings, type LucideIcon } from 'lucide-react-native';
import { useEffect } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { fonts, useTheme } from '../theme';

const tabs: Record<string, { label: string; Icon: LucideIcon }> = {
  index: { label: 'Home', Icon: House },
  activity: { label: 'Activity', Icon: List },
  subscriptions: { label: 'Subs', Icon: Repeat },
  settings: { label: 'Settings', Icon: Settings },
};

const spring = { damping: 16, stiffness: 200 };

function TabItem({
  label,
  Icon,
  focused,
  onPress,
}: {
  label: string;
  Icon: LucideIcon;
  focused: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  const active = useSharedValue(focused ? 1 : 0);
  useEffect(() => {
    active.value = withSpring(focused ? 1 : 0, spring);
  }, [focused, active]);

  // A soft pill grows behind the active tab.
  const pill = useAnimatedStyle(() => ({ opacity: active.value, transform: [{ scaleX: 0.6 + 0.4 * active.value }] }));
  const icon = useAnimatedStyle(() => ({ transform: [{ scale: 1 + 0.06 * active.value }] }));
  const color = focused ? theme.text : theme.muted;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="tab"
      accessibilityState={{ selected: focused }}
      accessibilityLabel={label}
      style={styles.item}
    >
      <Animated.View style={[styles.pill, { backgroundColor: theme.line }, pill]} />
      <Animated.View style={icon}>
        <Icon color={color} size={21} strokeWidth={focused ? 2.1 : 1.75} />
      </Animated.View>
      <Text style={[styles.label, { color }]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

/** A floating bar: four tabs and a round "+" in the middle, all on one centred row. */
export function TabBar({ state, navigateToTab }: BottomTabBarProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();

  const items = state.routes
    .map((route, index) => ({ route, index, tab: tabs[route.name] }))
    .filter((r) => r.tab);

  const render = (r: (typeof items)[number]) => {
    const focused = state.index === r.index;
    return (
      <TabItem
        key={r.route.key}
        label={r.tab.label}
        Icon={r.tab.Icon}
        focused={focused}
        onPress={() => {
          if (focused) return;
          if (Platform.OS !== 'web') Haptics.selectionAsync();
          navigateToTab(r.route.key);
        }}
      />
    );
  };

  return (
    <View style={[styles.outer, { backgroundColor: theme.background, paddingBottom: Math.max(insets.bottom, 12) }]}>
      <View style={[styles.bar, { backgroundColor: theme.card, borderColor: theme.line }]}>
        {items.slice(0, 2).map(render)}
        <View style={styles.item}>
          <Pressable
            onPress={() => {
              if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
              router.push('/add');
            }}
            accessibilityRole="button"
            accessibilityLabel="Add spending"
            style={({ pressed }) => [
              styles.add,
              { backgroundColor: theme.text, transform: [{ scale: pressed ? 0.9 : 1 }] },
            ]}
          >
            <Plus color={theme.background} size={22} strokeWidth={2.5} />
          </Pressable>
        </View>
        {items.slice(2).map(render)}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  outer: { paddingHorizontal: 14, paddingTop: 6 },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 64,
    borderRadius: 32,
    borderWidth: 1,
    paddingHorizontal: 6,
    shadowColor: '#000',
    shadowOpacity: 0.35,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 10,
  },
  item: { flex: 1, height: 52, alignItems: 'center', justifyContent: 'center', gap: 2 },
  pill: { position: 'absolute', top: 0, bottom: 0, left: 4, right: 4, borderRadius: 26 },
  label: { fontFamily: fonts.medium, fontSize: 10.5, lineHeight: 14 },
  add: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
});
