import { useEffect, useState } from 'react';
import { recordQuietFailure } from '../lib/sentry';
import { computeNextWorkout } from './nextWorkout';
import {
  fetchLastWorkoutSplitDayId,
  fetchWorkoutSplitDetail,
  type WorkoutSplitDay,
} from './workoutSplitQueries';

export interface LogSplitDays {
  splitName: string;
  /** The active split's days, in order. */
  days: WorkoutSplitDay[];
  /** The day up next, as Start Workout and Feed say -- marked Next. */
  nextDayId: string | null;
}

/**
 * Log a Past Workout's "Which Workout?": the active split's days and the one up next, read as the
 * page opens (a section page opens fresh) -- the split and the last day done, side by side, as
 * fetchNextWorkout reads them. Null with no active split, while it's read, or when the read fails
 * (the page still logs a workout without a day).
 */
export function useLogSplitDays(
  userId: string | null,
  activeSplitId: string | null,
): LogSplitDays | null {
  const [split, setSplit] = useState<LogSplitDays | null>(null);

  useEffect(() => {
    setSplit(null);
    if (!userId || !activeSplitId) return;
    let live = true;
    Promise.all([fetchWorkoutSplitDetail(activeSplitId), fetchLastWorkoutSplitDayId(userId)])
      .then(([detail, lastDayId]) => {
        if (!live) return;
        const days = [...detail.days].sort((a, b) => a.orderIndex - b.orderIndex);
        setSplit({
          splitName: detail.name,
          days,
          nextDayId: computeNextWorkout(detail, lastDayId)?.day.id ?? null,
        });
      })
      .catch((error: unknown) => recordQuietFailure('logPastWorkout.splitDays', error));
    return () => {
      live = false;
    };
  }, [userId, activeSplitId]);

  return split;
}
