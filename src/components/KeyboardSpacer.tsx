import { useEffect } from 'react';
import { Keyboard, Platform } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

/**
 * Room at the end of a scrolling page for the keyboard (Android may draw it over the page),
 * so a field can scroll above it. It shrinks smoothly as the keyboard closes, so the page doesn't jump.
 */
export function KeyboardSpacer() {
  const height = useSharedValue(0);
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const shown = Keyboard.addListener('keyboardDidShow', (e) => {
      height.value = e.endCoordinates.height;
    });
    const hidden = Keyboard.addListener('keyboardDidHide', () => {
      height.value = withTiming(0, { duration: 220 });
    });
    return () => {
      shown.remove();
      hidden.remove();
    };
  }, [height]);
  const style = useAnimatedStyle(() => ({ height: height.value }));
  return <Animated.View style={style} />;
}
