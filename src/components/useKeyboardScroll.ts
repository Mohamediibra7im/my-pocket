import { useEffect, useRef, type ComponentRef } from 'react';
import {
  Dimensions,
  Keyboard,
  Platform,
  TextInput,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  ScrollView,
} from 'react-native';

const MARGIN = 24;

type Measurable = { measureInWindow: (cb: (x: number, y: number, w: number, h: number) => void) => void };

/**
 * Keeps the field you're typing in visible above the keyboard on a scrolling page.
 * Spread `scrollProps` on the ScrollView and pass `onFocus` to its TextInputs. Android draws the
 * keyboard over the page, so a page with no bottom button also ends with <KeyboardRoom />.
 */
export function useKeyboardScroll() {
  const ref = useRef<ComponentRef<typeof ScrollView>>(null);
  const offset = useRef(0);
  const keyboardHeight = useRef<number | null>(null);
  // The field being typed in, from its own focus event (TextInput.State isn't on every RN version).
  const focused = useRef<Measurable | null>(null);

  // Measured after the layout settles (the tab bar hides, the window shrinks), against the bottom of
  // the visible scroll area and the keyboard's top, whichever is higher on screen.
  const reveal = () => {
    const input =
      focused.current ??
      (TextInput as unknown as { State?: { currentlyFocusedInput?: () => Measurable | null } }).State
        ?.currentlyFocusedInput?.() ??
      null;
    const scroll = ref.current;
    if (!input || !scroll || keyboardHeight.current === null) return;
    scroll.measureInWindow((_sx, scrollTop, _sw, scrollHeight) => {
      const keyboardTop = Dimensions.get('window').height - (keyboardHeight.current ?? 0);
      const limit = Math.min(scrollTop + scrollHeight, keyboardTop) - MARGIN;
      input.measureInWindow((_x, top, _w, height) => {
        if (top + height > limit) scroll.scrollTo({ y: offset.current + top + height - limit, animated: true });
      });
    });
  };

  useEffect(() => {
    if (Platform.OS === 'web') return;
    const shown = Keyboard.addListener('keyboardDidShow', (e) => {
      keyboardHeight.current = e.endCoordinates.height;
      setTimeout(reveal, 300);
    });
    const hidden = Keyboard.addListener('keyboardDidHide', () => {
      keyboardHeight.current = null;
    });
    return () => {
      shown.remove();
      hidden.remove();
    };
  }, []);

  return {
    scrollProps: {
      ref,
      scrollEventThrottle: 16,
      onScroll: (e: NativeSyntheticEvent<NativeScrollEvent>) => {
        offset.current = e.nativeEvent.contentOffset.y;
      },
    },
    // Moving between fields while the keyboard stays open: wait for the layout, then check.
    onFocus: (e?: { currentTarget?: unknown; target?: unknown }) => {
      const field = (e?.currentTarget ?? e?.target) as Measurable | undefined;
      if (field && typeof field.measureInWindow === 'function') focused.current = field;
      setTimeout(reveal, 300);
    },
  };
}
