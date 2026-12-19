import { isArabic } from '../i18n/lang';

/** 1 → "1st", 22 → "22nd", 13 → "13th". In Arabic, just the number ("يوم 22" reads naturally). */
export function ordinal(day: number): string {
  if (isArabic) return String(day);
  const teen = day % 100 >= 11 && day % 100 <= 13;
  const suffix = teen ? 'th' : (({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[day % 10] ?? 'th');
  return `${day}${suffix}`;
}

/** A 12-hour picker's parts: hour 1–12, minute 0–59, and whether it's PM. */
export type ClockParts = { hour: number; minute: number; pm: boolean };

export function splitTime(minutesOfDay: number): ClockParts {
  const h = Math.floor(minutesOfDay / 60);
  return { hour: h % 12 === 0 ? 12 : h % 12, minute: minutesOfDay % 60, pm: h >= 12 };
}

export function joinTime({ hour, minute, pm }: ClockParts): number {
  return ((hour % 12) + (pm ? 12 : 0)) * 60 + minute;
}

/** Minutes since midnight → "9:00 AM". */
export function formatTime(minutesOfDay: number): string {
  const { hour, minute, pm } = splitTime(minutesOfDay);
  const half = isArabic ? (pm ? 'م' : 'ص') : pm ? 'PM' : 'AM';
  return `${hour}:${String(minute).padStart(2, '0')} ${half}`;
}

// Egypt names months the Gregorian way: يناير … ديسمبر.
const AR_MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
const EN_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS = isArabic ? AR_MONTHS : EN_MONTHS;
export const monthName = (month: number) =>
  isArabic ? AR_MONTHS[month - 1] : [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
  ][month - 1];

/** "2027-01-05" → "5 Jan 2027". */
export function formatDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

/** Days of a month laid out in weeks starting Saturday; blanks are null. Length is a multiple of 7. */
export function monthGrid(year: number, month: number): (number | null)[] {
  const first = new Date(year, month - 1, 1).getDay(); // 0 = Sunday … 6 = Saturday
  const lead = (first + 1) % 7; // Saturday-first
  const days = new Date(year, month, 0).getDate();
  const cells: (number | null)[] = [...Array(lead).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(null);
  return cells;
}
