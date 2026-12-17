import { readBankMessage } from './paste';

const main = { id: 1, name: 'QNB card', identifier: '4821', kind: 'main' as const };
const savings = { id: 2, name: 'Savings card', identifier: '7730', kind: 'savings' as const };

test('a card purchase fills the spending form', () => {
  const r = readBankMessage('تم خصم مبلغ 150.00 جنيه من البطاقة المنتهية بـ 4821 لدى CARREFOUR MAADI يوم 17/12', [
    main,
    savings,
  ]);
  expect(r).toEqual({
    kind: 'spend',
    amount: 15000,
    merchant: 'CARREFOUR MAADI',
    source: main,
    account: null,
    unsure: false,
  });
});

test('a savings card spends from Savings', () => {
  const r = readBankMessage('تم خصم مبلغ 300 جنيه من البطاقة المنتهية بـ 7730', [main, savings]);
  expect(r.kind === 'spend' && r.account).toBe('savings');
});

test('money coming in is income, not spending', () => {
  const r = readBankMessage('Your account **4821 has been credited with EGP 9,500.00 on 20/01.', [main]);
  expect(r).toMatchObject({ kind: 'income', amount: 950000 });
});

test('says why when it cannot read the message', () => {
  expect(readBankMessage('anything', []).kind).toBe('no-sources');
  expect(readBankMessage('Your OTP is 1234', [main]).kind).toBe('no-match');
});
