import { formatEgp } from './money';

/** Savings not yet set aside for any goal. */
export function freeSavings(savingsTotal: number, goals: { saved: number }[]): number {
  return Math.max(0, savingsTotal - goals.reduce((sum, g) => sum + g.saved, 0));
}

/** Adding to a goal: never more than is free in Savings, never past the goal. */
export function checkAddToGoal(amount: number, goal: { saved: number; target: number }, free: number): string | null {
  if (amount > free)
    return free === 0 ? 'Nothing free in Savings yet' : `Only ${formatEgp(free)} EGP is free in Savings`;
  if (goal.saved + amount > goal.target)
    return `That's more than the goal needs (${formatEgp(goal.target - goal.saved)} EGP left)`;
  return null;
}
