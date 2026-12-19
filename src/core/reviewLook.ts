import { matchService } from './services';

export type ReviewKind = 'wallet' | 'instapay' | 'card' | 'in';

// A wallet number's prefix tells its network, which has a brand icon.
const walletBrands: Record<string, string> = { '010': 'vodafone', '011': 'etisalat', '012': 'orange' };

/**
 * How a bank or wallet message is shown in review: a title that says what it is, and its icon.
 * Never guessed from the title: a brand icon only when the place in the message is a known service,
 * or for a wallet, its network.
 */
export function reviewLook(
  item: { kind: 'spend' | 'extra'; merchant: string | null; raw_text: string | null },
  identifier: string | null,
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
  const iconKey = (merchant && matchService(merchant)) || (wallet ? (walletBrands[`0${digits.slice(-10, -8)}`] ?? null) : null);
  return { title, kind, iconKey };
}
