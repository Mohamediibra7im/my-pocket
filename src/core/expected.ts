import { common, plural } from '../i18n/common';
import { defineStrings } from '../i18n/lang';
import { daysUntil } from './subscriptions';

const days = (n: number) =>
  plural(n, { one: 'day', many: 'days' }, { one: 'يوم', two: 'يومين', few: 'أيام', many: 'يومًا' });

const s = defineStrings({
  en: {
    in: (n: number) => `In ${days(n)}`,
    late: (n: number) => `${days(n)} late`,
  },
  ar: {
    in: (n: number) => `بعد ${days(n)}`,
    late: (n: number) => (n === 1 ? 'متأخر يومًا' : `متأخر ${days(n)}`),
  },
});

/** "Today", "Tomorrow", "In 5 days", "2 days late"; late ones are a warning. */
export function dueLabel(dueOn: string, today: string): { text: string; late: boolean } {
  const n = daysUntil(dueOn, today);
  if (n === 0) return { text: common.today, late: false };
  if (n === 1) return { text: common.tomorrow, late: false };
  if (n > 1) return { text: s.in(n), late: false };
  return { text: s.late(-n), late: true };
}
