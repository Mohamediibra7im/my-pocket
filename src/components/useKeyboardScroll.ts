import { useEffect, useRef, useState, type ComponentRef } from 'react';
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

/**
 * Keeps the field you're typing in visible above the keyboard on a scrolling page.
 * Spread `scrollProps` on the ScrollView, pass `onFocus` to its TextInputs, and end the
 * ScrollView's content with a View `space` high.
 */
export function useKeyboardScroll() {
  const ref = useRef<ComponentRef<typeof ScrollView>>(null);
  const offset = useRef(0);
  const keyboardHeight = useRef<number | null>(null);
  // Android may draw the keyboard over the page instead of shrinking it: room to scroll past it.
  const [space, setSpace] = useState(0);

  // Measured after the layout settles (the tab bar hides, the window shrinks), against the bottom of
  // the visible scroll area and the keyboard's top, whichever is higher on screen.
  const reveal = () => {
    const input = TextInput.State.currentlyFocusedInput();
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
      setSpace(e.endCoordinates.height);
      setTimeout(reveal, 300);
    });
    const hidden = Keyboard.addListener('keyboardDidHide', () => {
      keyboardHeight.current = null;
      setSpace(0);
    });
    return () => {
      shown.remove();
      hidden.remove();
    };
  }, []);

  return {
    space,
    scrollProps: {
      ref,
      scrollEventThrottle: 16,
      onScroll: (e: NativeSyntheticEvent<NativeScrollEvent>) => {
        offset.current = e.nativeEvent.contentOffset.y;
      },
    },
    // Moving between fields while the keyboard stays open: wait for the layout, then check.
    onFocus: () => setTimeout(reveal, 300),
  };
}
