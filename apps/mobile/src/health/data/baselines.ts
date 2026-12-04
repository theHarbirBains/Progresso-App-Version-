// "Your usual" (Phase 6 of the Health & Wearables brief -- docs/proposals/health-recovery, Harbir's
// calls, 2026-12-04): the range a person's own recent days fall in, worked out on the phone from
// what's already read and never stored. A day is read against the 30 days before it (never
// itself), only readings from the same source, at least 14 of them: its typical value is their
// median and its usual range the middle 80% (10th to 90th percentile), never narrower than the
// metric's minimum width. Pure.

/** How many days before a day its usual is worked out from. */
export const USUAL_DAYS = 30;

/** How many of those days need a reading before there's a usual. */
export const USUAL_MIN_DAYS = 14;

export interface Usual {
  /** The median. */
  typical: number;
  /** The 10th percentile, widened to the metric's minimum width where it's narrower. */
  low: number;
  /** The 90th percentile, likewise. */
  high: number;
  /** How many readings it's from. */
  days: number;
}

export type Standing = 'within' | 'above' | 'below';

export interface UsualSpec {
  /** The narrowest a usual range can be, so a day is never outside it by a rounding. */
  minWidth: number;
  /** The figure's precision as shown: a value and its range are compared as they read. */
  step: number;
}

/**
 * Each daily metric's spec, by its stored name (health_metric_definitions) or iPhone-only Health's
 * series. A metric measured now and then (VO₂ Max, heart rate recovery, walking steadiness) has
 * none: it has no usual, only the reading before it.
 */
const SPECS: Record<string, UsualSpec> = {
  hrv_sdnn_ms: { minWidth: 6, step: 1 },
  // An Oura Ring's own measures (Phase 4), in Phase 6's way: as Apple's HRV, as wrist temperature.
  hrv_rmssd_ms: { minWidth: 6, step: 1 },
  temp_deviation_c: { minWidth: 0.2, step: 0.1 },
  resting_hr_bpm: { minWidth: 2, step: 1 },
  heart_rate_avg_bpm: { minWidth: 2, step: 1 },
  respiratory_rate: { minWidth: 0.6, step: 0.1 },
  spo2_pct: { minWidth: 2, step: 1 },
  wrist_temp_c: { minWidth: 0.2, step: 0.1 },
  sleep_asleep_s: { minWidth: 30 * 60, step: 60 },
  steps: { minWidth: 1000, step: 1 },
  distanceKm: { minWidth: 0.5, step: 0.1 },
  flights: { minWidth: 2, step: 1 },
  walkingSpeedKmh: { minWidth: 0.2, step: 0.1 },
  asymmetryPct: { minWidth: 2, step: 0.1 },
  doubleSupportPct: { minWidth: 2, step: 0.1 },
};

/** A metric's spec; null for one measured now and then, which has no usual. */
export function usualSpec(metric: string): UsualSpec | null {
  return SPECS[metric] ?? null;
}

/** The value at fraction `p` of sorted values, between the two nearest where it falls between. */
export function percentile(sorted: number[], p: number): number {
  const at = (sorted.length - 1) * p;
  const below = Math.floor(at);
  const above = Math.ceil(at);
  return sorted[below]! + (sorted[above]! - sorted[below]!) * (at - below);
}

/** The usual of these readings; null with fewer than 14. */
export function usualOf(values: number[], spec: UsualSpec): Usual | null {
  if (values.length < USUAL_MIN_DAYS) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const typical = percentile(sorted, 0.5);
  const half = spec.minWidth / 2;
  return {
    typical,
    low: Math.min(percentile(sorted, 0.1), typical - half),
    high: Math.max(percentile(sorted, 0.9), typical + half),
    days: values.length,
  };
}

export interface UsualAt {
  /** Null while it's being learned. */
  usual: Usual | null;
  /** How many of the 30 days before had a reading (from the same source, where given). */
  days: number;
}

/**
 * The usual for day `i` of a series: from the 30 days before it with a reading -- with `sources`,
 * only those from day `i`'s own source, so a new device learns its own.
 */
export function usualBefore(
  series: (number | null)[],
  i: number,
  spec: UsualSpec,
  sources?: (string | null)[],
): UsualAt {
  const source = sources?.[i] ?? null;
  const values: number[] = [];
  for (let j = Math.max(0, i - USUAL_DAYS); j < i; j += 1) {
    const value = series[j];
    if (value === null || value === undefined) continue;
    if (sources && sources[j] !== source) continue;
    values.push(value);
  }
  return { usual: usualOf(values, spec), days: values.length };
}

function shown(value: number, step: number): number {
  return Math.round(value / step) * step;
}

/** Where a value sits against its usual, compared as both read once rounded. */
export function standingOf(value: number, usual: Usual, spec: UsualSpec): Standing {
  const v = shown(value, spec.step);
  if (v > shown(usual.high, spec.step)) return 'above';
  if (v < shown(usual.low, spec.step)) return 'below';
  return 'within';
}

/** "Within usual", "Above usual", "Below usual" -- short enough for a tile. */
export const STANDING_SHORT: Record<Standing, string> = {
  within: 'Within usual',
  above: 'Above usual',
  below: 'Below usual',
};

/** "within your usual" -- for a sentence or a screen reader. */
export const STANDING_WORDS: Record<Standing, string> = {
  within: 'within your usual',
  above: 'above your usual',
  below: 'below your usual',
};
