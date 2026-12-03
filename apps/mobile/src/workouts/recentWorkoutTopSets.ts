import { measurementTypeOf, type MeasurementType } from '../exercises/movementTypes';
import { loggedSets, setValuesOf } from './setValues';
import { NO_RANGES, topLoggedSet, type RangeFor } from './topSetRule';
import type { WorkoutExerciseWithSets } from './workoutQueries';
type ExerciseWithSets = Pick<
  WorkoutExerciseWithSets,
  | 'exerciseId'
  | 'exerciseName'
  | 'photoUrl'
  | 'gym'
  | 'grip'
  | 'attachment'
  | 'sets'
  | 'measurementType'
>;

export interface WorkoutTopSet {
  exerciseId: string;
  exerciseName: string;
  /** The exercise's machine photo, or null when it has none -- shown beside the top set only when present. */
  photoUrl: string | null;
  /** Its gym and handle, when it has them -- under its name, as the Exercise Library shows them. */
  gym?: string | null;
  grip?: string | null;
  attachment?: string | null;
  /** What the exercise was logged as. Absent means weight and reps (data from before measurement types). */
  measurementType?: MeasurementType;
  /** Weight and reps: the heaviest set. Null for a bodyweight or timed exercise. */
  weightKg: number | null;
  /** Null for a timed exercise. */
  reps: number | null;
  /** A timed exercise's longest set, in seconds. */
  durationSeconds?: number | null;
}

/**
 * One entry per exercise in a workout with a logged set -- its top set for what it measures:
 * for weight and reps the heaviest within the owner's rep range, else the heaviest (topLoggedSet,
 * by `rangeFor`); the most reps at bodyweight, the longest when timed. Exercises with no
 * completed set are omitted entirely, never a placeholder. Kept in the workout's own exercise
 * order.
 */
export function computeWorkoutTopSets(
  exercises: ExerciseWithSets[],
  rangeFor: RangeFor = NO_RANGES,
): WorkoutTopSet[] {
  const topSets: WorkoutTopSet[] = [];
  for (const exercise of exercises) {
    const type = measurementTypeOf(exercise);
    const top = topLoggedSet(exercise.sets, type, rangeFor(exercise.exerciseId));
    if (top) {
      topSets.push({
        exerciseId: exercise.exerciseId,
        exerciseName: exercise.exerciseName,
        photoUrl: exercise.photoUrl,
        gym: exercise.gym ?? null,
        grip: exercise.grip ?? null,
        attachment: exercise.attachment ?? null,
        ...setValuesOf(top, type),
      });
    }
  }
  return topSets;
}

/** Exercises in a workout with at least one completed set -- "exercises completed". */
export function countCompletedExercises(exercises: ExerciseWithSets[]): number {
  return exercises.filter(
    (exercise) => loggedSets(exercise.sets, measurementTypeOf(exercise)).length > 0,
  ).length;
}
