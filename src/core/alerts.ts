import type { AccountKey } from './budget';

export type Alert = { key: AccountKey; level: 'danger' | 'warning'; left: number; allocated: number };

// Family and Savings move in one go (a transfer or the whole amount), so "low" means nothing there.
// Every other account is watched, the ones you added too.
const unwatched: AccountKey[] = ['family', 'savings'];

// Overspent with nothing given to it: the worst there is.
const share = (a: Alert) => (a.allocated > 0 ? a.left / a.allocated : -Number.MAX_VALUE);

/** Accounts that are overspent (danger) or have less than a tenth of their money left (warning). */
export function lowAccounts(balances: { key: AccountKey; left: number; allocated: number }[]): Alert[] {
  return balances
    .filter((b) => !unwatched.includes(b.key) && (b.allocated > 0 || b.left < 0))
    .flatMap((b): Alert[] =>
      b.left < 0 ? [{ ...b, level: 'danger' }] : b.left < b.allocated * 0.1 ? [{ ...b, level: 'warning' }] : [],
    )
    .sort((a, b) =>
      a.level === b.level ? share(a) - share(b) : a.level === 'danger' ? -1 : 1,
    );
}
