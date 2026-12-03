import type { CardioEntry } from '../cardio/cardioQueries';
import type { ExerciseRow } from '../exercises/exerciseQueries';
import type { SetRecord, WorkoutDetail, WorkoutExerciseWithSets } from './workoutQueries';

// The live workout's copy of the workout (ActiveWorkoutScreen), changed as each write saves.
// Pure: each takes the workout as it is and gives back the workout as it now is.

/** One exercise changed; the rest as they were. */
export function withExercise(
  workout: WorkoutDetail,
  exerciseId: string,
  change: (exercise: WorkoutExerciseWithSets) => WorkoutExerciseWithSets,
): WorkoutDetail {
  return {
    ...workout,
    exercises: workout.exercises.map((ex) => (ex.id === exerciseId ? change(ex) : ex)),
  };
}

/** A set as it saved, in place of the one on the screen. */
export function withSavedSet(workout: WorkoutDetail, saved: SetRecord): WorkoutDetail {
  return {
    ...workout,
    exercises: workout.exercises.map((exercise) =>
      exercise.sets.some((set) => set.id === saved.id)
        ? {
            ...exercise,
            sets: exercise.sets.map((set) => (set.id === saved.id ? saved : set)),
          }
        : exercise,
    ),
  };
}

/** Without these sets, whichever exercise they were in. */
export function withoutSets(workout: WorkoutDetail, setIds: Iterable<string>): WorkoutDetail {
  const gone = new Set(setIds);
  return {
    ...workout,
    exercises: workout.exercises.map((exercise) => ({
      ...exercise,
      sets: exercise.sets.filter((set) => !gone.has(set.id)),
    })),
  };
}

/** Without these sets of one exercise. */
export function withoutExerciseSets(
  workout: WorkoutDetail,
  exerciseId: string,
  setIds: Iterable<string>,
): WorkoutDetail {
  const gone = new Set(setIds);
  return withExercise(workout, exerciseId, (ex) => ({
    ...ex,
    sets: ex.sets.filter((set) => !gone.has(set.id)),
  }));
}

/** New sets at the end of one exercise's. */
export function withSetsAdded(
  workout: WorkoutDetail,
  exerciseId: string,
  created: SetRecord[],
): WorkoutDetail {
  return withExercise(workout, exerciseId, (ex) => ({ ...ex, sets: [...ex.sets, ...created] }));
}

/** A drop set in its place: the sets after it moved down (`moves`), then everything in order. */
export function withDropSet(
  workout: WorkoutDetail,
  exerciseId: string,
  moves: { id: string; setIndex: number }[],
  created: SetRecord[],
): WorkoutDetail {
  const moved = new Map(moves.map((move) => [move.id, move.setIndex]));
  return withExercise(workout, exerciseId, (ex) => ({
    ...ex,
    sets: [
      ...ex.sets.map((set) => (moved.has(set.id) ? { ...set, setIndex: moved.get(set.id)! } : set)),
      ...created,
    ].sort((a, b) => a.setIndex - b.setIndex),
  }));
}

/** These sets marked warm-ups, or working sets again. */
export function withWarmup(
  workout: WorkoutDetail,
  exerciseId: string,
  setIds: Set<string>,
  isWarmup: boolean,
): WorkoutDetail {
  return withExercise(workout, exerciseId, (ex) => ({
    ...ex,
    sets: ex.sets.map((s) => (setIds.has(s.id) ? { ...s, isWarmup } : s)),
  }));
}

/** An exercise added from the library, with its first sets, at the end. */
export function withAddedExercise(
  workout: WorkoutDetail,
  exercise: ExerciseRow,
  added: { id: string; orderIndex: number; sets: SetRecord[] },
): WorkoutDetail {
  return {
    ...workout,
    exercises: [
      ...workout.exercises,
      {
        id: added.id,
        exerciseId: exercise.id,
        exerciseName: exercise.name,
        photoUrl: exercise.photoUrl,
        gym: exercise.gym ?? null,
        grip: exercise.grip ?? null,
        attachment: exercise.attachment ?? null,
        muscleGroup: exercise.muscleGroup,
        movementType: exercise.movementType,
        loggingStyle: exercise.loggingStyle,
        measurementType: exercise.measurementType,
        orderIndex: added.orderIndex,
        sets: added.sets,
      },
    ],
  };
}

/** Without an exercise (and so its sets). */
export function withoutExercise(workout: WorkoutDetail, exerciseId: string): WorkoutDetail {
  return { ...workout, exercises: workout.exercises.filter((ex) => ex.id !== exerciseId) };
}

/** The exercises given new places (`orderIndexes`, by workout exercise), in order. */
export function withOrder(
  workout: WorkoutDetail,
  orderIndexes: Map<string, number>,
): WorkoutDetail {
  return {
    ...workout,
    exercises: workout.exercises
      .map((exercise) =>
        orderIndexes.has(exercise.id)
          ? { ...exercise, orderIndex: orderIndexes.get(exercise.id)! }
          : exercise,
      )
      .sort((a, b) => a.orderIndex - b.orderIndex),
  };
}

/** A cardio activity as it saved: in place of the one it changed, else added at the end. */
export function withCardio(
  workout: WorkoutDetail,
  saved: CardioEntry,
  replacing: boolean,
): WorkoutDetail {
  return {
    ...workout,
    cardio: replacing
      ? (workout.cardio ?? []).map((c) => (c.id === saved.id ? saved : c))
      : [...(workout.cardio ?? []), saved],
  };
}

/** Without a cardio activity. */
export function withoutCardio(workout: WorkoutDetail, cardioId: string): WorkoutDetail {
  return { ...workout, cardio: (workout.cardio ?? []).filter((c) => c.id !== cardioId) };
}
