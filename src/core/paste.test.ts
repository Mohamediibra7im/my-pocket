import { readBankMessage } from './paste';

const main = { id: 1, name: 'QNB card', identifier: '3906', accounts: [] };
const savings = { id: 2, name: 'Savings card', identifier: '6152', accounts: ['savings'] };

test('a card purchase fills the spending form', () => {
  const r = readBankMessage('تم خصم مبلغ 150.00 جنيه من البطاقة المنتهية بـ 3906 لدى CARREFOUR MAADI يوم 17/12', [
    main,
    savings,
  ]);
  expect(r).toEqual({
    kind: 'spend',
    amount: 15000,
    merchant: 'CARREFOUR MAADI',
    source: main,
    unsure: false,
  });
});

test('says which card it was, and so which accounts it pays from', () => {
  const r = readBankMessage('تم خصم مبلغ 300 جنيه من البطاقة المنتهية بـ 6152', [main, savings]);
  expect(r.kind === 'spend' && r.source.accounts).toEqual(['savings']);
});

test('money coming in is income, not spending', () => {
  const r = readBankMessage('Your account **3906 has been credited with EGP 9,500.00 on 20/01.', [main]);
  expect(r).toMatchObject({ kind: 'income', amount: 950000 });
});

test('says why when it cannot read the message', () => {
  expect(readBankMessage('anything', []).kind).toBe('no-sources');
  expect(readBankMessage('Your OTP is 1234', [main]).kind).toBe('no-match');
});
