import Storage from 'expo-sqlite/kv-store';

const WELCOMED = 'welcomed';

export const hasSeenWelcome = async () => (await Storage.getItem(WELCOMED)) === '1';
export const markWelcomeSeen = () => Storage.setItem(WELCOMED, '1');
