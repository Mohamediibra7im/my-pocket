import { swipeTo } from './tabs';

test('swiping left goes to the next page and right to the one before, stopping at the ends', () => {
  expect(swipeTo('/', -120, false)).toBe('/activity');
  expect(swipeTo('/activity', -120, false)).toBe('/subscriptions');
  expect(swipeTo('/activity', 120, false)).toBe('/');
  expect(swipeTo('/', 120, false)).toBeNull();
  expect(swipeTo('/settings', -120, false)).toBeNull();
});

test('in Arabic the bar runs right to left, so directions flip', () => {
  expect(swipeTo('/', 120, true)).toBe('/activity');
  expect(swipeTo('/activity', -120, true)).toBe('/');
});

test('a short drag or a page outside the bar goes nowhere', () => {
  expect(swipeTo('/', -20, false)).toBeNull();
  expect(swipeTo('/review', -120, false)).toBeNull();
});
