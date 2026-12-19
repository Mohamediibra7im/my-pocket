import { useEffect, useState } from 'react';
import { Keyboard } from 'react-native';
import { initialWindowMetrics, useSafeAreaInsets } from 'react-native-safe-area-context';

/**
 * Room to leave at the bottom of the screen. Android counts an open keyboard in the bottom inset
 * and only drops it a moment after the keyboard closes, which left a big empty band under bars and
 * buttons. While the keyboard is open this follows it; once it closes it's the navigation bar's
 * height straight away.
 */
const ABOVE_KEYBOARD = 12;

export function useBottomInset() {
  const insets = useSafeAreaInsets();
  // The keyboard's own height, from Android's keyboard events: the installed app doesn't count the
  // keyboard in the bottom inset the way Expo Go does, so the inset alone left buttons and fields
  // under it. A page can open with the keyboard already up (it stays up between pages).
  const [keyboard, setKeyboard] = useState(() => (Keyboard.isVisible() ? (Keyboard.metrics()?.height ?? 0) : 0));
  useEffect(() => {
    const shown = Keyboard.addListener('keyboardDidShow', (e) => setKeyboard(e.endCoordinates.height));
    const hidden = Keyboard.addListener('keyboardDidHide', () => setKeyboard(0));
    return () => {
      shown.remove();
      hidden.remove();
    };
  }, []);
  const navigationBar = initialWindowMetrics ? initialWindowMetrics.insets.bottom : insets.bottom;
  // Over the keyboard (whichever measure is bigger), with the same 12 of air a button has elsewhere.
  return keyboard > 0
    ? Math.max(insets.bottom, keyboard) + ABOVE_KEYBOARD
    : Math.min(insets.bottom, navigationBar);
}
