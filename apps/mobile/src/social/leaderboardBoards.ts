import { MUSCLE_GROUP_LABELS, MUSCLE_GROUPS, type MuscleGroup } from '../exercises/muscleGroups';
import type { LeaderboardMetric } from '../lib/api';
import { fromKg } from '../lib/units';

// The friends leaderboard's boards (Harbir's call, 2026-12-03): what each ranks by, in one row of
// chips, and how its figure reads. Pure.

/** The boards, in the chip row's order. */
export const LEADERBOARD_BOARDS: readonly { metric: LeaderboardMetric; label: string }[] = [
  { metric: 'ap', label: 'Rank' },
  { metric: 'volume', label: 'Weight' },
  { metric: 'sets', label: 'Sets' },
  { metric: 'workouts', label: 'Workouts' },
  { metric: 'muscle', label: 'Muscle' },
];

/** The muscle groups a muscle board can rank -- every one but Full Body and Other. */
export const LEADERBOARD_MUSCLES: readonly MuscleGroup[] = MUSCLE_GROUPS.filter(
  (group) => group !== 'full_body' && group !== 'other',
);

export function muscleLabel(muscle: string): string {
  return MUSCLE_GROUP_LABELS[muscle as MuscleGroup] ?? muscle;
}

const count = (n: number) => Math.round(n).toLocaleString('en-US');
const plural = (n: number, one: string, many: string) => (Math.round(n) === 1 ? one : many);

/** A board's figure as it reads on a row: "2,250 AP", "48,210 lb", "312 sets", "14 workouts". */
export function leaderboardValue(
  metric: LeaderboardMetric,
  value: number,
  weightUnit: 'kg' | 'lb',
): string {
  switch (metric) {
    case 'ap':
      return `${count(value)} AP`;
    case 'volume':
      return `${count(fromKg(value, weightUnit))} ${weightUnit}`;
    case 'workouts':
      return `${count(value)} ${plural(value, 'workout', 'workouts')}`;
    default:
      return `${count(value)} ${plural(value, 'set', 'sets')}`;
  }
}
