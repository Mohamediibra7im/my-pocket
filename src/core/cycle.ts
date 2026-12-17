import { daysUntil } from './subscriptions';

const pad = (n: number) => String(n).padStart(2, '0');

/**
 * Splits the cycle (this salary → the next one) into weeks.
 * The next salary is the usual salary day in the month after this salary arrived,
 * so an early or late salary still lines up with the normal pay date.
 * ponytail: a salary that arrives a whole month late gets a ~2-month cycle; fine until it happens.
 */
export function cycleWeeks({ start, today, salaryDay }: { start: string; today: string; salaryDay: number }) {
  const [y, m] = start.split('-').map(Number);
  const [ny, nm] = m === 12 ? [y + 1, 1] : [y, m + 1];
  const lastDay = new Date(ny, nm, 0).getDate();
  const nextSalary = `${ny}-${pad(nm)}-${pad(Math.min(salaryDay, lastDay))}`;

  const totalDays = daysUntil(nextSalary, start);
  const weeks = Math.ceil(totalDays / 7);
  const elapsed = Math.max(0, daysUntil(today, start));
  const week = Math.min(Math.floor(elapsed / 7), weeks - 1);
  const daysLeftInWeek = Math.max(1, Math.min(7 * (week + 1), totalDays) - elapsed);

  return { weeks, week, daysLeftInWeek, nextSalary };
}
