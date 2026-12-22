import { useFocusEffect } from 'expo-router';
import { useCallback } from 'react';

const listeners = new Set<() => void>();

/** Tells the screen you're looking at that data changed on its own (a bank message was read). */
export const dataChanged = () => listeners.forEach((reload) => reload());

/** Loads a screen's data when it gets focus, and again when data changes while it's showing. */
export function useLoad(load: () => void) {
  useFocusEffect(
    useCallback(() => {
      load();
      listeners.add(load);
      return () => {
        listeners.delete(load);
      };
    }, [load]),
  );
}
