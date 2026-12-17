import { daysUntil } from './subscriptions';

/** "Today", "Tomorrow", "In 5 days", "2 days late"; late ones are a warning. */
export function dueLabel(dueOn: string, today: string): { text: string; late: boolean } {
  const days = daysUntil(dueOn, today);
  if (days === 0) return { text: 'Today', late: false };
  if (days === 1) return { text: 'Tomorrow', late: false };
  if (days > 1) return { text: `In ${days} days`, late: false };
  return { text: days === -1 ? '1 day late' : `${-days} days late`, late: true };
}
