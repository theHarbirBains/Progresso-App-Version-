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
}

/** One night's sleep, naps aside. Stages are null where the source has none. */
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
    });
  }
  return rows;
}

/** Each night from `from` to `to`, by the morning it ended. */
export async function fetchHealthNights(from: string, to: string): Promise<HealthNightRow[]> {
  const { data, error } = await supabase
    .from('health_sleep_sessions')
    .select(
      'day, source, device, started_at, ended_at, in_bed_s, asleep_s, awake_s, rem_s, light_s, deep_s',
    )
    .eq('is_nap', false)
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
