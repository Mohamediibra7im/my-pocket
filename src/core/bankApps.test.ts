import { appsForCards, cardsOfApp } from './bankApps';

const cards = [
  { id: 1, name: 'Telda Card', identifier: '4410' },
  { id: 2, name: 'بنك مصر', identifier: '6603' },
  { id: 3, name: 'Klivvr card', identifier: '9027' },
  { id: 4, name: 'Vodafone Wallet', identifier: '01000000000' },
  { id: 5, name: 'My card', identifier: '1111' },
];
const ids = (label: string, of = cards) => cardsOfApp(label, of).map((c) => c.id);

test('a bank app belongs to the cards named after that bank, in either language', () => {
  expect(ids('Telda')).toEqual([1]);
  expect(ids('Banque Misr')).toEqual([2]);
});

test('an app we have no entry for matches a card that carries its whole name', () => {
  expect(ids('Klivvr')).toEqual([3]);
  expect(ids('Klivvr Kids')).toEqual([]);
});

test('general words match nothing: wallets, chats and shops are never read', () => {
  for (const label of ['Google Wallet', 'My Card', 'Bank', 'WhatsApp', 'Messages', 'Gmail', 'DiDi', '']) expect(ids(label)).toEqual([]);
});

test("a mobile network's app isn't its wallet: it also announces airtime", () => {
  expect(ids('Ana Vodafone')).toEqual([]);
  expect(ids('Vodafone')).toEqual([]);
});

test('two cards at one bank both belong to its app', () => {
  const two = [
    { id: 1, name: 'QNB debit', identifier: '4410' },
    { id: 2, name: 'QNB credit', identifier: '6603' },
  ];
  expect(ids('QNB Egypt', two)).toEqual([1, 2]);
});

test('only the apps of your cards are read', () => {
  const apps = [
    { id: 'io.telda.app', label: 'Telda' },
    { id: 'com.whatsapp', label: 'WhatsApp' },
    { id: 'eg.cib', label: 'CIB Egypt' },
  ];
  expect(appsForCards(apps, cards)).toEqual([apps[0]]);
});
