// One set of motions for the whole app: short, calm, no bounce.
// Every screen uses these instead of its own durations, so everything moves the same way.
//
// Appearing uses <Appear>, which only animates opacity and a small upward move with shared
// values. It never touches layout, so nothing can overlap while a page is still loading.
// (Reanimated's entering/exiting layout animations misplace items in the web preview, so the
// list animations below run on phones only.)
import { createContext, useContext, useEffect, type ReactNode } from 'react';
import { Platform, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  FadeIn,
  FadeOut,
  LinearTransition,
  SlideInDown,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';

const STEP = 40; // ms between items in a list
const MAX_STAGGER = 8; // later items don't wait longer than this many steps
const native = Platform.OS !== 'web';

/** True where content swaps in place (Spending / Income): blocks show at once instead of rising in. */
export const Still = createContext(false);

/** A block that fades in while rising 10px. `index` staggers items in a list. */
export function Appear({
  index = 0,
  style,
  children,
  exiting,
  layout,
}: {
  index?: number;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
  exiting?: typeof exit;
  layout?: typeof reflow;
}) {
  const still = useContext(Still);
  const progress = useSharedValue(still ? 1 : 0);
  useEffect(() => {
    progress.value = withDelay(Math.min(index, MAX_STAGGER) * STEP, withTiming(1, { duration: 260 }));
  }, [index, progress]);
  const animated = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ translateY: (1 - progress.value) * 10 }],
  }));
  return (
    <Animated.View style={[style, animated]} exiting={exiting} layout={layout}>
      {children}
    </Animated.View>
  );
}

/** Text or values that change in place (donut centre, picker preview). */
export const swap = FadeIn.duration(160);

/** Something leaving a list (phones only). */
export const exit = native ? FadeOut.duration(150) : undefined;

/** Neighbours sliding into a gap when an item is added or removed (phones only). */
export const reflow = native ? LinearTransition.duration(220) : undefined;

/** Bottom sheets (pickers) coming up. */
export const sheetIn = SlideInDown.duration(280);
