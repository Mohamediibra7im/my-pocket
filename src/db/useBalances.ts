import { useSQLiteContext, type SQLiteDatabase } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { getBalances, getCycleStart, type AccountBalance } from './repo';
import { useLoad } from './changes';

export type HomeData = {
  balances: AccountBalance[];
  cycleStart: number | null;
};

/** What the home screen and the home screen widget show for the current cycle. */
export async function getHomeData(db: SQLiteDatabase): Promise<HomeData> {
  const [balances, cycleStart] = await Promise.all([getBalances(db), getCycleStart(db)]);
  return { balances, cycleStart };
}

/** The home screen's data, reloaded when it gets focus or a bank message changes it. */
export function useBalances(): Partial<HomeData> {
  const db = useSQLiteContext();
  const [state, setState] = useState<HomeData | null>(null);
  useLoad(
    useCallback(() => {
      getHomeData(db).then(setState);
    }, [db]),
  );
  return { ...state };
}
