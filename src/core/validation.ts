import { defineStrings } from '../i18n/lang';
import { parseAmount } from './money';

const s = defineStrings({
  en: {
    identifier: 'Use the last 4 card digits or an 11-digit wallet number',
    wholePercents: 'Use whole numbers from 0 to 100',
    percentTotal: (total: number) => `The percentages add up to ${total}%, not 100%`,
    numbersOnly: 'Numbers only, like 150 or 99.50',
    twoDecimals: 'At most 2 digits after the point',
    moreThanZero: 'Must be more than 0',
    tooBig: 'That looks too big (max 1,000,000 EGP)',
    required: (field: string) => `${field} is required`,
    tooLong: (field: string, max: number) => `${field} is too long (max ${max})`,
  },
  ar: {
    identifier: 'اكتب آخر 4 أرقام من البطاقة أو رقم محفظة من 11 رقمًا',
    wholePercents: 'استخدم أرقامًا صحيحة من 0 إلى 100',
    percentTotal: (total: number) => `مجموع النسب ${total}٪ وليس 100٪`,
    numbersOnly: 'أرقام فقط، مثل 150 أو 99.50',
    twoDecimals: 'رقمان على الأكثر بعد العلامة العشرية',
    moreThanZero: 'يجب أن يكون أكبر من 0',
    tooBig: 'المبلغ كبير جدًا (الحد 1,000,000 ج.م)',
    required: (field: string) => `يجب إدخال ${field}`,
    tooLong: (field: string, max: number) => `${field}: الحد الأقصى ${max} حرفًا`,
  },
});

const toAsciiDigits = (s: string) => s.replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 0x0660));

/** A source is found in messages by its card's last 4 digits or its wallet number (01XXXXXXXXX). */
export function checkIdentifier(input: string): { ok: true; value: string } | { ok: false; error: string } {
  const digits = toAsciiDigits(input).replace(/\D/g, '');
  if (digits.length === 4) return { ok: true, value: digits };
  const local = digits.startsWith('20') && digits.length === 12 ? `0${digits.slice(2)}` : digits;
  if (/^01\d{9}$/.test(local)) return { ok: true, value: local };
  return { ok: false, error: s.identifier };
}

/** Null when valid, otherwise a message to show. */
export function checkPercents(percents: Record<string, number>): string | null {
  const values = Object.values(percents);
  if (values.some((p) => !Number.isInteger(p) || p < 0 || p > 100)) return s.wholePercents;
  const total = values.reduce((a, b) => a + b, 0);
  return total === 100 ? null : s.percentTotal(total);
}

const MAX_AMOUNT = 1_000_000_00; // piasters

/**
 * Explains a bad amount. `error: null` means "empty, nothing to say yet" so a
 * form doesn't shout at the user before they've typed anything.
 */
export function checkAmount(input: string): { ok: true; value: number } | { ok: false; error: string | null } {
  const text = toAsciiDigits(input).replace(/٫/g, '.').replace(/[,\s]/g, '');
  if (text === '') return { ok: false, error: null };
  if (!/^\d+(\.\d+)?$/.test(text)) return { ok: false, error: s.numbersOnly };
  if (/\.\d{3,}$/.test(text)) return { ok: false, error: s.twoDecimals };
  const value = parseAmount(text);
  if (value === null) return { ok: false, error: s.moreThanZero };
  if (value > MAX_AMOUNT) return { ok: false, error: s.tooBig };
  return { ok: true, value };
}

export function checkName(
  input: string,
  field: string,
  { optional = false, max = 40 }: { optional?: boolean; max?: number } = {},
): { ok: true; value: string | null } | { ok: false; error: string } {
  const value = input.trim();
  if (!value) return optional ? { ok: true, value: null } : { ok: false, error: s.required(field) };
  if (value.length > max) return { ok: false, error: s.tooLong(field, max) };
  return { ok: true, value };
}
