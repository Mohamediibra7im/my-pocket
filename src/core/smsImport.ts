import { cardsOfApp } from './bankApps';
import type { AccountKey } from './budget';
import { parseMessage, transferLeg } from './parser';

/** `accounts`: the ones this card or wallet pays from; none means whatever fits (usual place, then main). */
export type SmsSource = { id: number; name: string; identifier: string; accounts: AccountKey[] };

/** An SMS, or (`app`) a notification a bank's own app showed: `from` is then the app's name. */
export type Message = { body: string | null; from?: string | null; app?: boolean };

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
  /** Read from a notification of the bank's app, not an SMS. */
  app: boolean;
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
 * Money out becomes spending from the card's account (see cardAccount), with the sender's fee inside
 * the amount when the bank's SMS leaves it out; money in becomes extra money to record. With an
 * amount but no clear direction it counts as spending we're not sure of; with neither, the message is skipped.
 */
export function smsToItems(
  messages: (Message & { date: number })[],
  sources: SmsSource[],
  placeRules: Record<string, AccountKey>,
  main: AccountKey = 'daily',
): ImportItem[] {
  const keys = sources.map((s) => ({ sourceId: s.id, identifier: s.identifier }));
  const items: ImportItem[] = [];
  for (const m of messages) {
    if (!m.body) continue;
    const appCards = m.app ? cardsOfApp(m.from ?? '', sources) : [];
    if (m.app && appCards.length === 0) continue; // Its card was removed or renamed.
    const parsed = parseMessage(
      m.body,
      keys,
      m.from ?? null,
      appCards.map((s) => ({ sourceId: s.id, identifier: s.identifier })),
    );
    if (!parsed || (parsed.direction === null && parsed.amountPiasters === null)) continue;
    const moneyIn = parsed.direction === 'in';
    const source = sources.find((s) => s.id === parsed.sourceId)!;
    const usual = parsed.merchant ? placeRules[placeKey(parsed.merchant)] : null;
    const from = cardAccount(source.accounts, usual, main);
    items.push({
      createdAt: m.date,
      kind: moneyIn ? 'extra' : 'spend',
      // An app's notification says what left the account, with the fee already inside (seen in Telda's, 26 December 2026).
      amount: parsed.amountPiasters === null ? null : parsed.amountPiasters + (m.app ? 0 : parsed.feePiasters),
      merchant: parsed.merchant,
      account: moneyIn ? null : from.account,
      sourceId: source.id,
      sure: parsed.direction !== null && !parsed.guessed && (moneyIn || from.sure),
      raw: m.body,
      app: m.app ?? false,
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

/** A bank message already saved, about one of your cards or wallets. */
export type Leg = { id: number; sourceId: number; createdAt: number; raw: string };

/** One side of a transfer that names no card of yours: its reference alone can show it's yours. The text isn't kept. */
export type Stray = { ref: string; amount: number; fee: number; direction: 'in' | 'out'; from: string | null };

export function strayLegs(messages: Message[], sources: SmsSource[]): Stray[] {
  const keys = sources.map((s) => ({ sourceId: s.id, identifier: s.identifier }));
  return messages.flatMap((m) => {
    const leg = m.body && !m.app && !parseMessage(m.body, keys, m.from ?? null) ? transferLeg(m.body) : null;
    return leg ? [{ ...leg, from: m.from ?? null }] : [];
  });
}

/** `fee`: what the sending side paid on top. `other`: who texted about the side that isn't a card of yours. */
export type OwnTransfer = { ref: string; amount: number; fee: number; out?: Leg; into?: Leg; other: string | null };

/**
 * Moves between two accounts of your own. Each bank texts you about its side: money out of one, the
 * same amount into another, with one reference. Both texts reaching your phone is what makes both
 * sides yours, even when one names an account number you never added. No money left you, so neither
 * side is spending or income. At least one side is a saved message.
 */
export function ownTransfers(rows: Leg[], strays: Stray[] = []): OwnTransfer[] {
  type Side = Omit<Stray, 'ref' | 'from'> & { row?: Leg; from?: string | null };
  const byRef = new Map<string, Side[]>();
  const put = (ref: string, side: Side) => byRef.set(ref, [...(byRef.get(ref) ?? []), side]);
  for (const row of rows) {
    const leg = transferLeg(row.raw);
    if (leg) put(leg.ref, { ...leg, row });
  }
  for (const stray of strays) put(stray.ref, stray);
  const moves: OwnTransfer[] = [];
  for (const [ref, sides] of byRef) {
    const out = sides.find((s) => s.direction === 'out');
    const into =
      out && sides.find((s) => s.direction === 'in' && s.amount === out.amount && (!s.row || s.row.sourceId !== out.row?.sourceId));
    if (!out || !into || (!out.row && !into.row)) continue;
    moves.push({ ref, amount: out.amount, fee: out.fee, out: out.row, into: into.row, other: (out.row ? into.from : out.from) ?? null });
  }
  return moves;
}
