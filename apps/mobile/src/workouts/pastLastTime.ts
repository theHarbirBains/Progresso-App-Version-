import { useCallback, useEffect, useRef, useState } from 'react';
import { recordQuietFailure } from '../lib/sentry';
import type { PreviousSession } from './lastTimePairing';
import { fetchPreviousPerformance } from './workoutQueries';

// Last Time on Log a Past Workout and Edit Workout (Harbir's call, 2026-12-02): each set row shows
// what the same set was the session before -- the first working set beside last time's first,
// and so on -- and a tap copies it in. Warm-ups and drops have none: last time's are never read
// (fetchPreviousPerformance leaves them out), as in the live workout's Last Time.

export {
  lastTimeValue,
  pairWithLastTime,
  previousPairs,
  previousSets,
  type LastTimeValue,
  type PreviousSession,
} from './lastTimePairing';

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
