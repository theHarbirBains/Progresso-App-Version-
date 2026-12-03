import type { MeasurementType } from '../exercises/movementTypes';
import type { RepRange } from './progression';
import { bestLoggedSet } from './setValues';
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
 * A workout's top set of an exercise (Harbir's call, 2026-12-03): for weight and reps, the
 * heaviest working set whose reps are in the person's rep range -- the exercise's own range when
 * it has one, otherwise theirs -- and with none in it, the heaviest of all, so every workout keeps
 * a top set. The first one logged wins a tie. Bodyweight and timed are unchanged: the most reps,
 * the longest hold. Null when nothing was logged.
 */
export function topLoggedSet(
  sets: SetRecord[],
  type: MeasurementType,
  range: RepRange | null,
): SetRecord | null {
  if (type !== 'weight_reps' || !range) return bestLoggedSet(sets, type);
  const inRange = sets.filter(
    (set) => set.reps !== null && set.reps >= range.min && set.reps <= range.max,
  );
  return bestLoggedSet(inRange, type) ?? bestLoggedSet(sets, type);
}
