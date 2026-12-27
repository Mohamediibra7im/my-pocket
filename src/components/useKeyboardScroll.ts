import { useCallback, useEffect, useRef, type ComponentRef } from 'react';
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
  // Where the keyboard's top edge is on screen, from the keyboard event itself.
  const keyboardTop = useRef<number | null>(Keyboard.isVisible() ? (Keyboard.metrics()?.screenY ?? null) : null);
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
    if (!input || !scroll || keyboardTop.current === null) return;
    scroll.measureInWindow((_sx, scrollTop, _sw, scrollHeight) => {
      const limit = Math.min(scrollTop + scrollHeight, keyboardTop.current ?? Infinity) - MARGIN;
      input.measureInWindow((_x, top, _w, height) => {
        if (top + height > limit) scroll.scrollTo({ y: offset.current + top + height - limit, animated: true });
      });
    });
  };

  useEffect(() => {
    if (Platform.OS === 'web') return;
    const shown = Keyboard.addListener('keyboardDidShow', (e) => {
      // screenY is the keyboard's top; fall back to the screen height minus its height.
      keyboardTop.current = e.endCoordinates.screenY || Dimensions.get('screen').height - e.endCoordinates.height;
      setTimeout(reveal, 300);
    });
    const hidden = Keyboard.addListener('keyboardDidHide', () => {
      keyboardTop.current = null;
    });
    return () => {
      shown.remove();
      hidden.remove();
    };
  }, []);

  // Give it to a form that opens inside a list: once it's laid out, all of it is on screen, or its top if it's too tall.
  const formRef = useCallback((form: Measurable | null) => {
    if (!form) return;
    setTimeout(() => {
      const scroll = ref.current;
      scroll?.measureInWindow((_sx, scrollTop, _sw, scrollHeight) => {
        form.measureInWindow((_x, top, _w, height) => {
          const above = top - scrollTop - MARGIN;
          const below = top + height + MARGIN - (scrollTop + scrollHeight);
          const move = above < 0 ? above : Math.min(above, below);
          if (above < 0 || move > 0) scroll.scrollTo({ y: Math.max(0, offset.current + move), animated: true });
        });
      });
    }, 300);
  }, []);

  return {
    formRef,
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
