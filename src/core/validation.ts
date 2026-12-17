import type { ExtraKey } from './budget';
import { parseAmount } from './money';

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

const MAX_AMOUNT = 1_000_000_00; // piasters

/**
 * Explains a bad amount. `error: null` means "empty, nothing to say yet" so a
 * form doesn't shout at the user before they've typed anything.
 */
export function checkAmount(
  input: string,
): { ok: true; value: number } | { ok: false; error: string | null } {
  const text = toAsciiDigits(input).replace(/٫/g, '.').replace(/[,\s]/g, '');
  if (text === '') return { ok: false, error: null };
  if (!/^\d+(\.\d+)?$/.test(text)) return { ok: false, error: 'Numbers only, like 150 or 99.50' };
  if (/\.\d{3,}$/.test(text)) return { ok: false, error: 'At most 2 digits after the point' };
  const value = parseAmount(text);
  if (value === null) return { ok: false, error: 'Must be more than 0' };
  if (value > MAX_AMOUNT) return { ok: false, error: 'That looks too big (max 1,000,000 EGP)' };
  return { ok: true, value };
}

export function checkName(
  input: string,
  field: string,
  { optional = false, max = 40 }: { optional?: boolean; max?: number } = {},
): { ok: true; value: string | null } | { ok: false; error: string } {
  const value = input.trim();
  if (!value) return optional ? { ok: true, value: null } : { ok: false, error: `${field} is required` };
  if (value.length > max) return { ok: false, error: `${field} is too long (max ${max})` };
  return { ok: true, value };
}
