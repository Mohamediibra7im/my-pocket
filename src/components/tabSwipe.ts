import { createContext } from 'react';
import type { usePanGesture } from 'react-native-gesture-handler';

/** The sideways swipe between tabs. A row that scrolls sideways itself blocks it (`block={swipe}`). */
export const TabSwipe = createContext<ReturnType<typeof usePanGesture> | undefined>(undefined);
