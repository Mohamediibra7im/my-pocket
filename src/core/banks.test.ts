import { banks, matchBank } from './banks';

test('names you might type find their bank, in English or Arabic', () => {
  expect(matchBank('QNB debit card')).toBe('qnb');
  expect(matchBank('بنك القاهرة')).toBe('bdc');
  expect(matchBank('CIB salary')).toBe('cib');
  expect(matchBank('البنك الأهلي')).toBe('nbe');
  expect(matchBank('Banque Misr')).toBe('banquemisr');
  expect(matchBank('MyFawry')).toBe('fawry');
});

test('the longest name wins and words must be whole', () => {
  expect(matchBank('Al Ahli Bank of Kuwait')).toBe('abk');
  expect(matchBank('Cibus cafe')).toBe(null);
  expect(matchBank('Vodafone Cash')).toBe(null);
});

test('every bank has a short mark and a colour', () => {
  for (const b of banks) {
    expect(b.text.length).toBeGreaterThan(0);
    expect(b.text.length).toBeLessThanOrEqual(5);
    expect(b.hex).toMatch(/^#[0-9A-F]{6}$/i);
  }
  expect(new Set(banks.map((b) => b.key)).size).toBe(banks.length);
});
