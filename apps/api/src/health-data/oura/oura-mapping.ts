import type { HealthValueDto, SleepSessionDto } from '../dto/health-import.dto';

// What Oura sends, turned into what Progresso stores (docs/proposals/health-oura/README.md §6). Only
// the fields read here are typed; a figure Oura leaves out (null) is left out too -- never a 0.
// Each value keeps the Oura document it came from as its source_ref, so a deleted document takes
// exactly its own figures with it.

/** The Oura collections Progresso reads, each with a webhook data type of the same name. */
export const OURA_COLLECTIONS = [
  'daily_activity',
  'daily_readiness',
  'daily_spo2',
  'sleep',
] as const;
export type OuraCollection = (typeof OURA_COLLECTIONS)[number];

/** The metrics each collection gives, for clearing what a re-read no longer has. */
export const COLLECTION_METRICS: Record<OuraCollection, readonly string[]> = {
  daily_activity: ['steps', 'distance_m', 'active_energy_kcal'],
  daily_readiness: ['oura_readiness', 'temp_deviation_c'],
  daily_spo2: ['spo2_pct'],
  sleep: ['hrv_rmssd_ms', 'resting_hr_bpm', 'respiratory_rate'],
};

export interface OuraDailyActivity {
  id: string;
  day: string;
  steps?: number | null;
  equivalent_walking_distance?: number | null;
  active_calories?: number | null;
  timestamp?: string | null;
}

export interface OuraDailyReadiness {
  id: string;
  day: string;
  score?: number | null;
  temperature_deviation?: number | null;
  timestamp?: string | null;
}

export interface OuraDailySpo2 {
  id: string;
  day: string;
  spo2_percentage?: { average?: number | null } | null;
}

export interface OuraSleep {
  id: string;
  day: string;
  type?: string | null;
  bedtime_start: string;
  bedtime_end: string;
  time_in_bed?: number | null;
  total_sleep_duration?: number | null;
  awake_time?: number | null;
  rem_sleep_duration?: number | null;
  light_sleep_duration?: number | null;
  deep_sleep_duration?: number | null;
  average_hrv?: number | null;
  lowest_heart_rate?: number | null;
  average_breath?: number | null;
}

export interface OuraDocuments {
  daily_activity?: OuraDailyActivity[];
  daily_readiness?: OuraDailyReadiness[];
  daily_spo2?: OuraDailySpo2[];
  sleep?: OuraSleep[];
}

export interface MappedSync {
  values: HealthValueDto[];
  sleep: SleepSessionDto[];
}

/** The night: Oura's "long_sleep" (over 3 hours, counting toward the day). */
const NIGHT = 'long_sleep';
/**
 * A nap (Phase 7): a sleep the person confirmed in Oura's app -- 15 minutes to 3 hours ("sleep"),
 * or one ending after 6 PM ("late_nap"). Kept apart from the night, never in its totals.
 */
const NAPS: ReadonlySet<string> = new Set(['sleep', 'late_nap']);

function present(value: number | null | undefined): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function seconds(value: number | null | undefined): number | undefined {
  return present(value) ? Math.round(value) : undefined;
}

export function mapOuraDocuments(documents: OuraDocuments, device: string | null): MappedSync {
  const values: HealthValueDto[] = [];
  const sleep: SleepSessionDto[] = [];
  const add = (
    day: string,
    metric: string,
    value: number | null | undefined,
    sourceRef: string,
    measuredAt?: string | null,
  ) => {
    if (!present(value)) return;
    values.push({
      day,
      metric,
      value,
      sourceRef,
      ...(device ? { device } : {}),
      ...(measuredAt ? { measuredAt } : {}),
    });
  };

  for (const doc of documents.daily_activity ?? []) {
    add(doc.day, 'steps', doc.steps, doc.id, doc.timestamp);
    add(doc.day, 'distance_m', doc.equivalent_walking_distance, doc.id, doc.timestamp);
    add(doc.day, 'active_energy_kcal', doc.active_calories, doc.id, doc.timestamp);
  }
  for (const doc of documents.daily_readiness ?? []) {
    add(doc.day, 'oura_readiness', doc.score, doc.id, doc.timestamp);
    add(doc.day, 'temp_deviation_c', doc.temperature_deviation, doc.id, doc.timestamp);
  }
  for (const doc of documents.daily_spo2 ?? []) {
    add(doc.day, 'spo2_pct', doc.spo2_percentage?.average, doc.id);
  }

  // Each night is a sleep session; a day's heart and breathing figures are its longest night's
  // (Oura can split a night in two), never two added or averaged, and never a nap's.
  const nights = (documents.sleep ?? []).filter((doc) => doc.type === NIGHT);
  for (const nap of (documents.sleep ?? []).filter((doc) => NAPS.has(doc.type ?? ''))) {
    sleep.push({
      sourceRef: nap.id,
      startedAt: nap.bedtime_start,
      endedAt: nap.bedtime_end,
      inBedS: seconds(nap.time_in_bed),
      asleepS: seconds(nap.total_sleep_duration),
      awakeS: seconds(nap.awake_time),
      isNap: true,
      ...(device ? { device } : {}),
    });
  }
  const longestByDay = new Map<string, OuraSleep>();
  for (const night of nights) {
    sleep.push({
      sourceRef: night.id,
      startedAt: night.bedtime_start,
      endedAt: night.bedtime_end,
      inBedS: seconds(night.time_in_bed),
      asleepS: seconds(night.total_sleep_duration),
      awakeS: seconds(night.awake_time),
      remS: seconds(night.rem_sleep_duration),
      lightS: seconds(night.light_sleep_duration),
      deepS: seconds(night.deep_sleep_duration),
      isNap: false,
      ...(device ? { device } : {}),
    });
    const longest = longestByDay.get(night.day);
    if (!longest || (night.total_sleep_duration ?? 0) > (longest.total_sleep_duration ?? 0)) {
      longestByDay.set(night.day, night);
    }
  }
  for (const night of longestByDay.values()) {
    add(night.day, 'hrv_rmssd_ms', night.average_hrv, night.id, night.bedtime_end);
    add(night.day, 'resting_hr_bpm', night.lowest_heart_rate, night.id, night.bedtime_end);
    add(night.day, 'respiratory_rate', night.average_breath, night.id, night.bedtime_end);
  }

  // Undefined fields out, so the import's validation sees exactly what's known.
  for (const session of sleep) {
    for (const key of Object.keys(session) as (keyof SleepSessionDto)[]) {
      if (session[key] === undefined) delete session[key];
    }
  }
  return { values, sleep };
}

/** A device's name as Health shows it: "Oura Ring Gen 3" from Oura's "gen3". */
export function ringName(hardwareType: string | null | undefined): string {
  const generation = /^gen(\d+)$/i.exec(hardwareType ?? '');
  return generation ? `Oura Ring Gen ${generation[1]}` : 'Oura Ring';
}

/** The days from `from` to `to`, inclusive, as YYYY-MM-DD. */
export function daysBetween(from: string, to: string): string[] {
  const days: string[] = [];
  const end = Date.parse(`${to}T00:00:00Z`);
  for (let at = Date.parse(`${from}T00:00:00Z`); at <= end; at += 86_400_000) {
    days.push(new Date(at).toISOString().slice(0, 10));
  }
  return days;
}

/**
 * What a re-read of [from, to] no longer has: each metric a collection read back gives, on each
 * day it's missing -- but only a metric with at least one value in the window, as Apple Health's
 * sync does (none at all means not shared, never deleted).
 */
export function clearedIn(
  read: readonly OuraCollection[],
  mapped: MappedSync,
  from: string,
  to: string,
): { day: string; metric: string }[] {
  const have = new Set(mapped.values.map((v) => `${v.day}|${v.metric}`));
  const anyOf = new Set(mapped.values.map((v) => v.metric));
  const cleared: { day: string; metric: string }[] = [];
  for (const collection of read) {
    for (const metric of COLLECTION_METRICS[collection]) {
      if (!anyOf.has(metric)) continue;
      for (const day of daysBetween(from, to)) {
        if (!have.has(`${day}|${metric}`)) cleared.push({ day, metric });
      }
    }
  }
  return cleared;
}
