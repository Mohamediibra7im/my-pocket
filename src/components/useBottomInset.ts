import { useEffect, useState } from 'react';
import { Keyboard } from 'react-native';
import { initialWindowMetrics, useSafeAreaInsets } from 'react-native-safe-area-context';

/**
 * Room to leave at the bottom of the screen. Android counts an open keyboard in the bottom inset
 * and only drops it a moment after the keyboard closes, which left a big empty band under bars and
 * buttons. While the keyboard is open this follows it; once it closes it's the navigation bar's
 * height straight away.
 */
export function useBottomInset() {
  const insets = useSafeAreaInsets();
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  useEffect(() => {
    const shown = Keyboard.addListener('keyboardDidShow', () => setKeyboardOpen(true));
    const hidden = Keyboard.addListener('keyboardDidHide', () => setKeyboardOpen(false));
    return () => {
      shown.remove();
      hidden.remove();
    };
  }, []);
  const navigationBar = initialWindowMetrics ? initialWindowMetrics.insets.bottom : insets.bottom;
  return keyboardOpen ? insets.bottom : Math.min(insets.bottom, navigationBar);
}
