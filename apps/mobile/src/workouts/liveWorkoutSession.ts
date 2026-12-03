import { rememberLiveWorkout } from '../feed/liveWorkoutMemory';
import { refreshNextWorkout } from '../widgets/nextWorkoutRefresh';
import { showNextWorkoutWidget } from '../widgets/widgetUpdates';
import { endWorkoutActivities, showWorkoutActivity } from '../widgets/workoutActivity';
import { forgetGuided } from './guidedWorkout';
import { clearLiveWorkoutDraft } from './liveWorkoutDraft';
import { clearSetTimers } from './setTimers';
import { fetchPreviousPerformance, type SetRecord, type WorkoutDetail } from './workoutQueries';

// What the live workout (ActiveWorkoutScreen) tells the rest of the phone as it opens and ends.

/** Each exercise's last finished session, by exercise id -- Last Time on its card. */
export type PreviousPerformance = Record<string, { performedAt: string; sets: SetRecord[] }>;

/**
 * Shows a workout going as it opens: on Feed at once, not "start your next workout" until Feed's
 * own check comes back (feed/liveWorkoutMemory.ts), and on the Lock Screen and the Next Workout
 * widget.
 */
export function announceLiveWorkout(userId: string, detail: WorkoutDetail) {
  rememberLiveWorkout(userId, {
    id: detail.id,
    name: detail.name,
    performedAt: detail.performedAt,
    completedAt: null,
    workoutSplitDayId: detail.workoutSplitDayId,
  });
  const liveUrl = `progresso://workouts/${detail.id}/live`;
  void showWorkoutActivity(
    `workout:${detail.id}`,
    { title: detail.name, kind: 'Your workout', startedAt: Date.parse(detail.performedAt) },
    liveUrl,
  );
  void showNextWorkoutWidget(
    {
      title: detail.name,
      kind: 'Your workout',
      startedAt: detail.performedAt,
      url: liveUrl,
    },
    null,
  );
}

/**
 * Everything a live workout keeps on the phone, let go once it's finished or cancelled: whether
 * it's guided, what was typed, its timers, Feed's note of it and the Lock Screen card -- and Next
 * Workout moves on.
 */
export function forgetLiveWorkout(
  userId: string,
  workoutId: string,
  activeWorkoutSplitId: string | null,
) {
  void forgetGuided(workoutId);
  void clearLiveWorkoutDraft(workoutId);
  void clearSetTimers(workoutId);
  rememberLiveWorkout(userId, null);
  void endWorkoutActivities();
  void refreshNextWorkout(userId, activeWorkoutSplitId);
}

/**
 * The last finished session of each exercise, never this workout's own (`workoutId` is left
 * out). An exercise whose history can't be read, or has none, is left out -- it's only ever
 * context, and never holds the workout up.
 */
export async function fetchPreviousPerformances(
  userId: string,
  exerciseIds: string[],
  workoutId: string,
): Promise<PreviousPerformance> {
  const entries = await Promise.all(
    Array.from(new Set(exerciseIds)).map(async (exerciseId) => {
      try {
        const previous = await fetchPreviousPerformance(userId, exerciseId, workoutId);
        return [exerciseId, previous] as const;
      } catch {
        return [exerciseId, null] as const;
      }
    }),
  );
  const found: PreviousPerformance = {};
  for (const [exerciseId, previous] of entries) {
    if (previous && previous.sets.length > 0) found[exerciseId] = previous;
  }
  return found;
}
