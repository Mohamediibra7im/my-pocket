import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { getBalances, getCycleStart, type AccountBalance } from './repo';

/** Balances for the current cycle. Call `reload` after a write. */
export function useBalances() {
  const db = useSQLiteContext();
  const [state, setState] = useState<{ balances: AccountBalance[]; cycleStart: number | null } | null>(null);

  const reload = useCallback(async () => {
    const [balances, cycleStart] = await Promise.all([getBalances(db), getCycleStart(db)]);
    setState({ balances, cycleStart });
  }, [db]);

  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload]),
  );

  return { ...state, reload };
}
