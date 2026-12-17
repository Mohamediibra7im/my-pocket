export type DonutSegment<K extends string> = {
  key: K;
  value: number;
  /** Fractions of the circle, 0 → 1, clockwise from the top. */
  start: number;
  end: number;
  /** Whole percent; all segments add up to exactly 100 (largest remainder). */
  percent: number;
};

export function donutSegments<K extends string>(parts: { key: K; value: number }[]): DonutSegment<K>[] {
  const shown = parts.filter((p) => p.value > 0);
  const total = shown.reduce((sum, p) => sum + p.value, 0);
  if (total === 0) return [];

  const exact = shown.map((p) => (p.value / total) * 100);
  const percents = exact.map(Math.floor);
  const byRemainder = exact.map((e, i) => [e - Math.floor(e), i] as const).sort((a, b) => b[0] - a[0]);
  for (let n = 100 - percents.reduce((a, b) => a + b, 0), j = 0; n > 0; n--, j++) percents[byRemainder[j][1]]++;

  let at = 0;
  return shown.map((p, i) => {
    const start = at;
    at += p.value / total;
    return { key: p.key, value: p.value, start, end: i === shown.length - 1 ? 1 : at, percent: percents[i] };
  });
}
