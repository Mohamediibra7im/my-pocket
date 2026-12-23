import { sourceIconKey } from './banks';
import { isInstapay } from './parser';
import { matchService } from './services';
import { defineStrings } from '../i18n/lang';

const s = defineStrings({
  en: {
    walletIn: 'Money into your wallet',
    instapayIn: 'InstaPay received',
    moneyIn: 'Money in',
    walletOut: 'Wallet transfer',
    instapayOut: 'InstaPay transfer',
    card: 'Card payment',
  },
  ar: {
    walletIn: 'أموال دخلت محفظتك',
    instapayIn: 'استلام InstaPay',
    moneyIn: 'أموال واردة',
    walletOut: 'تحويل من المحفظة',
    instapayOut: 'تحويل InstaPay',
    card: 'دفع بالبطاقة',
  },
});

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
  const instapay = isInstapay(item.raw_text);
  const merchant = item.merchant && !/^ipn$/i.test(item.merchant.trim()) ? item.merchant.trim() : null;
  const kind: ReviewKind = item.kind === 'extra' ? 'in' : wallet ? 'wallet' : instapay ? 'instapay' : 'card';
  const title =
    merchant ??
    (item.kind === 'extra'
      ? wallet
        ? s.walletIn
        : instapay
          ? s.instapayIn
          : s.moneyIn
      : wallet
        ? s.walletOut
        : instapay
          ? s.instapayOut
          : s.card);
  // A known place's brand, else the card's bank or the wallet's network.
  const iconKey = (merchant && matchService(merchant)) || sourceIconKey(sourceName, identifier);
  return { title, kind, iconKey };
}
