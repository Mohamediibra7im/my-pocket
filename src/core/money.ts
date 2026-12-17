/** "150", "99.5", "1,250.75" or Arabic digits → piasters. Null if empty, zero or malformed. */
export function parseAmount(input: string): number | null {
  const text = input
    .replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 0x0660))
    .replace(/٫/g, '.')
    .replace(/[,٬\s]/g, '');
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(text);
  if (!match) return null;
  const piasters = Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'));
  return piasters > 0 ? piasters : null;
}

/** Piasters → "13,000" or "99.50" (decimals only when there are piasters). */
export function formatEgp(piasters: number): string {
  const pounds = piasters / 100;
  return pounds.toLocaleString('en-US', {
    minimumFractionDigits: piasters % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  });
}

/** An amount as you'd type it in a field: "150" or "85.50", no thousands commas. */
export const toInputAmount = (piasters: number): string =>
  piasters % 100 === 0 ? String(piasters / 100) : (piasters / 100).toFixed(2);
