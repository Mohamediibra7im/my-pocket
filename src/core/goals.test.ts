import { checkAddToGoal, freeSavings } from './goals';

test('free savings is what no goal has taken', () => {
  expect(freeSavings(500000, [{ saved: 100000 }, { saved: 150000 }])).toBe(250000);
  expect(freeSavings(100000, [{ saved: 150000 }])).toBe(0); // savings spent after setting aside
});

test('adding to a goal stays within free savings and the goal', () => {
  const goal = { saved: 100000, target: 300000 };
  expect(checkAddToGoal(50000, goal, 250000)).toBeNull();
  expect(checkAddToGoal(300000, goal, 400000)).toBe("That's more than the goal needs (2,000 EGP left)");
  expect(checkAddToGoal(50000, goal, 20000)).toBe('Only 200 EGP is free in Savings');
  expect(checkAddToGoal(50000, goal, 0)).toBe('Nothing free in Savings yet');
});
