import { parseMessage, SourceKey } from './parser';

// Message shapes are illustrative. Replace with real (anonymised) samples from each bank/wallet.
const sources: SourceKey[] = [
  { sourceId: 1, identifier: '4821' },
  { sourceId: 2, identifier: '01012345678' },
];

test('ignores a message that mentions none of my sources', () => {
  expect(parseMessage('Your OTP is 4822. Do not share it.', sources)).toBeNull();
});

test('reads an Arabic card purchase', () => {
  expect(
    parseMessage('تم خصم مبلغ 150.00 جنيه من البطاقة المنتهية بـ 4821 لدى CARREFOUR MAADI يوم 17/12', sources),
  ).toEqual({
    sourceId: 1,
    amountPiasters: 15000,
    direction: 'out',
    merchant: 'CARREFOUR MAADI',
    needsReview: false,
  });
});

test('reads an English salary credit with a thousands separator', () => {
  const r = parseMessage(
    'Your account **4821 has been credited with EGP 13,000.00 on 20/01. Available balance EGP 13,250.40',
    sources,
  )!;
  expect(r.amountPiasters).toBe(1300000);
  expect(r.direction).toBe('in');
});

test('skips the balance even when it comes first', () => {
  const r = parseMessage('رصيدك المتاح 2,500 جنيه. تم سحب 300 جنيه من البطاقة 4821', sources)!;
  expect(r.amountPiasters).toBe(30000);
  expect(r.direction).toBe('out');
});

test('understands Arabic-Indic digits', () => {
  const r = parseMessage('تم خصم ٢٥٠٫٥٠ ج.م من البطاقة ٤٨٢١', sources)!;
  expect(r.sourceId).toBe(1);
  expect(r.amountPiasters).toBe(25050);
});

test('matches a wallet number written with the country code', () => {
  const r = parseMessage('Received EGP 500 from AHMED to wallet +201012345678', sources)!;
  expect(r.sourceId).toBe(2);
  expect(r.direction).toBe('in');
  expect(r.merchant).toBe('AHMED');
});

test('does not match the last four digits inside a longer number', () => {
  expect(parseMessage('Ref 148210 debited EGP 20', sources)).toBeNull();
});

test('a credit card purchase is still money out', () => {
  const r = parseMessage('Your credit card ending 4821 was debited with EGP 99.99 at NETFLIX.COM', sources)!;
  expect(r.direction).toBe('out');
  expect(r.amountPiasters).toBe(9999);
  expect(r.merchant).toBe('NETFLIX.COM');
});

test('asks for review when the direction is unclear', () => {
  const r = parseMessage('Card 4821 transaction of EGP 75 at UBER', sources)!;
  expect(r.direction).toBeNull();
  expect(r.needsReview).toBe(true);
});

test('asks for review when there is no amount with a currency', () => {
  const r = parseMessage('Card 4821 was debited', sources)!;
  expect(r.amountPiasters).toBeNull();
  expect(r.needsReview).toBe(true);
});
