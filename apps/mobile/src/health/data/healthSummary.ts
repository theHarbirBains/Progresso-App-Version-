import { addDays, dayFromKey, dayKey, startOfDay } from '../../lib/dayKey';
import {
  METRICS,
  sourceLabel,
  type Better,
  type MetricInfo,
  type MetricKey,
  type MetricVariant,
} from '../preview/healthCatalog';
import {
  STANDING_SHORT,
  standingOf,
  usualBefore,
  usualSpec,
  type Standing,
  type Usual,
} from './baselines';
import type { HealthDailyRow, HealthNightRow } from './healthQueries';

// What Health shows, worked out from what's kept (Phase 5 of the Health & Wearables brief) --
// pure, so every page reads the same figures the same way. A day with nothing is missing, never 0.
// Comparisons are only ever with the days before (Harbir's call, 2026-12-04): a day against its
// usual (Phase 6, baselines.ts -- the 30 days before it), or the average of the 7 days before it
// while that's learned; a metric measured now and then against the reading before; a week against
// the week before.

/** How far back Health reads: the 90 days a metric's page charts. */
export const HEALTH_WINDOW_DAYS = 90;

/** How many days before a day its figure is compared with. */
export const COMPARE_DAYS = 7;

export interface DayValue {
  value: number;
  source: string;
  device: string | null;
  /** The other sources that measured it that day. */
  otherSources: string[];
}

/** One night's sleep, by the morning it ended. */
export interface HealthNight {
  day: string;
  /** Where it came from: "Apple Watch". */
  source: string;
  start: Date;
  end: Date;
  inBedS: number | null;
  asleepS: number | null;
  awakeS: number | null;
  remS: number | null;
  lightS: number | null;
  deepS: number | null;
}

/** A nap: apart from the night, never in its totals (Phase 7). */
export interface HealthNap {
  day: string;
  /** Where it came from: "Oura Ring Gen 3". */
  source: string;
  start: Date;
  end: Date;
  asleepS: number | null;
  inBedS: number | null;
}

export interface HealthSummary {
  /** The window's days, oldest first; the last is today. */
  days: string[];
  /** Each stored metric's value on each of `days` -- null where it has none. */
  values: Record<string, (DayValue | null)[]>;
  /** One night a day, oldest first -- only the nights there are. */
  nights: HealthNight[];
  /** Each day's naps, from the same source as its night, earliest first. */
  naps: HealthNap[];
  /** Which source they've chosen to show, by stored metric (health_metric_preferences). */
  preferences: Record<string, string>;
}

/** The window read for `now`: from 89 days ago to today, each day's key. */
export function healthWindow(now: Date): { from: string; to: string; days: string[] } {
  const today = startOfDay(now);
  const days = Array.from({ length: HEALTH_WINDOW_DAYS }, (_, i) =>
    dayKey(addDays(today, i - (HEALTH_WINDOW_DAYS - 1))),
  );
  return { from: days[0]!, to: days[days.length - 1]!, days };
}

/**
 * Everything read, by day. A night is one source's: the one health_daily chose for that day's
 * sleep, else the one with the most asleep -- never two added together.
 */
export function buildHealthSummary(
  rows: HealthDailyRow[],
  nightRows: HealthNightRow[],
  now: Date,
  preferences: Record<string, string> = {},
): HealthSummary {
  const { days } = healthWindow(now);
  const index = new Map(days.map((day, i) => [day, i]));
  const values: Record<string, (DayValue | null)[]> = {};
  for (const row of rows) {
    const i = index.get(row.day);
    if (i === undefined) continue;
    const series = (values[row.metric] ??= days.map(() => null));
    series[i] = {
      value: row.value,
      source: row.source,
      device: row.device,
      otherSources: row.otherSources ?? [],
    };
  }

  const chosen = values.sleep_asleep_s;
  const byDay = new Map<string, HealthNightRow[]>();
  const napsByDay = new Map<string, HealthNightRow[]>();
  for (const night of nightRows) {
    if (!index.has(night.day)) continue;
    const into = night.isNap ? napsByDay : byDay;
    into.set(night.day, [...(into.get(night.day) ?? []), night]);
  }
  const nights: HealthNight[] = [];
  const naps: HealthNap[] = [];
  for (const day of days) {
    const candidates = byDay.get(day);
    const dayNaps = napsByDay.get(day) ?? [];
    if (!candidates || candidates.length === 0) {
      // No night: one source's naps -- the ring's first, as overnight figures default to.
      const source = ['oura', 'apple_health', 'manual'].find((s) =>
        dayNaps.some((n) => n.source === s),
      );
      naps.push(...napsOf(dayNaps.filter((n) => n.source === source)));
      continue;
    }
    const pick = chosen?.[index.get(day)!]?.source;
    const night =
      candidates.find((n) => n.source === pick) ??
      candidates.reduce((best, n) => ((n.asleepS ?? 0) > (best.asleepS ?? 0) ? n : best));
    // The night's own source's naps: two devices' naps are never listed together.
    naps.push(...napsOf(dayNaps.filter((n) => n.source === night.source)));
    nights.push({
      day,
      source: sourceLabel(night.source, night.device),
      start: new Date(night.startedAt),
      end: new Date(night.endedAt),
      inBedS: night.inBedS,
      asleepS: night.asleepS,
      awakeS: night.awakeS,
      remS: night.remS,
      lightS: night.lightS,
      deepS: night.deepS,
    });
  }
  return { days, values, nights, naps, preferences };
}

function napsOf(rows: HealthNightRow[]): HealthNap[] {
  return rows
    .map((row) => ({
      day: row.day,
      source: sourceLabel(row.source, row.device),
      start: new Date(row.startedAt),
      end: new Date(row.endedAt),
      asleepS: row.asleepS,
      inBedS: row.inBedS,
    }))
    .sort((a, b) => a.start.getTime() - b.start.getTime());
}

/** A stored metric's values, day by day (null where none). */
export function seriesOf(summary: HealthSummary, stored: string): (number | null)[] {
  return summary.values[stored]?.map((v) => v?.value ?? null) ?? summary.days.map(() => null);
}

/** Whether a stored metric has anything in the window. */
export function hasData(summary: HealthSummary, stored: string): boolean {
  return summary.values[stored]?.some((v) => v !== null) ?? false;
}

/** A metric as someone's data has it, with its name inside a sentence where that differs. */
export type ResolvedMetric = MetricInfo & Pick<MetricVariant, 'sentence'>;

/**
 * A metric as this person's data has it: an Oura Ring's own measure of it (its HRV, its
 * temperature deviation) where the ring's is what's kept, else the watch's -- one or the other for
 * the whole window, never the two mixed into one line. Where both are kept, their choice decides
 * (Phase 7: kept against the watch's metric), else the ring's, as overnight figures default to.
 */
export function metricInfo(key: MetricKey, summary: HealthSummary | null): ResolvedMetric {
  const info = METRICS[key];
  const variant = info.oura;
  if (!variant || !summary || !hasData(summary, variant.stored)) return info;
  if (summary.preferences[info.stored] === 'apple_health' && hasData(summary, info.stored)) {
    return info;
  }
  return { ...info, ...variant };
}

/** A source as Health names it when offering a choice. */
export function sourceName(source: string): string {
  if (source === 'oura') return 'Oura Ring';
  if (source === 'apple_health') return 'Apple Health';
  return 'Logged by you';
}

/**
 * The sources a metric could be shown from, with the one shown now -- for its page's choice. Only
 * where more than one measured it in the window; otherwise there's nothing to choose.
 */
export function sourceChoice(
  key: MetricKey,
  summary: HealthSummary,
): { sources: string[]; shown: string; stored: string } | null {
  const info = METRICS[key];
  if (info.providerScore) return null;
  const variant = info.oura;
  if (variant) {
    if (!hasData(summary, variant.stored) || !hasData(summary, info.stored)) return null;
    const shown = metricInfo(key, summary).stored === variant.stored ? 'oura' : 'apple_health';
    return { sources: ['apple_health', 'oura'], shown, stored: info.stored };
  }
  const sources = new Set<string>();
  let shown: string | null = null;
  for (const day of summary.values[info.stored] ?? []) {
    if (!day) continue;
    sources.add(day.source);
    day.otherSources.forEach((source) => sources.add(source));
    shown = day.source;
  }
  if (sources.size < 2 || !shown) return null;
  const order = ['apple_health', 'oura', 'manual'];
  return {
    sources: [...sources].sort((a, b) => order.indexOf(a) - order.indexOf(b)),
    shown: summary.preferences[info.stored] ?? shown,
    stored: info.stored,
  };
}

/** The average of what's there; null with nothing. */
export function averageOf(values: (number | null)[]): number | null {
  const present = values.filter((v): v is number => v !== null);
  return present.length > 0 ? present.reduce((sum, v) => sum + v, 0) / present.length : null;
}

/** The average of the `n` days before day `i` that have a value; null with none. */
export function averageBefore(
  series: (number | null)[],
  i: number,
  n: number = COMPARE_DAYS,
): number | null {
  return averageOf(series.slice(Math.max(0, i - n), i));
}

/** The latest day at or before `i` with a value; -1 with none. */
export function latestIndex(series: (number | null)[], i: number): number {
  for (let j = Math.min(i, series.length - 1); j >= 0; j -= 1) {
    if (series[j] !== null) return j;
  }
  return -1;
}

/** Each day's source for a stored metric (null where it has none). */
export function sourcesOf(summary: HealthSummary, stored: string): (string | null)[] {
  return summary.values[stored]?.map((v) => v?.source ?? null) ?? summary.days.map(() => null);
}

export type Direction = 'up' | 'down' | 'flat';

/** What a reading's change is against. */
export type Compared = 'usual' | 'days' | 'previous';

/** Metrics counted up through the day: today's isn't finished, so it's never yet below its usual. */
const COUNTED_THROUGH_THE_DAY = new Set(['steps']);

/** A metric as a page shows it for one day. */
export interface MetricReading {
  key: MetricKey;
  name: string;
  short: string;
  unit: string;
  icon: (typeof METRICS)[MetricKey]['icon'];
  better: Better;
  /** The figure as shown; null where there's none on or before the day. */
  value: string | null;
  /** The day it's from, when that's before the day asked about ("Mon", "Nov 28"); else null. */
  asOf: string | null;
  /**
   * Against its usual ("Within usual"), the average of the 7 days before while that's learned
   * ("+4 ms", "Same"), or the reading before for a metric measured now and then; null with none.
   */
  change: string | null;
  direction: Direction;
  /** What `change` is against. */
  compared: Compared | null;
  /** Within, above or below its usual, once it has one. */
  standing: Standing | null;
  /** Its usual on the day it's from: the 30 days before. */
  usual: Usual | null;
  /** While its usual is learned: how many of the 14 days it needs are in. */
  learning: number | null;
  /** Where it came from: "Apple Watch". */
  source: string | null;
  /** Its name inside a sentence, where the ring's measure of it differs ("temperature"). */
  sentence: string | null;
}

/** "Mon" within the last week, else "Nov 28". */
export function shortDay(key: string, today: string): string {
  const date = dayFromKey(key);
  const daysAgo = Math.round((dayFromKey(today).getTime() - date.getTime()) / 86_400_000);
  if (daysAgo === 1) return 'Yesterday';
  return daysAgo < 7
    ? date.toLocaleDateString('en-US', { weekday: 'short' })
    : date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

/** A difference as a change: "+4 ms", or "Same" where it doesn't show. */
function changeOf(info: MetricInfo, difference: number): { change: string; direction: Direction } {
  const none = info.format(Math.abs(difference)) === info.format(0);
  return {
    change: none ? 'Same' : info.formatChange(difference),
    direction: none ? 'flat' : difference > 0 ? 'up' : 'down',
  };
}

/**
 * A metric on day `i`: that day's figure, or the latest before it (a watch measures VO₂ Max now
 * and then), against its usual on the day it's from -- the 7 days before while that's learned, the
 * reading before for a metric measured now and then.
 */
export function readingFor(key: MetricKey, summary: HealthSummary, i: number): MetricReading {
  const info = metricInfo(key, summary);
  const series = seriesOf(summary, info.stored);
  const at = latestIndex(series, i);
  const base = {
    key,
    name: info.name,
    short: info.short,
    unit: info.unit,
    icon: info.icon,
    better: info.better,
    sentence: info.sentence ?? null,
  };
  const nothing = {
    change: null,
    direction: 'flat' as Direction,
    compared: null,
    standing: null,
    usual: null,
    learning: null,
  };
  if (at < 0) return { ...base, ...nothing, value: null, asOf: null, source: null };
  const raw = series[at]!;
  const stored = summary.values[info.stored]![at]!;
  let against: Pick<
    MetricReading,
    'change' | 'direction' | 'compared' | 'standing' | 'usual' | 'learning'
  > = nothing;
  const spec = usualSpec(info.stored);
  if (info.providerScore) {
    // A provider's own score (Oura Readiness) is shown as it's given, never compared by Progresso.
  } else if (spec) {
    const sources = sourcesOf(summary, info.stored);
    const { usual, days } = usualBefore(series, at, spec, sources);
    if (usual) {
      const standing = standingOf(raw, usual, spec);
      const unfinished = COUNTED_THROUGH_THE_DAY.has(info.stored) && at === summary.days.length - 1;
      against =
        unfinished && standing !== 'above'
          ? { ...nothing, usual }
          : {
              change: STANDING_SHORT[standing],
              direction: standing === 'above' ? 'up' : standing === 'below' ? 'down' : 'flat',
              compared: 'usual',
              standing,
              usual,
              learning: null,
            };
    } else {
      // The same source's days only, as the usual itself: a new device isn't read against the old.
      const before = averageBefore(
        series.map((value, j) => (sources[j] === sources[at] ? value : null)),
        at,
      );
      against = {
        ...nothing,
        ...(before !== null ? { ...changeOf(info, raw - before), compared: 'days' as const } : {}),
        learning: days,
      };
    }
  } else {
    const previous = latestIndex(series, at - 1);
    if (previous >= 0) {
      against = {
        ...nothing,
        ...changeOf(info, raw - series[previous]!),
        compared: 'previous',
      };
    }
  }
  return {
    ...base,
    ...against,
    value: info.format(raw),
    asOf: at === i ? null : shortDay(summary.days[at]!, summary.days[summary.days.length - 1]!),
    source: sourceLabel(stored.source, stored.device),
  };
}

/** The night that ended on day `i`, if there is one. */
export function nightOn(summary: HealthSummary, i: number): HealthNight | null {
  const day = summary.days[i];
  return summary.nights.find((night) => night.day === day) ?? null;
}

/** Hours after 6 PM the evening before a night's morning: where bed and wake sit on its chart. */
export function hoursAfterSixPm(date: Date, nightDay: string): number {
  const evening = addDays(dayFromKey(nightDay), -1);
  evening.setHours(18, 0, 0, 0);
  return (date.getTime() - evening.getTime()) / 3_600_000;
}

/** The average of a stored metric over days `from` to `to` (keys, inclusive); null with none. */
export function averageBetween(
  summary: HealthSummary,
  stored: string,
  from: string,
  to: string,
): number | null {
  const series = seriesOf(summary, stored);
  return averageOf(series.filter((_, i) => summary.days[i]! >= from && summary.days[i]! <= to));
}
