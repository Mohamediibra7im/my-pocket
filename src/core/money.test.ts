import { formatEgp, parseAmount, toInputAmount } from './money';

test('parses whole and decimal pounds into piasters', () => {
  expect(parseAmount('150')).toBe(15000);
  expect(parseAmount('99.5')).toBe(9950);
  expect(parseAmount('1,250.75')).toBe(125075);
});

test('accepts Arabic digits', () => {
  expect(parseAmount('٢٥٠')).toBe(25000);
});

test('rejects empty, zero and malformed input', () => {
  expect(parseAmount('')).toBeNull();
  expect(parseAmount('0')).toBeNull();
  expect(parseAmount('12.345')).toBeNull();
  expect(parseAmount('abc')).toBeNull();
});

test('formats piasters as whole pounds with separators', () => {
  expect(formatEgp(1300000)).toBe('13,000');
  expect(formatEgp(9950)).toBe('99.50');
  expect(formatEgp(-15000)).toBe('-150');
});

test('amounts go back into fields the way you type them', () => {
  expect(toInputAmount(15000)).toBe('150');
  expect(toInputAmount(8550)).toBe('85.50');
  expect(toInputAmount(1300005)).toBe('13000.05');
});
