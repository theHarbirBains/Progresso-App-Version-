import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { supabase } from '../lib/supabase';

// The oldest build of the app that may still be used (Harbir's call, 2026-12-05: "users have to
// update to the latest build in order to use the app") -- public.app_minimum_builds, a row a
// platform, changed only by migrations once a newer build can be installed. iPhone only for now
// (Android is on hold).

export interface MinimumBuild {
  build: number;
  /** Where Update goes: TestFlight's page for the app now, the App Store's after release. */
  updateUrl: string;
}

/**
 * This install's own build -- iOS's CFBundleVersion, which never changes for a given binary. Null
 * where there isn't one to go by (Expo Go, a development build run from Metro, off iPhone), and
 * then nothing is ever held back.
 */
export function installedBuild(): number | null {
  if (__DEV__ || Platform.OS !== 'ios') return null;
  const raw = Constants.platform?.ios?.buildNumber;
  const build = raw ? Number.parseInt(raw, 10) : NaN;
  return Number.isFinite(build) ? build : null;
}

/** The oldest iPhone build allowed, or null where it can't be read (never a reason to block). */
export async function fetchMinimumBuild(): Promise<MinimumBuild | null> {
  const { data, error } = await supabase
    .from('app_minimum_builds')
    .select('build, update_url')
    .eq('platform', 'ios')
    .maybeSingle();
  if (error || !data) return null;
  const row = data as { build: unknown; update_url: unknown };
  if (typeof row.build !== 'number' || typeof row.update_url !== 'string') return null;
  return { build: row.build, updateUrl: row.update_url };
}

/** Whether this install is older than the oldest allowed. Unknown either way: never. */
export function mustUpdate(installed: number | null, minimum: MinimumBuild | null): boolean {
  return installed !== null && minimum !== null && installed < minimum.build;
}

/** A TestFlight or App Store link's web address, for when its own app can't take it. */
export function webFallback(url: string): string {
  return url.replace(/^itms-(?:beta|apps):\/\//, 'https://');
}
