import type { MeasurementType } from '../exercises/movementTypes';
import type { RepRange } from './progression';
import { bestLoggedSet, loggedSets } from './setValues';
import type { SetRecord } from './workoutQueries';

/** The rep range an exercise's top set is judged in, for one person; null where it isn't known. */
export type RangeFor = (exerciseId: string) => RepRange | null;

/** Nothing known: every top set is simply the heaviest. */
export const NO_RANGES: RangeFor = () => null;

/** One person's ranges: their own, and each exercise's exception. */
export interface RangeBook {
  personal: RepRange | null;
  exceptions: Map<string, RepRange>;
}

/** An exercise's range for this person: its exception, otherwise their own. */
export function rangeForBook(book: RangeBook | null | undefined): RangeFor {
  if (!book) return NO_RANGES;
  return (exerciseId) => book.exceptions.get(exerciseId) ?? book.personal;
}

/**
 * Whether a set's reps count toward a top set in this range (Harbir's call, 2026-12-05, after 200 x
 * 13 lost to 200 x 10): at least the range's bottom. Going past its top is a better set, never a
 * worse one -- only a set short of the range is left out.
 */
export function reachesRange(reps: number | null, range: RepRange): boolean {
  return reps !== null && reps >= range.min;
}

/** The heavier weighted set, as heavy going to more reps -- the first logged on a full tie. */
function heaviest(sets: SetRecord[]): SetRecord | null {
  let best: SetRecord | null = null;
  for (const set of sets) {
    const weight = set.weightKg ?? 0;
    const bestWeight = best?.weightKg ?? 0;
    if (
      !best ||
      weight > bestWeight ||
      (weight === bestWeight && (set.reps ?? 0) > (best.reps ?? 0))
    ) {
      best = set;
    }
  }
  return best;
}

/**
 * A workout's top set of an exercise (Harbir's calls, 2026-12-03 and 2026-12-05): for weight and
 * reps, the heaviest working set that reaches the person's rep range -- the exercise's own range
 * when it has one, otherwise theirs -- at least its bottom, past its top included (`reachesRange`);
 * with none reaching it, the heaviest of all, so every workout keeps a top set. As heavy, more reps
 * wins; the first one logged wins a full tie. Bodyweight and timed are unchanged: the most reps,
 * the longest hold. Null when nothing was logged.
 */
export function topLoggedSet(
  sets: SetRecord[],
  type: MeasurementType,
  range: RepRange | null,
): SetRecord | null {
  if (type !== 'weight_reps') return bestLoggedSet(sets, type);
  const working = loggedSets(sets, type);
  if (!range) return heaviest(working);
  return heaviest(working.filter((set) => reachesRange(set.reps, range))) ?? heaviest(working);
}
