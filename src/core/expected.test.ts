import { dueLabel } from './expected';

test('says when expected money is due', () => {
  expect(dueLabel('2027-01-10', '2027-01-10')).toEqual({ text: 'Today', late: false });
  expect(dueLabel('2027-01-11', '2027-01-10')).toEqual({ text: 'Tomorrow', late: false });
  expect(dueLabel('2027-02-09', '2027-01-10')).toEqual({ text: 'In 30 days', late: false });
  expect(dueLabel('2027-01-09', '2027-01-10')).toEqual({ text: '1 day late', late: true });
  expect(dueLabel('2027-01-01', '2027-01-10')).toEqual({ text: '9 days late', late: true });
});
