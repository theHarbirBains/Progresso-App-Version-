import { formatCardioTime } from '../cardio/cardioActivities';
import { fromKg, roundWeight } from '../lib/units';
import { formatCardDuration } from '../workouts/workoutFormat';
import type { ShareCardData } from './shareCardData';

/**
 * The share card's templates (Harbir's redesign, 2026-12-03, after his four references): the
 * workout's figures laid four ways over its background -- one headline in the middle (Spotlight),
 * a row along the foot beside the brand (Band), a column up the left (Stack), the brand centred
 * over a row of four (Footer) -- and a fifth of its own, every exercise's top set (Top Sets), which
 * comes first (Harbir's call, 2026-12-03: the card with the top sets on it at the front).
 */
export type ShareTemplateId = 'spotlight' | 'band' | 'stack' | 'footer' | 'top-sets';

export const SHARE_TEMPLATES: readonly { id: ShareTemplateId; name: string }[] = [
  { id: 'top-sets', name: 'Top Sets' },
  { id: 'spotlight', name: 'Spotlight' },
  { id: 'band', name: 'Band' },
  { id: 'stack', name: 'Stack' },
  { id: 'footer', name: 'Footer' },
];

export function isShareTemplateId(value: unknown): value is ShareTemplateId {
  return SHARE_TEMPLATES.some((template) => template.id === value);
}

export type ShareStatKey = 'weight' | 'reps' | 'sets' | 'time' | 'cardio';

export interface ShareStat {
  key: ShareStatKey;
  label: string;
  value: string;
}

const plural = (n: number, one: string, many: string) =>
  `${n.toLocaleString()} ${n === 1 ? one : many}`;

/** Total volume in the person's unit, whole: "1,275". */
export function volumeFigure(kg: number, unit: 'kg' | 'lb'): string {
  return Math.round(roundWeight(fromKg(kg, unit))).toLocaleString();
}

/**
 * Every figure the workout has, by key -- each only where it has one: a workout of cardio alone
 * has no weight, reps or sets, and a duration never logged is left out, never 0.
 */
function statsByKey(data: ShareCardData, unit: 'kg' | 'lb'): Map<ShareStatKey, ShareStat> {
  const stats = new Map<ShareStatKey, ShareStat>();
  if (data.totalVolumeKg > 0) {
    stats.set('weight', {
      key: 'weight',
      label: 'Weight Lifted',
      value: `${volumeFigure(data.totalVolumeKg, unit)} ${unit}`,
    });
  }
  if (data.totalReps > 0) {
    stats.set('reps', {
      key: 'reps',
      label: 'Reps Logged',
      value: plural(data.totalReps, 'rep', 'reps'),
    });
  }
  if (data.totalSets > 0) {
    stats.set('sets', {
      key: 'sets',
      label: 'Sets Logged',
      value: plural(data.totalSets, 'set', 'sets'),
    });
  }
  if (data.durationMinutes !== null) {
    stats.set('time', {
      key: 'time',
      label: 'Workout Time',
      value: formatCardDuration(data.durationMinutes),
    });
  }
  if (data.cardioSeconds > 0) {
    stats.set('cardio', {
      key: 'cardio',
      label: 'Cardio',
      value: formatCardioTime(data.cardioSeconds),
    });
  }
  return stats;
}

/** Each template's figures, in its reference's order -- what it hasn't got, the next one fills. */
const ORDER: Record<
  Exclude<ShareTemplateId, 'spotlight'>,
  { keys: ShareStatKey[]; count: number }
> = {
  band: { keys: ['weight', 'reps', 'sets', 'time', 'cardio'], count: 3 },
  stack: { keys: ['weight', 'reps', 'sets', 'time', 'cardio'], count: 4 },
  footer: { keys: ['weight', 'time', 'reps', 'sets', 'cardio'], count: 4 },
  'top-sets': { keys: ['time', 'sets', 'weight', 'cardio', 'reps'], count: 3 },
};

/** The figures a template shows, in its order. */
export function templateStats(
  template: Exclude<ShareTemplateId, 'spotlight'>,
  data: ShareCardData,
  unit: 'kg' | 'lb',
): ShareStat[] {
  const stats = statsByKey(data, unit);
  const { keys, count } = ORDER[template];
  return keys
    .map((key) => stats.get(key))
    .filter((stat): stat is ShareStat => stat !== undefined)
    .slice(0, count);
}

/**
 * Spotlight's one figure and its words: the weight lifted ("1,275" -- "pounds lifted"), else the
 * reps, else the cardio's minutes, else the workout's, else its sets.
 */
export function spotlightHeadline(
  data: ShareCardData,
  unit: 'kg' | 'lb',
): { figure: string; words: string } {
  if (data.totalVolumeKg > 0) {
    return {
      figure: volumeFigure(data.totalVolumeKg, unit),
      words: unit === 'lb' ? 'pounds lifted' : 'kilograms lifted',
    };
  }
  if (data.totalReps > 0) {
    return {
      figure: data.totalReps.toLocaleString(),
      words: data.totalReps === 1 ? 'rep logged' : 'reps logged',
    };
  }
  if (data.cardioSeconds > 0) {
    const minutes = Math.max(1, Math.round(data.cardioSeconds / 60));
    return {
      figure: String(minutes),
      words: minutes === 1 ? 'minute of cardio' : 'minutes of cardio',
    };
  }
  if (data.durationMinutes !== null && data.durationMinutes > 0) {
    return {
      figure: String(data.durationMinutes),
      words: data.durationMinutes === 1 ? 'minute trained' : 'minutes trained',
    };
  }
  return {
    figure: String(data.totalSets),
    words: data.totalSets === 1 ? 'set logged' : 'sets logged',
  };
}
