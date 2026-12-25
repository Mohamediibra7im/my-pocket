import { canAutoRecord, cardAccount, smsToItems, type SmsSource } from './smsImport';

const sources: SmsSource[] = [
  { id: 1, name: 'One', identifier: '3906', accounts: [] },
  { id: 2, name: 'Two', identifier: '6152', accounts: ['savings'] },
];

test('a card purchase becomes spending to review, from the place’s usual account', () => {
  const items = smsToItems(
    [{ body: 'تم خصم مبلغ 150.00 جنيه من البطاقة المنتهية بـ 3906 لدى CARREFOUR MAADI يوم 17/12', date: 1000 }],
    sources,
    { 'carrefour maadi': 'personal' },
  );
  expect(items).toEqual([
    {
      createdAt: 1000,
      kind: 'spend',
      amount: 15000,
      merchant: 'CARREFOUR MAADI',
      account: 'personal',
      sourceId: 1,
      app: false,
      sure: true,
      raw: 'تم خصم مبلغ 150.00 جنيه من البطاقة المنتهية بـ 3906 لدى CARREFOUR MAADI يوم 17/12',
    },
  ]);
});

test('without a known place, a savings card spends from Savings, others from Daily', () => {
  const [fromSavings] = smsToItems(
    [{ body: 'تم خصم مبلغ 300 جنيه من البطاقة المنتهية بـ 6152', date: 1 }],
    sources,
    {},
  );
  expect(fromSavings.account).toBe('savings');
  const [fromMain] = smsToItems([{ body: 'تم خصم مبلغ 300 جنيه من البطاقة المنتهية بـ 3906', date: 1 }], sources, {});
  expect(fromMain.account).toBe('daily');
});

test('money in is extra money with no account yet; unrelated messages are skipped', () => {
  const items = smsToItems(
    [
      { body: 'Your account **3906 has been credited with EGP 9,500.00 on 20/01.', date: 2 },
      { body: 'Your OTP is 3906. Do not share it.', date: 3 },
      { body: 'Hi, see you tomorrow', date: 4 },
      { body: null, date: 5 },
    ],
    sources,
    {},
  );
  expect(items).toHaveLength(1);
  expect(items[0]).toMatchObject({ kind: 'extra', amount: 950000, account: null });
});

test('spending with no usual place comes from the main account, once one is chosen', () => {
  const body = 'تم خصم مبلغ 300 جنيه من البطاقة المنتهية بـ 3906';
  expect(smsToItems([{ body, date: 1 }], sources, {}, 'personal')[0].account).toBe('personal');
  // The savings card still spends from Savings.
  expect(smsToItems([{ body: body.replace('3906', '6152'), date: 1 }], sources, {}, 'personal')[0].account).toBe('savings');
});

test('a message with an amount but no clear direction waits for review instead of being dropped', () => {
  const [item] = smsToItems([{ body: 'Card 3906: EGP 250.00 at CARREFOUR on 17/12', date: 1 }], sources, {});
  expect(item).toMatchObject({ kind: 'spend', amount: 25000, sure: false });
});

test('only clear, new spending records itself, and only with a main account', () => {
  const item = smsToItems([{ body: 'تم خصم مبلغ 300 جنيه من البطاقة المنتهية بـ 3906', date: 100 }], sources, {})[0];
  const on = { main: 'daily', autoFrom: 50 };
  expect(canAutoRecord(item, on)).toBe(true);
  expect(canAutoRecord(item, { ...on, main: null })).toBe(false);
  // Messages from before the main account was chosen may already be typed in by hand.
  expect(canAutoRecord(item, { ...on, autoFrom: 101 })).toBe(false);
  expect(canAutoRecord({ ...item, amount: null }, on)).toBe(false);
  expect(canAutoRecord({ ...item, sure: false }, on)).toBe(false);
  // Money in could be a salary, which starts a new month.
  expect(canAutoRecord({ ...item, kind: 'extra' }, on)).toBe(false);
});

test('which account a card pays from', () => {
  // Not linked: the place's usual account, then the main one.
  expect(cardAccount([], 'growth', 'daily')).toEqual({ account: 'growth', sure: true });
  expect(cardAccount([], null, 'daily')).toEqual({ account: 'daily', sure: true });
  // One account: always that one, whatever the place usually uses.
  expect(cardAccount(['personal'], 'daily', 'daily')).toEqual({ account: 'personal', sure: true });
  // Several: the usual or main account when it's one of them, otherwise ask.
  expect(cardAccount(['personal', 'growth'], 'growth', 'daily')).toEqual({ account: 'growth', sure: true });
  expect(cardAccount(['daily', 'personal'], 'savings', 'daily')).toEqual({ account: 'daily', sure: true });
  expect(cardAccount(['personal', 'growth'], 'savings', 'daily')).toEqual({ account: 'personal', sure: false });
});
