import Storage from 'expo-sqlite/kv-store';
import type { AccountKey } from '../core/budget';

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

const MAIN = 'main-account';
const AUTO_FROM = 'sms-auto-from';

/** The account you marked as main: clear bank messages are recorded on it by themselves. Null: none yet. */
export const getMainAccount = (): Promise<AccountKey | null> => Storage.getItem(MAIN);
export async function setMainAccount(key: AccountKey | null) {
  if (key === null) return Storage.removeItem(MAIN);
  await waitForReview();
  await Storage.setItem(MAIN, key);
}

/** Bank messages older than this always wait for review, even with a main account. */
export const getAutoFrom = async () => Number((await Storage.getItem(AUTO_FROM)) ?? 0);
/** From now on only new messages record themselves; what's already in the inbox is reviewed. */
export const waitForReview = () => Storage.setItem(AUTO_FROM, String(Date.now()));
