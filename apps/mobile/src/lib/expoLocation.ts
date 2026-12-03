// expo-location, loaded the first time it's needed rather than when the app starts -- for Find
// your country (onboarding) and the gym search. Nothing native happens until it's called.

export type ExpoLocation = typeof import('expo-location');
let location: ExpoLocation | null = null;

export function loadLocation(): ExpoLocation {
  // A require inside a function is what defers loading it to here.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  location ??= require('expo-location') as ExpoLocation;
  return location;
}
