import { useFocusEffect } from 'expo-router';
import { useSQLiteContext, type SQLiteDatabase } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { weeklyAllowance } from '../core/budget';
import { cycleWeeks } from '../core/cycle';
import { potTarget, todayIso } from '../core/subscriptions';
import { sweepDate, sweepParts, type SweepKey } from '../core/sweep';
import {
  getBalances,
  getCycleStart,
  getPersonalSpent,
  getPot,
  getRecent,
  getSchedules,
  getSubscriptions,
  sweptThisCycle,
  type AccountBalance,
  type RecentTransaction,
} from './repo';
import { cycleDay, getPayType } from './flags';

export type Weekly = { allowance: number; perWeek: number; week: number; weeks: number; daysLeft: number };

export type HomeData = {
  balances: AccountBalance[];
  cycleStart: number | null;
  recent: RecentTransaction[];
  pot: { saved: number; target: number };
  weekly: Weekly | null;
  /** Leftovers ready to move to Savings, once the sweep day has come (null before it, or once done). */
  sweep: Record<SweepKey, number> | null;
};

/** Everything the home screen (and the home screen widget) shows for the current cycle. */
export async function getHomeData(db: SQLiteDatabase): Promise<HomeData> {
  const [balances, cycleStart, recent, pot, subs, schedules, personalSpent, swept, pay] = await Promise.all([
    getBalances(db),
    getCycleStart(db),
    getRecent(db),
    getPot(db),
    getSubscriptions(db),
    getSchedules(db),
    getPersonalSpent(db),
    sweptThisCycle(db),
    getPayType(),
  ]);
  const target = potTarget(subs);

  let weekly: Weekly | null = null;
  let sweep: Record<SweepKey, number> | null = null;
  if (cycleStart !== null) {
    const personal = balances.find((b) => b.key === 'personal')?.allocated ?? 0;
    const start = todayIso(new Date(cycleStart));
    const { week, weeks, daysLeftInWeek, nextSalary } = cycleWeeks({
      start,
      today: todayIso(),
      salaryDay: cycleDay(pay, schedules.salary.day),
    });
    weekly = {
      // Subscription payments come out of the pot, not the weekly money.
      perWeek: weeklyAllowance({ personal, subscriptionsTarget: target, weeks, week: 0, spent: 0 }),
      allowance: weeklyAllowance({
        personal,
        subscriptionsTarget: target,
        weeks,
        week,
        spent: personalSpent - pot.paid,
      }),
      week,
      weeks,
      daysLeft: daysLeftInWeek,
    };

    if (!swept && sweepDate(start, nextSalary, schedules.sweep.day) <= todayIso()) {
      const left = (key: SweepKey) => balances.find((b) => b.key === key)?.left ?? 0;
      sweep = sweepParts(
        { daily: left('daily'), personal: left('personal'), buffer: left('buffer') },
        pot.saved - pot.paid,
      );
    }
  }
  return { balances, cycleStart, recent, pot: { saved: pot.saved, target }, weekly, sweep };
}

/** The home screen's data, reloaded whenever the screen gets focus. */
export function useBalances() {
  const db = useSQLiteContext();
  const [state, setState] = useState<HomeData | null>(null);

  const reload = useCallback(async () => {
    setState(await getHomeData(db));
  }, [db]);

  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload]),
  );

  return { ...state, reload };
}
