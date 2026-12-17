import Animated, { useAnimatedKeyboard, useAnimatedStyle } from 'react-native-reanimated';

/**
 * Room at the end of a scrolling page for the keyboard, following it frame by frame as it opens
 * and closes, so the page can scroll a field above it without a jump when it goes away.
 */
export function KeyboardSpacer() {
  const keyboard = useAnimatedKeyboard();
  const style = useAnimatedStyle(() => ({ height: keyboard.height.value }));
  return <Animated.View style={style} />;
}
