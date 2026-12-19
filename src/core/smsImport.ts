import type { AccountKey } from './budget';
import { parseMessage } from './parser';

export type SmsSource = { id: number; identifier: string; kind: 'main' | 'savings' | 'buffer' | 'cash' };

export type ImportItem = {
  createdAt: number;
  kind: 'spend' | 'extra';
  amount: number | null;
  merchant: string | null;
  account: AccountKey | null;
  sourceId: number;
  raw: string;
};

const placeKey = (merchant: string) => merchant.trim().replace(/\s+/g, ' ').toLowerCase();

/**
 * Bank and wallet messages that mention one of your cards or wallets, as items to review.
 * Money out becomes spending from the place's usual account (or the card's own account, or Daily);
 * money in becomes extra money to record. Messages we can't tell in or out are skipped.
 */
export function smsToItems(
  messages: { body: string | null; date: number; from?: string | null }[],
  sources: SmsSource[],
  placeRules: Record<string, AccountKey>,
): ImportItem[] {
  const keys = sources.map((s) => ({ sourceId: s.id, identifier: s.identifier }));
  const items: ImportItem[] = [];
  for (const m of messages) {
    if (!m.body) continue;
    const parsed = parseMessage(m.body, keys, m.from ?? null);
    if (!parsed || parsed.direction === null) continue;
    const source = sources.find((s) => s.id === parsed.sourceId)!;
    const byCard = source.kind === 'savings' ? 'savings' : source.kind === 'buffer' ? 'buffer' : null;
    items.push({
      createdAt: m.date,
      kind: parsed.direction === 'out' ? 'spend' : 'extra',
      amount: parsed.amountPiasters,
      merchant: parsed.merchant,
      account:
        parsed.direction === 'out'
          ? (parsed.merchant && placeRules[placeKey(parsed.merchant)]) || byCard || 'daily'
          : null,
      sourceId: source.id,
      raw: m.body,
    });
  }
  return items;
}
