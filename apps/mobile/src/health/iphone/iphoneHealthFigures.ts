import { addDays, startOfDay } from '../../lib/dayKey';
import {
  STANDING_WORDS,
  standingOf,
  usualBefore,
  usualSpec,
  type Usual,
  type UsualSpec,
} from '../data/baselines';
import { capitalised } from '../data/recovery';
import type { IPhoneHealthRead } from './iphoneHealthRead';

// iPhone-only Health's figures (Phase 5 of the Health & Wearables brief), worked out from what
// Apple Health has on the phone (iphoneHealthRead.ts) -- pure. What an iPhone measures by itself:
// activity (steps, walking and running distance, flights climbed) and how someone walks (walking
// speed, steadiness, asymmetry, double support time). No sleep and no heart: an iPhone alone can't
// measure them reliably. A figure that isn't there says why, never 0. Comparisons are only with
// the days before (Harbir's call, 2026-12-04) and never judged good or bad: today against your
// usual (Phase 6, the 30 days before -- a count against your typical day, as it isn't over yet),
// or the 7 days before while that's learned; a week or month against the one before.

export type HealthPeriod = 'day' | 'week' | 'month';

export type MetricKey =
  'steps' | 'distance' | 'flights' | 'walkingSpeed' | 'steadiness' | 'asymmetry' | 'doubleSupport';

export interface MetricInfo {
  name: string;
  /** One short line on what it is -- mobility only, where the name alone doesn't say. */
  what?: string;
  unit: string;
  icon: 'activity' | 'map-pin' | 'trending-up' | 'navigation' | 'anchor' | 'git-commit' | 'pause';
  /** Decimal places shown. */
  digits: number;
}

export const METRIC_INFO: Record<MetricKey, MetricInfo> = {
  steps: { name: 'Steps', unit: 'steps', icon: 'activity', digits: 0 },
  distance: { name: 'Walking + Running', unit: 'km', icon: 'map-pin', digits: 1 },
  flights: { name: 'Flights Climbed', unit: 'flights', icon: 'trending-up', digits: 0 },
  walkingSpeed: {
    name: 'Walking Speed',
    what: 'Your usual pace on flat ground',
    unit: 'km/h',
    icon: 'navigation',
    digits: 1,
  },
  steadiness: {
    name: 'Walking Steadiness',
    what: 'Your balance as you walk',
    unit: '%',
    icon: 'anchor',
    digits: 0,
  },
  asymmetry: {
    name: 'Walking Asymmetry',
    what: 'Steps faster on one side',
    unit: '%',
    icon: 'git-commit',
    digits: 1,
  },
  doubleSupport: {
    name: 'Double Support Time',
    what: 'Time with both feet down',
    unit: '%',
    icon: 'pause',
    digits: 1,
  },
};

/** A change against the days before -- never judged as good or bad. */
export interface Change {
  direction: 'up' | 'down' | 'same';
  text: string;
}

/** One metric over one period: its figure, its chart, and how it compares. */
export interface PeriodFigures {
  /** The day's figure, or the period's daily average; null when it wasn't measured. */
  value: number | null;
  /** A total for the period, where one means something (steps this week). */
  total?: number;
  /** The chart's columns, oldest first (null where a day has nothing). */
  chart: (number | null)[];
  /** Under the chart: its start, middle and end. */
  axis: [string, string, string];
  /** The figure against what it's compared with (1 = the same), for the steps ring. */
  ratio: number | null;
  /** What the ratio is of: "of your typical day". */
  ratioLabel: string;
  change: Change | null;
  /** Their usual range, for a chart of days. */
  band?: [number, number];
  /** Why there's no figure, when there isn't one. */
  missing?: string;
}

export const PERIOD_CAPTION: Record<HealthPeriod, string> = {
  day: 'Today',
  week: 'Last 7 days · daily average',
  month: 'Last 30 days · daily average',
};

/** What the steps ring's percentage is of, per period -- today's, once there's a usual, is of the typical day. */
export const RATIO_LABEL: Record<HealthPeriod, string> = {
  day: 'of your 7-day average',
  week: 'of the 7 days before',
  month: 'of the 30 days before',
};

const PERIOD_DAYS: Record<Exclude<HealthPeriod, 'day'>, number> = { week: 7, month: 30 };

function average(values: (number | null)[]): number | null {
  const present = values.filter((v): v is number => v !== null);
  return present.length > 0 ? present.reduce((sum, v) => sum + v, 0) / present.length : null;
}

function round(value: number, digits: number): number {
  const scale = 10 ** digits;
  return Math.round(value * scale) / scale;
}

function hourLabel(hour: number): string {
  if (hour === 0) return '12 AM';
  if (hour === 12) return '12 PM';
  return hour < 12 ? `${hour} AM` : `${hour - 12} PM`;
}

function dayAxis(now: Date, days: number): [string, string, string] {
  const today = startOfDay(now);
  const label = (date: Date) =>
    days <= 7
      ? date.toLocaleDateString('en-US', { weekday: 'short' })
      : date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  return [
    label(addDays(today, -(days - 1))),
    label(addDays(today, -Math.floor((days - 1) / 2))),
    'Today',
  ];
}

type Series = keyof IPhoneHealthRead['days'];

const SERIES: Record<Exclude<MetricKey, 'steadiness'>, Series> = {
  steps: 'steps',
  distance: 'distanceKm',
  flights: 'flights',
  walkingSpeed: 'walkingSpeedKmh',
  asymmetry: 'asymmetryPct',
  doubleSupport: 'doubleSupportPct',
};

const COUNTED: MetricKey[] = ['steps', 'distance', 'flights'];

/** "640 more than your 7-day average", "0.1 km/h below the 7 days before" -- or level. */
function changeFor(
  metric: MetricKey,
  period: HealthPeriod,
  value: number,
  compared: number,
  than: string = period === 'day' ? 'your 7-day average' : `the ${PERIOD_DAYS[period]} days before`,
): Change {
  const info = METRIC_INFO[metric];
  const counted = COUNTED.includes(metric);
  // A count by the day: the difference itself; over a week or month, as a share.
  const share = counted && period !== 'day';
  const difference = share
    ? Math.round(((value - compared) / compared) * 100)
    : round(value - compared, info.digits);
  if (difference === 0 || !Number.isFinite(difference)) {
    return { direction: 'same', text: `Level with ${than}` };
  }
  const direction = difference > 0 ? 'up' : 'down';
  const size = Math.abs(difference);
  if (counted) {
    const amount = share
      ? `${size}%`
      : metric === 'distance'
        ? `${size.toFixed(info.digits)} km`
        : size.toLocaleString('en-US');
    const word = difference > 0 ? 'more' : metric === 'distance' ? 'less' : 'fewer';
    return { direction, text: `${amount} ${word} than ${than}` };
  }
  const unit = info.unit === '%' ? ' points' : ` ${info.unit}`;
  return {
    direction,
    text: `${size.toFixed(info.digits)}${unit} ${difference > 0 ? 'above' : 'below'} ${than}`,
  };
}

/** "Within your usual · 4.6–5.1 km/h". */
function againstUsual(metric: MetricKey, value: number, usual: Usual, spec: UsualSpec): Change {
  const info = METRIC_INFO[metric];
  const standing = standingOf(value, usual, spec);
  const unit = info.unit === '%' ? '%' : ` ${info.unit}`;
  return {
    direction: standing === 'above' ? 'up' : standing === 'below' ? 'down' : 'same',
    text:
      `${capitalised(STANDING_WORDS[standing])} · ` +
      `${usual.low.toFixed(info.digits)}–${usual.high.toFixed(info.digits)}${unit}`,
  };
}

/** A metric's figures for a period, from what was read. */
export function figuresFor(
  metric: Exclude<MetricKey, 'steadiness'>,
  period: HealthPeriod,
  read: IPhoneHealthRead,
  now: Date,
): PeriodFigures {
  const counted = COUNTED.includes(metric);
  const series = read.days[SERIES[metric]];
  const last = series.length - 1;
  const spec = usualSpec(SERIES[metric])!;
  const { usual } = usualBefore(series, last, spec);
  if (period === 'day') {
    const value = series[last] ?? null;
    const hours =
      metric === 'steps'
        ? read.hours.steps
        : metric === 'distance'
          ? read.hours.distanceKm
          : metric === 'flights'
            ? read.hours.flights
            : [];
    // A count isn't over until the day is: against the typical day, never yet "below your usual".
    const compared =
      (counted ? usual?.typical : undefined) ?? average(series.slice(last - 7, last));
    const hourCount = Math.max(1, hours.length);
    const change =
      value === null
        ? null
        : usual && !counted
          ? againstUsual(metric, value, usual, spec)
          : compared
            ? changeFor(
                metric,
                period,
                value,
                compared,
                usual ? 'your typical day' : 'your 7-day average',
              )
            : null;
    return {
      value,
      chart: counted ? hours : [],
      axis: [hourLabel(0), hourLabel(Math.floor((hourCount - 1) / 2)), 'Now'],
      ratio: value !== null && compared ? value / compared : null,
      ratioLabel: counted && usual ? 'of your typical day' : RATIO_LABEL.day,
      change,
      missing:
        value === null
          ? counted
            ? 'Nothing counted yet today'
            : 'Not measured yet today'
          : undefined,
    };
  }
  const days = PERIOD_DAYS[period];
  const these = series.slice(series.length - days);
  const before = series.slice(series.length - days * 2, series.length - days);
  const value = average(these);
  const compared = average(before);
  const total = counted ? these.reduce<number>((sum, v) => sum + (v ?? 0), 0) : undefined;
  return {
    value,
    total: metric === 'steps' && value !== null ? Math.round(total ?? 0) : undefined,
    chart: these,
    axis: dayAxis(now, days),
    ratio: value !== null && compared ? value / compared : null,
    ratioLabel: RATIO_LABEL[period],
    change: value !== null && compared ? changeFor(metric, period, value, compared) : null,
    band: usual ? [usual.low, usual.high] : undefined,
    missing:
      value === null
        ? counted
          ? 'Nothing counted in these days'
          : 'Needs some walking with your iPhone in a pocket'
        : undefined,
  };
}

/** Whether Apple Health gave anything at all: with nothing, the page is one card, not empty tiles. */
export function anythingRead(read: IPhoneHealthRead): boolean {
  return (
    (Object.values(read.days) as (number | null)[][]).some((series) =>
      series.some((v) => v !== null),
    ) || read.steadiness !== null
  );
}

/** When steadiness was last worked out: "Worked out Monday", "Worked out Nov 28". */
export function steadinessWhen(at: Date, now: Date): string {
  const days = Math.round((startOfDay(now).getTime() - startOfDay(at).getTime()) / 86_400_000);
  if (days <= 0) return 'Worked out today';
  if (days === 1) return 'Worked out yesterday';
  return days < 7
    ? `Worked out ${at.toLocaleDateString('en-US', { weekday: 'long' })}`
    : `Worked out ${at.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`;
}
