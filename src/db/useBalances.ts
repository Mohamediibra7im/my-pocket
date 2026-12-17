import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { potTarget } from '../core/subscriptions';
import {
  getBalances,
  getCycleStart,
  getPot,
  getRecent,
  getSubscriptions,
  type AccountBalance,
  type RecentTransaction,
} from './repo';

/** Balances for the current cycle and the latest movements. Reloads when the screen gets focus. */
export function useBalances() {
  const db = useSQLiteContext();
  const [state, setState] = useState<{
    balances: AccountBalance[];
    cycleStart: number | null;
    recent: RecentTransaction[];
    pot: { saved: number; target: number };
  } | null>(null);

  const reload = useCallback(async () => {
    const [balances, cycleStart, recent, pot, subs] = await Promise.all([
      getBalances(db),
      getCycleStart(db),
      getRecent(db),
      getPot(db),
      getSubscriptions(db),
    ]);
    setState({ balances, cycleStart, recent, pot: { saved: pot.saved, target: potTarget(subs) } });
  }, [db]);

  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload]),
  );

  return { ...state, reload };
}
