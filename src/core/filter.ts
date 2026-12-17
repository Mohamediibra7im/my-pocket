export type MovementKind = 'all' | 'spending' | 'income' | 'moved';

type Movement = {
  kind: 'salary' | 'extra' | 'spend' | 'transfer';
  account_key: string | null;
  merchant: string | null;
};

/** Activity search: text in the place/name (any case), a kind, and optionally one account. */
export function filterMovements<T extends Movement>(
  items: T[],
  { query = '', kind = 'all', account = null }: { query?: string; kind?: MovementKind; account?: string | null },
  titleOf: (t: T) => string,
): T[] {
  const q = query.trim().toLowerCase();
  return items.filter((t) => {
    if (kind === 'spending' && t.kind !== 'spend') return false;
    if (kind === 'income' && t.kind !== 'salary' && t.kind !== 'extra') return false;
    if (kind === 'moved' && t.kind !== 'transfer') return false;
    if (account && t.account_key !== account) return false;
    return !q || titleOf(t).toLowerCase().includes(q);
  });
}
