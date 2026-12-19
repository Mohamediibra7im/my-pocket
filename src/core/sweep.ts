import type { BuiltInKey } from './budget';
import { daysUntil } from './subscriptions';

export type SweepKey = Extract<BuiltInKey, 'daily' | 'personal' | 'buffer'>;
const pad = (n: number) => String(n).padStart(2, '0');

/**
 * The sweep day that falls in this cycle: the last time `sweepDay` comes before the next salary.
 * Never before the cycle started.
 */
export function sweepDate(cycleStart: string, nextSalary: string, sweepDay: number): string {
  let [y, m] = nextSalary.split('-').map(Number);
  for (let i = 0; i < 2; i++) {
    const day = Math.min(sweepDay, new Date(y, m, 0).getDate());
    const date = `${y}-${pad(m)}-${pad(day)}`;
    if (daysUntil(nextSalary, date) > 0) return daysUntil(date, cycleStart) < 0 ? cycleStart : date;
    [y, m] = m === 1 ? [y - 1, 12] : [y, m - 1];
  }
  return cycleStart;
}

/**
 * What moves to Savings: whatever is left in Daily, Personal and Buffer. Growth keeps its money,
 * and the subscriptions pot (kept inside Personal) stays where it is.
 */
export function sweepParts(left: Record<SweepKey, number>, potHeld: number): Record<SweepKey, number> {
  return {
    daily: Math.max(0, left.daily),
    personal: Math.max(0, left.personal - Math.max(0, potHeld)),
    buffer: Math.max(0, left.buffer),
  };
}
