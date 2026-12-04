import type { MeasurementType } from '../exercises/movementTypes';
import type { RepRange } from '../workouts/progression';
import { loggedSets } from '../workouts/setValues';
import type { SetRecord } from '../workouts/workoutQueries';

/**
 * NEW PB on the share card (Harbir's call, 2026-12-03): a workout's top set of an exercise that
 * beats the best top set from every earlier workout of it -- the best worked out as Progress's
 * Top Sets does (computeTopSets): the heaviest working set in the rep range for it, else the
 * heaviest, a tie going to more reps. Better means heavier, or as heavy for more reps;
 * at bodyweight more reps, timed longer. A tie isn't a new best, and nor is a first time: there's
 * nothing earlier to beat. Never called a PR -- in Progresso that's a true one-rep max.
 */
export function isNewBest(
  type: MeasurementType,
  current: SetRecord,
  earlier: readonly SetRecord[],
  range: RepRange | null,
): boolean {
  const inRange = (set: SetRecord) =>
    type === 'weight_reps' &&
    range !== null &&
    set.reps !== null &&
    set.reps >= range.min &&
    set.reps <= range.max;
  // The earlier sets that could be a top set: working sets, in the range where any are.
  const working = loggedSets([...earlier], type);
  const ranged = working.filter(inRange);
  const pool = ranged.length > 0 ? ranged : working;
  let before: SetRecord | null = null;
  for (const set of pool) if (!before || compare(set, before, type) > 0) before = set;
  if (!before) return false;
  // A top set in the range is the better one: one out of it never beats it.
  if (inRange(before) && !inRange(current)) return false;
  return compare(current, before, type) > 0;
}

/** Which of two sets is better: heavier, then more reps; at bodyweight more reps; timed longer. */
function compare(a: SetRecord, b: SetRecord, type: MeasurementType): number {
  switch (type) {
    case 'weight_reps':
      return (a.weightKg ?? 0) - (b.weightKg ?? 0) || (a.reps ?? 0) - (b.reps ?? 0);
    case 'bodyweight':
      return (a.reps ?? 0) - (b.reps ?? 0);
    case 'timed':
      return (a.durationSeconds ?? 0) - (b.durationSeconds ?? 0);
  }
}
