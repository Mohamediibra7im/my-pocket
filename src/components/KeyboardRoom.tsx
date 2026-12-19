import { useEffect, useState } from 'react';
import { Keyboard, Platform, View } from 'react-native';

/**
 * Room at the end of a scrolling page while the keyboard is open. Android draws the keyboard over
 * the page (the page doesn't shrink), so without it the last fields can't scroll above it. It goes
 * away the moment the keyboard closes, so no empty band is left behind.
 */
export function KeyboardRoom() {
  // The keyboard can already be up when the page opens.
  const [height, setHeight] = useState(() => (Keyboard.isVisible() ? (Keyboard.metrics()?.height ?? 0) : 0));
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const shown = Keyboard.addListener('keyboardDidShow', (e) => setHeight(e.endCoordinates.height));
    const hidden = Keyboard.addListener('keyboardDidHide', () => setHeight(0));
    return () => {
      shown.remove();
      hidden.remove();
    };
  }, []);
  return <View style={{ height }} />;
}
