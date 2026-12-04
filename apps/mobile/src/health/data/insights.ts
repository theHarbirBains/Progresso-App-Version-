import { addDays, dayFromKey, dayKey } from '../../lib/dayKey';
import { hoursMinutes, type MetricInfo, type MetricKey } from '../preview/healthCatalog';
import { percentile, standingOf, usualBefore, usualSpec, type Standing } from './baselines';
import {
  hasData,
  hoursAfterSixPm,
  metricInfo,
  seriesOf,
  sourcesOf,
  type HealthSummary,
} from './healthSummary';
import { capitalised, SENTENCE_NAME } from './recovery';

// Insights (Phase 6 of the Health & Wearables brief -- docs/proposals/health-recovery, Harbir's
// calls, 2026-12-04): a few plain sentences about what the person's own data shows, each saying
// what it's drawn from. Each needs its minimum data and is said only when the difference is at
// least the metric's minimum width; each says what happened, never why or what to do ("after",
// never "because"), and none is good or bad. Worked out on the phone from what Health already reads
// and Progresso's own workouts. Pure.

export interface HealthInsight {
  id: string;
  icon: MetricInfo['icon'];
  title: string;
  /** What it's drawn from: "Sleep · 30 nights". */
  basis: string;
}

/** How many days running a signal is outside its usual before it's said. */
export const RUN_DAYS = 3;

/** The days the training-day insights look back over, today included. */
export const INSIGHT_DAYS = 30;

/** How many nights or days after each kind of day those insights need. */
export const MIN_EACH = 5;

/** The smallest difference in sleep after training and rest days that's said. */
export const SLEEP_DIFFERENCE_S = 20 * 60;

/** How close to the usual bedtime counts as on time: 30 minutes, in hours. */
const BEDTIME_WINDOW_H = 0.5;

/** How many nights a week needs before bedtimes are compared. */
const BEDTIME_MIN_NIGHTS = 5;

/** A bedtime's change, in nights, that's said. */
const BEDTIME_CHANGE = 2;

/** The signals whose days outside their usual are said. */
const RUN_KEYS: MetricKey[] = ['hrv', 'restingHr', 'respiratory', 'temperature'];

/** Each day with a finished workout, as a day key in the phone's time. */
export function trainingDaysOf(workouts: { performedAt: string }[]): Set<string> {
  return new Set(workouts.map((workout) => dayKey(new Date(workout.performedAt))));
}

function daysAgo(today: string, n: number): string {
  return dayKey(addDays(dayFromKey(today), -n));
}

function averageOf(values: number[]): number {
  return values.reduce((sum, v) => sum + v, 0) / values.length;
}

/** A signal outside its usual, the same way, for the days up to today (or yesterday, if today's isn't in). */
function outsideForDays(key: MetricKey, summary: HealthSummary): HealthInsight | null {
  const info = metricInfo(key, summary);
  const spec = usualSpec(info.stored);
  if (!spec) return null;
  const series = seriesOf(summary, info.stored);
  const sources = sourcesOf(summary, info.stored);
  const last = series.length - 1;
  let standing: Standing | null = null;
  let run = 0;
  for (let i = series[last] !== null ? last : last - 1; i >= 0; i -= 1) {
    const value = series[i];
    if (value === null || value === undefined) break;
    const { usual } = usualBefore(series, i, spec, sources);
    if (!usual) break;
    const here = standingOf(value, usual, spec);
    if (here === 'within' || (standing !== null && here !== standing)) break;
    standing = here;
    run += 1;
  }
  if (standing === null || run < RUN_DAYS) return null;
  return {
    id: `outside-${key}`,
    icon: info.icon,
    title: `${capitalised(info.sentence ?? SENTENCE_NAME[key]!)} has been ${standing} your usual for ${run} days.`,
    basis: `${info.short} · ${run} days against your usual`,
  };
}

/** Nights in bed within 30 minutes of the usual bedtime: the last 7 days against the 7 before. */
function bedtimes(summary: HealthSummary): HealthInsight | null {
  const nights = summary.nights.map((night) => ({
    day: night.day,
    bed: hoursAfterSixPm(night.start, night.day),
  }));
  const today = summary.days[summary.days.length - 1]!;
  const onTime = (from: string, to: string) => {
    let counted = 0;
    let within = 0;
    for (const night of nights) {
      if (night.day < from || night.day > to) continue;
      const since = daysAgo(night.day, 30);
      const before = nights
        .filter((n) => n.day >= since && n.day < night.day)
        .map((n) => n.bed)
        .sort((a, b) => a - b);
      if (before.length < 14) continue;
      counted += 1;
      if (Math.abs(night.bed - percentile(before, 0.5)) <= BEDTIME_WINDOW_H) within += 1;
    }
    return { counted, within };
  };
  const these = onTime(daysAgo(today, 6), today);
  const before = onTime(daysAgo(today, 13), daysAgo(today, 7));
  if (these.counted < BEDTIME_MIN_NIGHTS || before.counted < BEDTIME_MIN_NIGHTS) return null;
  if (Math.abs(these.within - before.within) < BEDTIME_CHANGE) return null;
  return {
    id: 'bedtime',
    icon: 'moon',
    title:
      `In bed within 30 min of your usual bedtime on ${these.within} of ${these.counted} nights ` +
      `in the last 7 days, ${these.within > before.within ? 'up' : 'down'} from ` +
      `${before.within} of ${before.counted} the 7 days before.`,
    basis: `Sleep · ${these.counted + before.counted} nights`,
  };
}

/** Values in the last 30 days, split by whether the day before had a workout. */
function afterTraining(
  values: { day: string; value: number }[],
  trainingDays: Set<string>,
  today: string,
): { training: number[]; rest: number[] } {
  const from = daysAgo(today, INSIGHT_DAYS - 1);
  const training: number[] = [];
  const rest: number[] = [];
  for (const { day, value } of values) {
    if (day < from || day > today) continue;
    (trainingDays.has(daysAgo(day, 1)) ? training : rest).push(value);
  }
  return { training, rest };
}

function sleepAfterTraining(
  summary: HealthSummary,
  trainingDays: Set<string>,
): HealthInsight | null {
  const today = summary.days[summary.days.length - 1]!;
  const { training, rest } = afterTraining(
    summary.nights.flatMap((night) =>
      night.asleepS !== null ? [{ day: night.day, value: night.asleepS }] : [],
    ),
    trainingDays,
    today,
  );
  if (training.length < MIN_EACH || rest.length < MIN_EACH) return null;
  const difference = averageOf(rest) - averageOf(training);
  if (Math.abs(difference) < SLEEP_DIFFERENCE_S) return null;
  return {
    id: 'sleep-after-training',
    icon: 'moon',
    title:
      `Over the last 30 days you slept ${hoursMinutes(difference)} longer after ` +
      (difference > 0
        ? 'rest days than after training days.'
        : 'training days than after rest days.'),
    basis: `Sleep · ${training.length + rest.length} nights`,
  };
}

function hrvAfterTraining(summary: HealthSummary, trainingDays: Set<string>): HealthInsight | null {
  const info = metricInfo('hrv', summary);
  const spec = usualSpec(info.stored)!;
  const today = summary.days[summary.days.length - 1]!;
  const series = seriesOf(summary, info.stored);
  const { training, rest } = afterTraining(
    series.flatMap((value, i) => (value !== null ? [{ day: summary.days[i]!, value }] : [])),
    trainingDays,
    today,
  );
  if (training.length < MIN_EACH || rest.length < MIN_EACH) return null;
  const difference = averageOf(training) - averageOf(rest);
  if (Math.abs(difference) < spec.minWidth) return null;
  return {
    id: 'hrv-after-training',
    icon: info.icon,
    title:
      `Over the last 30 days your HRV was ${Math.round(Math.abs(difference))} ms ` +
      `${difference < 0 ? 'lower' : 'higher'} the day after training than after rest days.`,
    basis: `HRV · ${training.length + rest.length} days`,
  };
}

/**
 * What there is to say, for the metrics someone's devices give: signals outside their usual
 * first, then bedtimes, then sleep and HRV after training days.
 */
export function insightsFor(
  summary: HealthSummary,
  trainingDays: Set<string>,
  available: MetricKey[],
): HealthInsight[] {
  const has = (key: MetricKey) =>
    available.includes(key) && hasData(summary, metricInfo(key, summary).stored);
  const found: (HealthInsight | null)[] = RUN_KEYS.filter(has).map((key) =>
    outsideForDays(key, summary),
  );
  if (available.includes('sleep')) {
    found.push(bedtimes(summary), sleepAfterTraining(summary, trainingDays));
  }
  if (has('hrv')) found.push(hrvAfterTraining(summary, trainingDays));
  return found.filter((insight): insight is HealthInsight => insight !== null);
}
