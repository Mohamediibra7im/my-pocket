import { sourceIconKey } from './banks';
import { matchService } from './services';

export type ReviewKind = 'wallet' | 'instapay' | 'card' | 'in';

/**
 * How a bank or wallet message is shown in review: a title that says what it is, and its icon.
 * Never guessed from the title: a brand icon only when the place in the message is a known service,
 * or for a wallet, its network.
 */
export function reviewLook(
  item: { kind: 'spend' | 'extra'; merchant: string | null; raw_text: string | null },
  identifier: string | null,
  sourceName: string | null = null,
): { title: string; kind: ReviewKind; iconKey: string | null } {
  const digits = identifier?.replace(/\D/g, '') ?? '';
  const wallet = digits.length >= 10;
  const instapay = /\bIPN\b|instapay|تحويل لحظي/i.test(item.raw_text ?? '');
  const merchant = item.merchant && !/^ipn$/i.test(item.merchant.trim()) ? item.merchant.trim() : null;
  const kind: ReviewKind = item.kind === 'extra' ? 'in' : wallet ? 'wallet' : instapay ? 'instapay' : 'card';
  const title =
    merchant ??
    (item.kind === 'extra'
      ? wallet
        ? 'Money into your wallet'
        : instapay
          ? 'InstaPay received'
          : 'Money in'
      : wallet
        ? 'Wallet transfer'
        : instapay
          ? 'InstaPay transfer'
          : 'Card payment');
  // A known place's brand, else the card's bank or the wallet's network.
  const iconKey = (merchant && matchService(merchant)) || sourceIconKey(sourceName, identifier);
  return { title, kind, iconKey };
}
