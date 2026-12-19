import { reviewLook } from './reviewLook';

test('a Vodafone Cash send is a wallet transfer with the Vodafone icon, not a card payment', () => {
  expect(reviewLook({ kind: 'spend', merchant: null, raw_text: 'تم تحويل 300 جنيه لرقم 01122334455' }, '01098765432')).toEqual({
    title: 'Wallet transfer',
    kind: 'wallet',
    iconKey: 'vodafone',
  });
});

test('InstaPay messages are named so, and "IPN" is not a place', () => {
  expect(reviewLook({ kind: 'extra', merchant: 'IPN', raw_text: 'credited by EGP31.25 - IPN transfer from IPN.' }, '1015')).toMatchObject({
    title: 'InstaPay received',
    kind: 'in',
    iconKey: null,
  });
  expect(reviewLook({ kind: 'spend', merchant: null, raw_text: 'IPN transfer sent with amount of EGP 50.00 from 7301' }, '7301')).toMatchObject({
    title: 'InstaPay transfer',
    kind: 'instapay',
  });
});

test('a card payment never gets the car icon from the word "card"', () => {
  expect(reviewLook({ kind: 'spend', merchant: null, raw_text: 'Successful transaction of EGP 20' }, '5512')).toEqual({
    title: 'Card payment',
    kind: 'card',
    iconKey: null,
  });
});

test('a known place keeps its brand icon', () => {
  expect(reviewLook({ kind: 'spend', merchant: 'Netflix', raw_text: 'at Netflix' }, '5512').iconKey).toBe('netflix');
});
