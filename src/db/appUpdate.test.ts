import { findAppUpdate } from './appUpdate';

const mockPhone = { nativeBuildVersion: '16' as string | null };
jest.mock('expo-application', () => ({
  get nativeBuildVersion() {
    return mockPhone.nativeBuildVersion;
  },
}));
const mockOta = { isAvailable: false };
jest.mock('expo-updates', () => ({ isEnabled: true, runtimeVersion: 'ours', checkForUpdateAsync: async () => mockOta }));
jest.mock('expo-background-task', () => ({ BackgroundTaskResult: {} }));
jest.mock('expo-task-manager', () => ({ defineTask: () => {} }));
jest.mock('expo-notifications', () => ({}));
jest.mock('expo-sqlite/kv-store', () => ({ __esModule: true, default: {} }));

const site = (version: object) => void (globalThis.fetch = (async () => ({ ok: true, json: async () => version })) as never);
beforeEach(() => {
  mockPhone.nativeBuildVersion = '16';
  mockOta.isAvailable = false;
});

test('a newer APK on the site is offered', async () => {
  site({ runtimeVersion: 'theirs', versionCode: 17, apk: 'https://site/app.apk' });
  expect(await findAppUpdate()).toEqual({ kind: 'apk', apk: 'https://site/app.apk', id: 'theirs' });
});

test("an older APK isn't: Android refuses to install it over a newer one", async () => {
  site({ runtimeVersion: 'theirs', versionCode: 15 });
  expect(await findAppUpdate()).toBeNull();
});

test('a code update is still found while the site has an older APK', async () => {
  site({ runtimeVersion: 'theirs', versionCode: 15 });
  mockOta.isAvailable = true;
  expect(await findAppUpdate()).toMatchObject({ kind: 'ota' });
});
