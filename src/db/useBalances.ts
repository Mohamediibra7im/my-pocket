import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { getBalances, getCycleStart, getRecent, type AccountBalance, type RecentTransaction } from './repo';

/** Balances for the current cycle and the latest movements. Reloads when the screen gets focus. */
export function useBalances() {
  const db = useSQLiteContext();
  const [state, setState] = useState<{
    balances: AccountBalance[];
    cycleStart: number | null;
    recent: RecentTransaction[];
  } | null>(null);

  const reload = useCallback(async () => {
    const [balances, cycleStart, recent] = await Promise.all([getBalances(db), getCycleStart(db), getRecent(db)]);
    setState({ balances, cycleStart, recent });
  }, [db]);

  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload]),
  );

  return { ...state, reload };
}
