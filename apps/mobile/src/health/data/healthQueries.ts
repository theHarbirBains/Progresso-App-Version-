import { supabase } from '../../lib/supabase';
import type { DeviceSetup } from '../preview/healthCatalog';
import { fromStoredDevices, toStoredDevices } from './healthDevices';

// Reading what Health keeps (Phase 5 of the Health & Wearables brief), straight from Supabase:
// every table here is the person's own under RLS -- no trainer, follower or groupmate policy -- so
// nobody else's health ever comes back. Values arrive in each metric's canonical unit.

/** One metric on one day: the value Health shows (health_daily picks the source). */
export interface HealthDailyRow {
  day: string;
  metric: string;
  value: number;
  source: string;
  device: string | null;
  /** The other sources that measured it that day, which a person can choose instead. */
  otherSources?: string[];
}

/** One night's sleep, or a nap. Stages are null where the source has none. */
export interface HealthNightRow {
  day: string;
  source: string;
  device: string | null;
  startedAt: string;
  endedAt: string;
  inBedS: number | null;
  asleepS: number | null;
  awakeS: number | null;
  remS: number | null;
  lightS: number | null;
  deepS: number | null;
  /** A nap, kept apart from the night (Phase 7). */
  isNap?: boolean;
}

function numberOrNull(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

/** Each day's value of every metric from `from` to `to` ("YYYY-MM-DD", a year at most). */
export async function fetchHealthDaily(from: string, to: string): Promise<HealthDailyRow[]> {
  const { data, error } = await supabase.rpc('health_daily', { p_from: from, p_to: to });
  if (error) throw new Error(error.message);
  const rows: HealthDailyRow[] = [];
  for (const row of (data ?? []) as Record<string, unknown>[]) {
    const value = numberOrNull(row.value);
    if (value === null) continue;
    rows.push({
      day: String(row.day),
      metric: String(row.metric),
      value,
      source: String(row.source),
      device: typeof row.device === 'string' ? row.device : null,
      otherSources: Array.isArray(row.other_sources) ? row.other_sources.map(String) : [],
    });
  }
  return rows;
}

/**
 * Which source they've chosen to show, by stored metric (health_metric_preferences, their own
 * rows): for HRV and temperature, which measure -- the watch's or the ring's -- by the watch's
 * metric's name.
 */
export async function fetchHealthPreferences(): Promise<Record<string, string>> {
  const { data, error } = await supabase.from('health_metric_preferences').select('metric, source');
  if (error) throw new Error(error.message);
  const preferences: Record<string, string> = {};
  for (const row of (data ?? []) as { metric: string; source: string }[]) {
    preferences[row.metric] = row.source;
  }
  return preferences;
}

/** Saves which source to show for a metric (their own row, as signed in). */
export async function saveHealthPreference(metric: string, source: string): Promise<void> {
  const userId = (await supabase.auth.getSession()).data.session?.user.id;
  if (!userId) throw new Error('Not signed in');
  const { error } = await supabase
    .from('health_metric_preferences')
    .upsert({ user_id: userId, metric, source }, { onConflict: 'user_id,metric' });
  if (error) throw new Error(error.message);
}

/** Each night, and each nap, from `from` to `to`, by the day it ended. */
export async function fetchHealthNights(from: string, to: string): Promise<HealthNightRow[]> {
  const { data, error } = await supabase
    .from('health_sleep_sessions')
    .select(
      'day, source, device, started_at, ended_at, in_bed_s, asleep_s, awake_s, rem_s, light_s, deep_s, is_nap',
    )
    .gte('day', from)
    .lte('day', to)
    .order('day', { ascending: true });
  if (error) throw new Error(error.message);
  return ((data ?? []) as Record<string, unknown>[]).map((row) => ({
    day: String(row.day),
    source: String(row.source),
    device: typeof row.device === 'string' ? row.device : null,
    startedAt: String(row.started_at),
    endedAt: String(row.ended_at),
    inBedS: numberOrNull(row.in_bed_s),
    asleepS: numberOrNull(row.asleep_s),
    awakeS: numberOrNull(row.awake_s),
    remS: numberOrNull(row.rem_s),
    lightS: numberOrNull(row.light_s),
    deepS: numberOrNull(row.deep_s),
    isNap: row.is_nap === true,
  }));
}

/** Their setup, or null if they've never set Health up. */
export async function fetchHealthSetup(): Promise<DeviceSetup | null> {
  const { data, error } = await supabase
    .from('health_profiles')
    .select('devices, setup_at')
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data || !data.setup_at) return null;
  return fromStoredDevices((data.devices as string[] | null) ?? []);
}

/** Saves what they use (their own row). */
export async function saveHealthSetup(userId: string, setup: DeviceSetup): Promise<void> {
  const { error } = await supabase.from('health_profiles').upsert(
    {
      user_id: userId,
      devices: toStoredDevices(setup),
      setup_at: new Date().toISOString(),
    },
    { onConflict: 'user_id' },
  );
  if (error) throw new Error(error.message);
}
