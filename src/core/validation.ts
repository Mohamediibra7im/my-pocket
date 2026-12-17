import type { ExtraKey } from './budget';

const toAsciiDigits = (s: string) => s.replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 0x0660));

/** A source is found in messages by its card's last 4 digits or its wallet number (01XXXXXXXXX). */
export function checkIdentifier(input: string): { ok: true; value: string } | { ok: false; error: string } {
  const digits = toAsciiDigits(input).replace(/\D/g, '');
  if (digits.length === 4) return { ok: true, value: digits };
  const local = digits.startsWith('20') && digits.length === 12 ? `0${digits.slice(2)}` : digits;
  if (/^01\d{9}$/.test(local)) return { ok: true, value: local };
  return { ok: false, error: 'Use the last 4 card digits or an 11-digit wallet number' };
}

/** Null when valid, otherwise a message to show. */
export function checkPercents(percents: Record<ExtraKey, number>): string | null {
  const values = Object.values(percents);
  if (values.some((p) => !Number.isInteger(p) || p < 0 || p > 100)) return 'Use whole numbers from 0 to 100';
  const total = values.reduce((a, b) => a + b, 0);
  return total === 100 ? null : `The percentages add up to ${total}%, not 100%`;
}
