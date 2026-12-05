import { useState } from 'react';
import { Alert } from 'react-native';
import { haptic } from '../design/haptics';
import { useAuth } from '../auth/AuthProvider';
import { announceWorkoutFinished } from '../lib/notificationsApi';
import { forgetLiveWorkout } from './liveWorkoutSession';
import {
  cancelWorkout,
  completeWorkout,
  fetchWorkoutDetail,
  type WorkoutDetail,
} from './workoutQueries';

/**
 * Finishing and cancelling the live workout (ActiveWorkoutScreen). Both ask first, as a group's
 * and a trainer's session do: a tap meant for something else never ends the workout. Nothing about
 * cardio -- it's added whenever the person likes.
 *
 * A trainer running a client's workout passes `endVia`: it's finished and discarded through the
 * trainer API (link-checked and recorded), and it was never announced as the trainer's own, so
 * there's nothing of theirs to forget.
 */
export function useEndLiveWorkout({
  workout,
  userId,
  activeWorkoutSplitId,
  endVia,
  readyToFinish,
  setError,
  onFinished,
  onCancelled,
}: {
  workout: WorkoutDetail | null;
  userId: string;
  activeWorkoutSplitId: string | null;
  /** A client's workout, run by their trainer: how it's finished and discarded. */
  endVia?: {
    complete: (workoutId: string) => Promise<unknown>;
    cancel: (workoutId: string) => Promise<unknown>;
  };
  /** Timers stopped, sets left empty asked about, and everything on the screen saved (useSetAutosave). */
  readyToFinish: () => Promise<boolean>;
  setError: (message: string | null) => void;
  /** Finished and saved: where it goes next. */
  onFinished: (workoutId: string) => void;
  /** Cancelled (or discarded with nothing in it): where it goes next. */
  onCancelled: () => void;
}) {
  const { session } = useAuth();
  const [completing, setCompleting] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  function confirmComplete() {
    if (!workout || completing) return;
    Alert.alert('Finish Workout?', 'Are you sure you want to finish this workout?', [
      { text: 'Keep Going', style: 'cancel' },
      { text: 'Finish Workout', onPress: () => void complete() },
    ]);
  }

  async function complete() {
    if (!workout || completing) return;
    setError(null);
    setCompleting(true);
    try {
      if (!(await readyToFinish())) {
        setCompleting(false);
        return;
      }
      // A workout with nothing finished in it is never saved -- it would only be an empty card in
      // history and in friends' feeds. Discarding it is offered instead.
      const saved = await fetchWorkoutDetail(workout.id);
      const finishedSets = saved.exercises.reduce(
        (count, exercise) => count + exercise.sets.filter((set) => set.completedAt).length,
        0,
      );
      const savedCardio = saved.cardio ?? [];
      // Cardio alone is a workout too.
      if (finishedSets === 0 && savedCardio.length === 0) {
        setCompleting(false);
        Alert.alert(
          'Nothing logged yet',
          "This workout has no finished sets or cardio, so there's nothing to save. Discard it?",
          [
            { text: 'Keep Going', style: 'cancel' },
            { text: 'Discard Workout', style: 'destructive', onPress: () => void cancel() },
          ],
        );
        return;
      }
      if (endVia) {
        await endVia.complete(workout.id);
      } else {
        await completeWorkout(workout.id);
        forgetLiveWorkout(userId, workout.id, activeWorkoutSplitId);
        // Your trainers hear of it (a trainer's own session for you, endVia, they ran).
        announceWorkoutFinished(session?.access_token, workout.id);
      }
      onFinished(workout.id);
    } catch (err) {
      // Finishing is the moment that matters most: one that didn't save is felt.
      haptic('error');
      setError(err instanceof Error ? err.message : 'Failed to complete workout');
      setCompleting(false);
    }
  }

  async function cancel() {
    if (!workout || cancelling) return;
    setError(null);
    setCancelling(true);
    try {
      // Soft-delete only -- never sets completed_at, so this workout never
      // enters history, never advances split progression, and never
      // affects PR/1RM data. See cancelWorkout's own comment.
      if (endVia) {
        await endVia.cancel(workout.id);
      } else {
        await cancelWorkout(workout.id);
        forgetLiveWorkout(userId, workout.id, activeWorkoutSplitId);
      }
      onCancelled();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to cancel workout');
      setCancelling(false);
    }
  }

  function confirmCancel() {
    if (!workout || cancelling) return;
    Alert.alert(
      'Cancel Workout',
      'This discards the current workout and everything logged in it. This cannot be undone.',
      [
        { text: 'Keep Going', style: 'cancel' },
        { text: 'Cancel Workout', style: 'destructive', onPress: cancel },
      ],
    );
  }

  return { completing, cancelling, confirmComplete, confirmCancel };
}
