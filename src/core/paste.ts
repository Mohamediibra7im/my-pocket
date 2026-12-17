import type { AccountKey } from './budget';
import { parseMessage } from './parser';

type PasteSource = { id: number; name: string; identifier: string; kind: 'main' | 'savings' | 'buffer' | 'cash' };

export type PasteResult =
  | { kind: 'no-sources' }
  | { kind: 'no-match' }
  | { kind: 'income'; amount: number | null; merchant: string | null }
  | {
      kind: 'spend';
      amount: number | null;
      merchant: string | null;
      source: PasteSource;
      /** A savings or buffer card spends from that account. */
      account: AccountKey | null;
      /** The message didn't say clearly whether money went out. */
      unsure: boolean;
    };

/** Reads a pasted bank SMS or notification against your cards and wallets. */
export function readBankMessage(text: string, sources: PasteSource[]): PasteResult {
  if (sources.length === 0) return { kind: 'no-sources' };
  const parsed = parseMessage(
    text,
    sources.map((s) => ({ sourceId: s.id, identifier: s.identifier })),
  );
  if (!parsed) return { kind: 'no-match' };
  if (parsed.direction === 'in') return { kind: 'income', amount: parsed.amountPiasters, merchant: parsed.merchant };
  const source = sources.find((s) => s.id === parsed.sourceId)!;
  return {
    kind: 'spend',
    amount: parsed.amountPiasters,
    merchant: parsed.merchant,
    source,
    account: source.kind === 'savings' ? 'savings' : source.kind === 'buffer' ? 'buffer' : null,
    unsure: parsed.direction === null,
  };
}
