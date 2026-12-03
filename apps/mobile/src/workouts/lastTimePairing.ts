import type { MeasurementType } from '../exercises/movementTypes';
import { formatDuration } from '../lib/duration';
import { formatWeightKg } from '../lib/units';
import type { PastSetField } from './pastWorkoutDraft';
import { groupUnilateralSets } from './setInputDrafts';
import type { SetRecord } from './workoutQueries';

// Each set beside last time's -- the k-th working set beside last time's k-th (warm-ups and
// drops never compared) -- and how one of last time's sets reads and copies in. Pure, so the live
// workout's exercise card and Log a Past Workout share it without reading anything
// (pastLastTime.ts reads last time for the past-workout pages).

/** The session before, with its working sets in order. */
export interface PreviousSession {
  performedAt: string;
  sets: SetRecord[];
}

/** A set of last time's, as its LAST cell shows it and as it copies into a set. */
export interface LastTimeValue {
  display: string;
  values: Partial<Record<PastSetField, string>>;
}

/** How one of last time's sets reads and copies, by what the exercise records; null if it has none. */
export function lastTimeValue(
  set: SetRecord,
  type: MeasurementType,
  unit: 'kg' | 'lb',
): LastTimeValue | null {
  switch (type) {
    case 'timed': {
      if (set.durationSeconds == null) return null;
      const time = formatDuration(set.durationSeconds);
      return { display: time, values: { duration: time } };
    }
    case 'bodyweight':
      if (set.reps == null) return null;
      return {
        display: `${set.reps} ${set.reps === 1 ? 'rep' : 'reps'}`,
        values: { reps: String(set.reps) },
      };
    default: {
      if (set.weightKg == null || set.reps == null) return null;
      const weight = formatWeightKg(set.weightKg, unit);
      return { display: `${weight}×${set.reps}`, values: { weight, reps: String(set.reps) } };
    }
  }
}

/**
 * Each row beside last time's: the k-th working row gets last time's k-th set (or pair), a
 * warm-up or a drop none, and a row past what last time had none. `rows` in their order.
 */
export function pairWithLastTime<T>(
  rows: { isWarmup?: boolean; isDrop?: boolean }[],
  previous: T[],
): (T | null)[] {
  let next = 0;
  return rows.map((row) => {
    if (row.isWarmup || row.isDrop) return null;
    const match = previous[next] ?? null;
    next += 1;
    return match;
  });
}

/** Last time's sets in order: each set, or for a unilateral exercise each left/right pair. */
export function previousSets(previous: PreviousSession): SetRecord[] {
  return [...previous.sets].sort((a, b) => a.setIndex - b.setIndex);
}

export function previousPairs(previous: PreviousSession): { left: SetRecord; right: SetRecord }[] {
  return groupUnilateralSets(previous.sets);
}
