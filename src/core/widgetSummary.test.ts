import { widgetSummary } from './widgetSummary';

const names = {
  family: 'Family',
  daily: 'Daily',
  personal: 'Personal',
  growth: 'Growth',
  savings: 'Savings',
  buffer: 'Buffer',
};
const colors = { family: '#1', daily: '#2', personal: '#3', growth: '#4', savings: '#5', buffer: '#6' };
const b = (key: string, left: number, allocated: number) => ({ key: key as never, left, allocated });

test('before the first salary there is nothing to show yet', () => {
  expect(widgetSummary({ cycleStart: null, balances: [], weekly: null }, names, colors)).toEqual({
    left: null,
    allocated: 0,
    week: null,
    accounts: [],
  });
});

test('totals, the week, and the three biggest accounts', () => {
  const s = widgetSummary(
    {
      cycleStart: 1,
      balances: [
        b('family', 600000, 600000),
        b('daily', 212500, 200000),
        b('personal', 180000, 200000),
        b('savings', 200000, 200000),
        b('buffer', 80000, 100000),
        b('growth', 0, 0),
      ],
      weekly: { allowance: 36000, week: 0, weeks: 5 },
    },
    names,
    colors,
  );
  expect(s.left).toBe(1272500);
  expect(s.allocated).toBe(1300000);
  expect(s.week).toEqual({ allowance: 36000, label: 'Week 1 of 5' });
  expect(s.accounts.map((a) => a.name)).toEqual(['Family', 'Daily', 'Personal']);
});
