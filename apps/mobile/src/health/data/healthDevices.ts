import { NO_DEVICES, type DeviceKey, type DeviceSetup } from '../preview/healthCatalog';

// What someone said they use, as health_profiles keeps it: "iphone", "apple_watch", "oura",
// "other_watch", or "none" on its own (the database checks it). Pure, so onboarding can keep an
// answer before the account -- and its row -- exists.

const STORED_DEVICE: Record<DeviceKey, string> = {
  iphone: 'iphone',
  appleWatch: 'apple_watch',
  oura: 'oura',
  otherWatch: 'other_watch',
};

/** A setup as health_profiles keeps it: its devices, or "none" on its own. */
export function toStoredDevices(setup: DeviceSetup): string[] {
  const devices = (Object.keys(STORED_DEVICE) as DeviceKey[])
    .filter((key) => setup[key])
    .map((key) => STORED_DEVICE[key]);
  return devices.length > 0 ? devices : ['none'];
}

/** A stored setup, anything unknown left out. */
export function fromStoredDevices(devices: string[]): DeviceSetup {
  const setup = { ...NO_DEVICES };
  for (const key of Object.keys(STORED_DEVICE) as DeviceKey[]) {
    if (devices.includes(STORED_DEVICE[key])) setup[key] = true;
  }
  return setup;
}
