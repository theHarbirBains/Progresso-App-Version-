import { hasHealthKitNative } from '../lib/nativeModules';
import { HEALTH_KIT_MISSING, loadHealthKit } from './healthKit';

// Expo Go has no Apple Health: loading the library there fails as it loads, which Metro treats as
// fatal -- the app stopped on "requestAuthorization of undefined" (2026-12-04). The loader refuses
// instead, and its caller shows why.

const native = hasHealthKitNative as jest.Mock;

afterEach(() => native.mockReturnValue(true));

it('refuses where Apple Health is missing, never loading the library', async () => {
  native.mockReturnValue(false);
  await expect(loadHealthKit()).rejects.toThrow(HEALTH_KIT_MISSING);
});

it('loads it where it is there', async () => {
  const hk = await loadHealthKit();
  expect(hk.requestAuthorization).toBeDefined();
});
