import type { MeasurementType } from '../exercises/movementTypes';
import type { RepRange } from './progression';
import { loggedSets } from './setValues';
import { reachesRange } from './topSetRule';
import type { SetRecord } from './workoutQueries';

/**
 * A PR (Harbir's call, 2026-12-03: "a PR can be used to identify a top set that was the best ever
 * top set ever recorded"): a workout's top set of an exercise that beats the best top set from
 * every earlier workout of it -- the best worked out as the top-set rule does (topLoggedSet): the
 * heaviest working set in the rep range for it, else the heaviest, a tie going to more reps.
 * Better means heavier, or as heavy for more reps; at bodyweight more reps, timed longer. A tie
 * isn't a PR, and nor is a first time: there's nothing earlier to beat. A PR is marked as it was
 * when set -- one beaten since stays a PR. A true one-rep max is a 1 Rep Max, never called a PR.
 *
 * One rule wherever a PR shows: the share card, Workout Detail, the live workout, Progress's Top
 * Sets and an exercise's own page, and PR Cheers.
 */

/** What a PR is weighed by: a set's own figures. */
export interface PRFigures {
  weightKg: number | null;
  reps: number | null;
  durationSeconds?: number | null;
}

/** The best top set so far: the best working set in the rep range, and the best of all. */
export interface BestTopSet<T extends PRFigures = PRFigures> {
  inRange: T | null;
  any: T | null;
}

export const NO_BEST_TOP_SET: BestTopSet<never> = { inRange: null, any: null };

// "In the range" for a top set: reaching it, past its top included (topSetRule's reachesRange).
const inRangeOf = (set: PRFigures, type: MeasurementType, range: RepRange | null) =>
  type === 'weight_reps' && range !== null && reachesRange(set.reps, range);

/** Which of two sets is better: heavier, then more reps; at bodyweight more reps; timed longer. */
function compare(a: PRFigures, b: PRFigures, type: MeasurementType): number {
  switch (type) {
    case 'weight_reps':
      return (a.weightKg ?? 0) - (b.weightKg ?? 0) || (a.reps ?? 0) - (b.reps ?? 0);
    case 'bodyweight':
      return (a.reps ?? 0) - (b.reps ?? 0);
    case 'timed':
      return (a.durationSeconds ?? 0) - (b.durationSeconds ?? 0);
  }
}

/** The best top set once these working sets are counted too (the first one wins a tie). */
export function withSets<T extends PRFigures>(
  best: BestTopSet<T>,
  sets: readonly T[],
  type: MeasurementType,
  range: RepRange | null,
): BestTopSet<T> {
  let { inRange, any } = best;
  for (const set of sets) {
    if (!any || compare(set, any, type) > 0) any = set;
    if (inRangeOf(set, type, range) && (!inRange || compare(set, inRange, type) > 0)) {
      inRange = set;
    }
  }
  return { inRange, any };
}

/** Whether a top set beats the best top set before it -- a PR. */
export function beatsBestTopSet(
  type: MeasurementType,
  topSet: PRFigures,
  best: BestTopSet,
  range: RepRange | null,
): boolean {
  const before = best.inRange ?? best.any;
  if (!before) return false;
  // A top set in the range is the better one: one out of it never beats it.
  if (best.inRange && !inRangeOf(topSet, type, range)) return false;
  return compare(topSet, before, type) > 0;
}

/** Whether a workout's top set was a PR, against every set of the exercise from earlier workouts. */
export function isTopSetPR(
  type: MeasurementType,
  topSet: SetRecord,
  earlier: readonly SetRecord[],
  range: RepRange | null,
): boolean {
  const working = loggedSets([...earlier], type);
  return beatsBestTopSet(type, topSet, withSets(NO_BEST_TOP_SET, working, type, range), range);
}

/**
 * An exercise's history, oldest first -- each workout's working sets and its top set -- as a PR
 * each: whether that workout's top set beat every one before it, when it was set.
 */
export function topSetPRFlags<T extends PRFigures>(
  occurrences: readonly { topSet: T | null; sets: readonly T[] }[],
  type: MeasurementType,
  range: RepRange | null,
): boolean[] {
  let best: BestTopSet<T> = NO_BEST_TOP_SET;
  return occurrences.map(({ topSet, sets }) => {
    const pr = topSet !== null && beatsBestTopSet(type, topSet, best, range);
    best = withSets(best, sets, type, range);
    return pr;
  });
}
