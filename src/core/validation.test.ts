import { checkIdentifier, checkPercents } from './validation';

describe('checkIdentifier', () => {
  test('accepts the last 4 digits of a card', () => {
    expect(checkIdentifier('4821')).toEqual({ ok: true, value: '4821' });
  });

  test('accepts an Egyptian wallet number in any common form', () => {
    expect(checkIdentifier('010 1234 5678')).toEqual({ ok: true, value: '01012345678' });
    expect(checkIdentifier('+201012345678')).toEqual({ ok: true, value: '01012345678' });
  });

  test('accepts Arabic digits', () => {
    expect(checkIdentifier('٤٨٢١')).toEqual({ ok: true, value: '4821' });
  });

  test('rejects anything else with a reason', () => {
    expect(checkIdentifier('482')).toEqual({ ok: false, error: 'Use the last 4 card digits or an 11-digit wallet number' });
    expect(checkIdentifier('02123456789')).toEqual({
      ok: false,
      error: 'Use the last 4 card digits or an 11-digit wallet number',
    });
  });
});

describe('checkPercents', () => {
  test('percentages must add up to 100', () => {
    expect(checkPercents({ savings: 50, growth: 30, personal: 20 })).toBeNull();
    expect(checkPercents({ savings: 50, growth: 30, personal: 10 })).toBe('The percentages add up to 90%, not 100%');
  });

  test('no negative or fractional percentages', () => {
    expect(checkPercents({ savings: 110, growth: -10, personal: 0 })).toBe('Use whole numbers from 0 to 100');
    expect(checkPercents({ savings: 50.5, growth: 29.5, personal: 20 })).toBe('Use whole numbers from 0 to 100');
  });
});
