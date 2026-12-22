import { parseMessage } from './parser';
import type { SmsSource } from './smsImport';

type PasteSource = SmsSource & { name: string };

export type PasteResult =
  | { kind: 'no-sources' }
  | { kind: 'no-match' }
  | { kind: 'income'; amount: number | null; merchant: string | null }
  | {
      kind: 'spend';
      amount: number | null;
      merchant: string | null;
      source: PasteSource;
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
    unsure: parsed.direction === null,
  };
}
