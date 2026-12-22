import type { AccountKey } from './budget';
import { parseMessage } from './parser';

/** `accounts`: the ones this card or wallet pays from; none means whatever fits (usual place, then main). */
export type SmsSource = { id: number; identifier: string; accounts: AccountKey[] };

export type ImportItem = {
  createdAt: number;
  kind: 'spend' | 'extra';
  amount: number | null;
  merchant: string | null;
  account: AccountKey | null;
  sourceId: number;
  /** False when it's not clear whether money went out, or from which account: it can only be reviewed. */
  sure: boolean;
  raw: string;
};

const placeKey = (merchant: string) => merchant.trim().replace(/\s+/g, ' ').toLowerCase();

/**
 * The account a payment comes from. A card with one account always uses it. A card with several uses
 * the place's usual account, or your main one, when it's one of them; otherwise only you know which
 * (`sure` is false). `usual`: the account you last used for this place.
 */
export function cardAccount(accounts: AccountKey[], usual: AccountKey | null | undefined, main: AccountKey) {
  if (accounts.length === 0) return { account: usual ?? main, sure: true };
  if (accounts.length === 1) return { account: accounts[0], sure: true };
  const known = [usual, main].find((key) => key && accounts.includes(key));
  return { account: known ?? accounts[0], sure: !!known };
}

/**
 * Bank and wallet messages that mention one of your cards or wallets, as items to review.
 * Money out becomes spending from the card's account (see cardAccount); money in becomes extra money
 * to record. With an amount but no clear direction it counts as
 * spending we're not sure of; with neither, the message is skipped.
 */
export function smsToItems(
  messages: { body: string | null; date: number; from?: string | null }[],
  sources: SmsSource[],
  placeRules: Record<string, AccountKey>,
  main: AccountKey = 'daily',
): ImportItem[] {
  const keys = sources.map((s) => ({ sourceId: s.id, identifier: s.identifier }));
  const items: ImportItem[] = [];
  for (const m of messages) {
    if (!m.body) continue;
    const parsed = parseMessage(m.body, keys, m.from ?? null);
    if (!parsed || (parsed.direction === null && parsed.amountPiasters === null)) continue;
    const moneyIn = parsed.direction === 'in';
    const source = sources.find((s) => s.id === parsed.sourceId)!;
    const usual = parsed.merchant ? placeRules[placeKey(parsed.merchant)] : null;
    const from = cardAccount(source.accounts, usual, main);
    items.push({
      createdAt: m.date,
      kind: moneyIn ? 'extra' : 'spend',
      amount: parsed.amountPiasters,
      merchant: parsed.merchant,
      account: moneyIn ? null : from.account,
      sourceId: source.id,
      sure: parsed.direction !== null && (moneyIn || from.sure),
      raw: m.body,
    });
  }
  return items;
}

/**
 * Whether a message is recorded without asking. Only clear spending, once you chose a main account,
 * and only messages newer than `autoFrom`: older ones may already be typed in by hand. Money in
 * always asks, because a message can't say whether it's your salary, which starts a new month.
 */
export function canAutoRecord(item: ImportItem, { main, autoFrom }: { main: AccountKey | null; autoFrom: number }) {
  return main !== null && item.kind === 'spend' && item.sure && !!item.amount && item.createdAt >= autoFrom;
}
