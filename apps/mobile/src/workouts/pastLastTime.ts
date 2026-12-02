import { useCallback, useEffect, useRef, useState } from 'react';
import type { MeasurementType } from '../exercises/movementTypes';
import { formatDuration } from '../lib/duration';
import { recordQuietFailure } from '../lib/sentry';
import { formatWeightKg } from '../lib/units';
import type { PastSetField } from './pastWorkoutDraft';
import { groupUnilateralSets } from './setInputDrafts';
import { fetchPreviousPerformance, type SetRecord } from './workoutQueries';

// Last Time on Log a Past Workout and Edit Workout (Harbir's call, 2026-12-02): each set row shows
// what the same set was the session before -- the first working set beside last time's first,
// and so on -- and a tap copies it in. Warm-ups and drops have none: last time's are never read
// (fetchPreviousPerformance leaves them out), as in the live workout's Last Time.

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

/** The start of a day, as an instant: a past workout's Last Time is a session before its day. */
export function startOfDayIso(date: Date): string {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).toISOString();
}

/**
 * Last Time for each exercise on the page: the owner's session before `before` (a logged
 * workout's day, or a saved one's own time, excluding itself), read once per exercise and date
 * as it's added or the date changes -- never on a timer. A read that fails shows nothing: Last
 * Time is a help, never in the way of logging.
 */
export function usePastLastTimes({
  ownerId,
  exerciseIds,
  before,
  excludeWorkoutId = null,
}: {
  ownerId: string | null;
  exerciseIds: string[];
  before: string | null;
  excludeWorkoutId?: string | null;
}): (exerciseId: string) => PreviousSession | null {
  const [found, setFound] = useState<Record<string, PreviousSession | null>>({});
  const asked = useRef(new Set<string>());
  const wanted = [...new Set(exerciseIds)].sort().join('|');

  useEffect(() => {
    if (!ownerId || !before || !wanted) return;
    for (const exerciseId of wanted.split('|')) {
      const key = `${exerciseId}@${before}`;
      if (asked.current.has(key)) continue;
      asked.current.add(key);
      // Any failure, even one thrown at once, is a quiet one: nothing shows.
      Promise.resolve()
        .then(() => fetchPreviousPerformance(ownerId, exerciseId, excludeWorkoutId, { before }))
        .then((session) => setFound((prev) => ({ ...prev, [key]: session })))
        .catch((error: unknown) => recordQuietFailure('pastWorkout.lastTime', error));
    }
  }, [ownerId, wanted, before, excludeWorkoutId]);

  return useCallback(
    (exerciseId: string) => (before ? (found[`${exerciseId}@${before}`] ?? null) : null),
    [found, before],
  );
}
