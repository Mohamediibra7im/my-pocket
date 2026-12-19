import Storage from 'expo-sqlite/kv-store';

const WELCOMED = 'welcomed';
const PAY = 'pay-type';

/** True once setup is done (or, from before setup existed, the welcome was seen). */
export const hasSeenWelcome = async () => (await Storage.getItem(WELCOMED)) === '1';
export const markWelcomeSeen = () => Storage.setItem(WELCOMED, '1');

/**
 * How income arrives. 'salary': a salary on a set day starts each month (salary to salary).
 * 'varies': no fixed salary; the month runs from the 1st to the last day, with no salary-day reminder.
 */
export type PayType = 'salary' | 'varies';
export const getPayType = async (): Promise<PayType> => ((await Storage.getItem(PAY)) === 'varies' ? 'varies' : 'salary');
/** For lists that can't wait: the pay type straight from storage. */
export function payTypeSync(): PayType {
  try {
    return Storage.getItemSync(PAY) === 'varies' ? 'varies' : 'salary';
  } catch {
    return 'salary'; // The browser preview's storage can still be loading.
  }
}
export const setPayType = (pay: PayType) => Storage.setItem(PAY, pay);

/** The day the next month starts on: the salary day, or the 1st when income varies. */
export const cycleDay = (pay: PayType, salaryDay: number) => (pay === 'varies' ? 1 : salaryDay);
