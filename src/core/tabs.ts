/** The tab bar's pages in order. The "+" in the middle opens a page of its own, so swiping skips it. */
export const tabPaths = ['/', '/activity', '/subscriptions', '/settings'] as const;
export type TabPath = (typeof tabPaths)[number];

const ENOUGH = 50;

/** The page a sideways swipe of `dx` points leads to; null at either end, or when it was too short. */
export function swipeTo(from: string, dx: number, rtl: boolean): TabPath | null {
  const at = tabPaths.indexOf(from as TabPath);
  if (at < 0 || Math.abs(dx) < ENOUGH) return null;
  // Dragging left brings in what's on the right: the next page, or in Arabic the one before.
  const step = dx < 0 !== rtl ? 1 : -1;
  return tabPaths[at + step] ?? null;
}
