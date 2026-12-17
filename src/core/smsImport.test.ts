import { smsToItems, type SmsSource } from './smsImport';

const sources: SmsSource[] = [
  { id: 1, identifier: '4821', kind: 'main' },
  { id: 2, identifier: '7730', kind: 'savings' },
];

test('a card purchase becomes spending to review, from the place’s usual account', () => {
  const items = smsToItems(
    [{ body: 'تم خصم مبلغ 150.00 جنيه من البطاقة المنتهية بـ 4821 لدى CARREFOUR MAADI يوم 17/12', date: 1000 }],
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
      raw: 'تم خصم مبلغ 150.00 جنيه من البطاقة المنتهية بـ 4821 لدى CARREFOUR MAADI يوم 17/12',
    },
  ]);
});

test('without a known place, a savings card spends from Savings, others from Daily', () => {
  const [fromSavings] = smsToItems(
    [{ body: 'تم خصم مبلغ 300 جنيه من البطاقة المنتهية بـ 7730', date: 1 }],
    sources,
    {},
  );
  expect(fromSavings.account).toBe('savings');
  const [fromMain] = smsToItems([{ body: 'تم خصم مبلغ 300 جنيه من البطاقة المنتهية بـ 4821', date: 1 }], sources, {});
  expect(fromMain.account).toBe('daily');
});

test('money in is extra money with no account yet; unrelated messages are skipped', () => {
  const items = smsToItems(
    [
      { body: 'Your account **4821 has been credited with EGP 9,500.00 on 20/01.', date: 2 },
      { body: 'Your OTP is 4821. Do not share it.', date: 3 },
      { body: 'Hi, see you tomorrow', date: 4 },
      { body: null, date: 5 },
    ],
    sources,
    {},
  );
  expect(items).toHaveLength(1);
  expect(items[0]).toMatchObject({ kind: 'extra', amount: 950000, account: null });
});
