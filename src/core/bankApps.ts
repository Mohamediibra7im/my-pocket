// Which of the phone's apps are your banks' own. Only their notifications are ever read.
import { matchBank } from './banks';

export type PhoneApp = { id: string; label: string };
type Card = { name: string; identifier: string };

// Words that say what a card or an app is, not whose it is.
const general = new Set(
  (
    'the my app bank banks banking card cards wallet pay payment payments cash money mobile online account visa mastercard ' +
    'meeza debit credit prepaid virtual main second old new egypt business ' +
    'بنك البنك مصرف بطاقة بطاقتي كارت محفظة محفظتي حساب حسابي فيزا ماستركارد ميزة مصر'
  ).split(' '),
);
const ownWords = (text: string) =>
  text
    .toLowerCase()
    .split(/[^a-z0-9\u0600-\u06FF]+/)
    .filter((word) => word.length > 1 && !general.has(word));

/**
 * The cards an app's notifications can be about: the same bank by name, or, for a bank we don't
 * know, a card carrying the app's whole name ("Klivvr" and "Klivvr card"). A mobile wallet doesn't
 * match its network's app: that one also announces airtime and bundles, and the wallet texts every payment.
 */
export function cardsOfApp<T extends Card>(label: string, cards: T[]): T[] {
  const bank = matchBank(label);
  const words = ownWords(label);
  return cards.filter((card) => {
    const cardBank = matchBank(card.name);
    if (bank || cardBank) return bank === cardBank;
    if (card.identifier.replace(/\D/g, '').length >= 10) return false;
    const name = ownWords(card.name);
    return words.length > 0 && words.every((word) => name.includes(word));
  });
}

export const appsForCards = (apps: PhoneApp[], cards: Card[]) => apps.filter((app) => cardsOfApp(app.label, cards).length > 0);
