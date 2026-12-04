import type { RootStackParamList } from '../navigation/types';
import { markGuided } from './guidedWorkout';
import { applyPlanToWorkout, fetchDayPlan } from './splitPlanQueries';
import { createWorkout, type CreateWorkoutResult, type WorkoutSummary } from './workoutQueries';

export type StartedWorkout =
  /** One is already open (a person has one at a time): resume it instead. */
  | { type: 'conflict'; existingWorkout: WorkoutSummary }
  /** Started: where the live workout opens. */
  | { type: 'started'; params: RootStackParamList['ActiveWorkout'] };

/**
 * Opens the workout itself, tagged with its day where it has one: the person's own (createWorkout),
 * or a trainer's live session for a client (trainer/clientLiveWorkout.ts).
 */
export type OpenWorkout = (name: string, dayId: string | undefined) => Promise<CreateWorkoutResult>;

/**
 * Starts a workout -- a split day's, tagged with that day and with the day's plan copied in as it
 * starts (splitPlanQueries.ts), or an improvised one with no day -- and says where the live
 * workout opens. Shared by Start Workout and the Workouts tab's Next Workout, so both start a day
 * the same way -- and a trainer starting a client's day too (`open`). A plan that only partly
 * copies still starts the workout; the live workout says what didn't make it.
 */
export async function startPlannedWorkout(
  userId: string,
  name: string,
  dayId: string | undefined,
  open: OpenWorkout = (workoutName, workoutDayId) =>
    createWorkout(userId, workoutName, workoutDayId),
): Promise<StartedWorkout> {
  const plan = dayId ? await fetchDayPlan(dayId) : [];
  const result = await open(name, dayId);
  if (result.type === 'conflict') {
    return { type: 'conflict', existingWorkout: result.existingWorkout };
  }
  // A day the workout couldn't be tagged with (saved as none) starts as the usual live workout.
  const guided = plan.length > 0 && result.workout.workoutSplitDayId !== null;
  let planError: string | undefined;
  try {
    // A planned day is a guided workout (guidedWorkout.ts): it starts on the plan's first exercise
    // with one set ready, and the rest of the plan waits in Up Next.
    if (guided) {
      await markGuided(result.workout.id);
      await applyPlanToWorkout(result.workout.id, plan.slice(0, 1), 1);
    }
  } catch (err) {
    // The workout has started; what was added stays, and the live workout says the rest
    // didn't make it, so it can be added by hand.
    planError = `Not all of this day's plan could be added (${err instanceof Error ? err.message : 'unknown error'}). Add the rest with Add Exercise.`;
  }
  return {
    type: 'started',
    params: {
      workoutId: result.workout.id,
      ...(guided ? { planned: true } : {}),
      ...(planError ? { planError } : {}),
    },
  };
}
