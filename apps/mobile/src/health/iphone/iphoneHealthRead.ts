import { appleHealthAvailable } from '../sync/appleHealthRead';
import { loadHealthKit } from '../healthKit';
import { addDays, startOfDay } from '../../lib/dayKey';

// iPhone-only Health's reads (Phase 5 of the Health & Wearables brief): what an iPhone measures by
// itself, read from Apple Health on the phone each time the page shows -- never stored, never
// sent anywhere (Harbir's call). Nothing is written to Apple Health. Apple never says whether
// reading was allowed: a type someone said no to just comes back empty.

export const IPHONE_HEALTH_TYPES = [
  'HKQuantityTypeIdentifierStepCount',
  'HKQuantityTypeIdentifierDistanceWalkingRunning',
  'HKQuantityTypeIdentifierFlightsClimbed',
  'HKQuantityTypeIdentifierWalkingSpeed',
  'HKQuantityTypeIdentifierAppleWalkingSteadiness',
  'HKQuantityTypeIdentifierWalkingAsymmetryPercentage',
  'HKQuantityTypeIdentifierWalkingDoubleSupportPercentage',
] as const;

/** How many days are read: 30 for Month, and the 30 before them to compare with. */
export const IPHONE_DAYS = 60;

export type IPhoneAccess = 'unavailable' | 'notAsked' | 'asked';

/** Each day's figure, today last; null where Apple Health has none. */
export interface IPhoneSeries {
  steps: (number | null)[];
  distanceKm: (number | null)[];
  flights: (number | null)[];
  walkingSpeedKmh: (number | null)[];
  asymmetryPct: (number | null)[];
  doubleSupportPct: (number | null)[];
}

export interface IPhoneHealthRead {
  /** Each day, today last. */
  days: IPhoneSeries;
  /** Today hour by hour, midnight first, up to the hour now. */
  hours: { steps: number[]; distanceKm: number[]; flights: number[] };
  /** Apple's latest walking steadiness: a percentage, and when it was worked out. */
  steadiness: { pct: number; at: Date } | null;
}

export async function iphoneHealthAccess(): Promise<IPhoneAccess> {
  if (!(await appleHealthAvailable().catch(() => false))) return 'unavailable';
  const hk = await loadHealthKit();
  const status = await hk.getRequestStatusForAuthorization({ toRead: IPHONE_HEALTH_TYPES });
  return status === hk.AuthorizationRequestStatus.shouldRequest ? 'notAsked' : 'asked';
}

/** Apple Health's own sheet, asking to read what an iPhone measures (never to write). */
export async function askForIPhoneHealth(): Promise<void> {
  const hk = await loadHealthKit();
  await hk.requestAuthorization({ toRead: IPHONE_HEALTH_TYPES });
}

type Identifier = (typeof IPHONE_HEALTH_TYPES)[number];

/** A statistics query's buckets, as figures in `scale`'d units, one per bucket from `start`. */
async function buckets(
  identifier: Identifier,
  statistic: 'cumulativeSum' | 'discreteAverage',
  unit: string,
  start: Date,
  end: Date,
  interval: { day: number } | { hour: number },
  count: number,
  scale: number,
  keyOf: (date: Date) => number,
): Promise<(number | null)[]> {
  const hk = await loadHealthKit();
  const results = await hk.queryStatisticsCollectionForQuantity(
    identifier,
    [statistic],
    start,
    interval,
    { filter: { date: { startDate: start, endDate: end } }, unit: unit as never },
  );
  const out: (number | null)[] = Array.from({ length: count }, () => null);
  for (const result of results) {
    if (!result.startDate) continue;
    const reading = statistic === 'cumulativeSum' ? result.sumQuantity : result.averageQuantity;
    const value = reading?.quantity;
    if (value === undefined || !Number.isFinite(value)) continue;
    const i = keyOf(new Date(result.startDate));
    if (i >= 0 && i < count) out[i] = value * scale;
  }
  return out;
}

/** Everything iPhone-only Health shows, from Apple Health on this phone. */
export async function readIPhoneHealth(now: Date): Promise<IPhoneHealthRead> {
  const today = startOfDay(now);
  const first = addDays(today, -(IPHONE_DAYS - 1));
  const dayIndex = (date: Date) =>
    Math.round((startOfDay(date).getTime() - first.getTime()) / 86_400_000);
  const hourCount = now.getHours() + 1;
  const hourIndex = (date: Date) =>
    startOfDay(date).getTime() === today.getTime() ? date.getHours() : -1;
  // A type that can't be read this time is left empty (not measured), never the whole page --
  // unless nothing at all could be read.
  let failed = 0;
  const empty = (count: number) => () => {
    failed += 1;
    return Array.from({ length: count }, (): number | null => null);
  };
  const daily = (
    identifier: Identifier,
    statistic: 'cumulativeSum' | 'discreteAverage',
    unit: string,
    scale = 1,
  ) =>
    buckets(
      identifier,
      statistic,
      unit,
      first,
      now,
      { day: 1 },
      IPHONE_DAYS,
      scale,
      dayIndex,
    ).catch(empty(IPHONE_DAYS));
  const hourly = (identifier: Identifier, unit: string, scale = 1) =>
    buckets(identifier, 'cumulativeSum', unit, today, now, { hour: 1 }, hourCount, scale, hourIndex)
      .catch(empty(hourCount))
      // An hour with nothing counted is a quiet hour on the chart.
      .then((values) => values.map((v) => v ?? 0));

  const hk = await loadHealthKit();
  const [
    steps,
    distanceKm,
    flights,
    walkingSpeedKmh,
    asymmetryPct,
    doubleSupportPct,
    stepsHours,
    distanceHours,
    flightsHours,
    steadinessSamples,
  ] = await Promise.all([
    daily('HKQuantityTypeIdentifierStepCount', 'cumulativeSum', 'count'),
    daily('HKQuantityTypeIdentifierDistanceWalkingRunning', 'cumulativeSum', 'm', 0.001),
    daily('HKQuantityTypeIdentifierFlightsClimbed', 'cumulativeSum', 'count'),
    daily('HKQuantityTypeIdentifierWalkingSpeed', 'discreteAverage', 'm/s', 3.6),
    daily('HKQuantityTypeIdentifierWalkingAsymmetryPercentage', 'discreteAverage', '%', 100),
    daily('HKQuantityTypeIdentifierWalkingDoubleSupportPercentage', 'discreteAverage', '%', 100),
    hourly('HKQuantityTypeIdentifierStepCount', 'count'),
    hourly('HKQuantityTypeIdentifierDistanceWalkingRunning', 'm', 0.001),
    hourly('HKQuantityTypeIdentifierFlightsClimbed', 'count'),
    hk
      .queryQuantitySamples('HKQuantityTypeIdentifierAppleWalkingSteadiness', {
        limit: 1,
        ascending: false,
        filter: { date: { startDate: first, endDate: now } },
        unit: '%',
      })
      .catch(() => {
        failed += 1;
        return [];
      }),
  ]);
  if (failed === 10) throw new Error('Apple Health couldn’t be read');
  const latest = steadinessSamples[0];
  return {
    days: { steps, distanceKm, flights, walkingSpeedKmh, asymmetryPct, doubleSupportPct },
    hours: { steps: stepsHours, distanceKm: distanceHours, flights: flightsHours },
    steadiness:
      latest && Number.isFinite(latest.quantity)
        ? { pct: latest.quantity * 100, at: new Date(latest.startDate) }
        : null,
  };
}
