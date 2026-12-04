import type { MeasurementType } from '../exercises/movementTypes';
import { fetchAllRows, fetchAllRowsForIds } from '../lib/fetchAllRows';
import { supabase } from '../lib/supabase';
import type { SetRecord } from './workoutQueries';

// What a PR is judged against (topSetPRs.ts): every earlier set of a workout's exercises -- for
// the share card and Workout Detail.

/**
 * Every set of these exercises from the person's finished workouts dated before this one (never
 * this one, a deleted one or one still going), each exercise's logged as it's logged now --
 * keyed by exercise. Two reads whatever the number of exercises; warm-ups and drops come too,
 * as topLoggedSet leaves them out itself.
 */
export async function fetchEarlierSets(
  userId: string,
  workoutId: string,
  performedAt: string,
  exercises: readonly { exerciseId: string; type: MeasurementType }[],
): Promise<Map<string, SetRecord[]>> {
  const byExercise = new Map<string, SetRecord[]>(
    exercises.map(({ exerciseId }) => [exerciseId, []]),
  );
  if (exercises.length === 0) return byExercise;
  const typeOf = new Map(exercises.map(({ exerciseId, type }) => [exerciseId, type]));
  type Row = {
    id: string;
    exercise_id: string;
    measurement_type: MeasurementType | null;
    workouts: {
      id: string;
      performed_at: string;
      completed_at: string | null;
      deleted_at: string | null;
    } | null;
  };
  const logged = await fetchAllRows<Row>((from, to) =>
    supabase
      .from('workout_exercises')
      .select(
        'id, exercise_id, measurement_type, workouts(id, performed_at, completed_at, deleted_at)',
        { count: 'exact' },
      )
      .eq('user_id', userId)
      .in('exercise_id', [...typeOf.keys()])
      .is('deleted_at', null)
      .order('id')
      .range(from, to),
  );
  const before = new Date(performedAt).getTime();
  const exerciseOf = new Map(
    logged
      .filter(
        (row) =>
          row.workouts !== null &&
          row.workouts.id !== workoutId &&
          row.workouts.completed_at !== null &&
          row.workouts.deleted_at === null &&
          new Date(row.workouts.performed_at).getTime() < before &&
          (row.measurement_type ?? 'weight_reps') === typeOf.get(row.exercise_id),
      )
      .map((row) => [row.id, row.exercise_id]),
  );
  if (exerciseOf.size === 0) return byExercise;

  type SetRow = {
    id: string;
    workout_exercise_id: string;
    set_index: number;
    weight_kg: string | number | null;
    reps: number | null;
    duration_seconds: number | null;
    completed_at: string | null;
    is_warmup: boolean | null;
    is_drop: boolean | null;
    side: SetRecord['side'];
  };
  const sets = await fetchAllRowsForIds<SetRow>([...exerciseOf.keys()], (ids, from, to) =>
    supabase
      .from('sets')
      .select(
        'id, workout_exercise_id, set_index, weight_kg, reps, duration_seconds, completed_at, is_warmup, is_drop, side',
        { count: 'exact' },
      )
      .in('workout_exercise_id', ids)
      .is('deleted_at', null)
      .not('completed_at', 'is', null)
      .order('id')
      .range(from, to),
  );
  for (const set of sets) {
    const exerciseId = exerciseOf.get(set.workout_exercise_id);
    if (!exerciseId) continue;
    byExercise.get(exerciseId)?.push({
      id: set.id,
      setIndex: set.set_index,
      weightKg: set.weight_kg === null ? null : Number(set.weight_kg),
      reps: set.reps,
      durationSeconds: set.duration_seconds,
      completedAt: set.completed_at,
      isWarmup: set.is_warmup === true,
      isDrop: set.is_drop === true,
      side: set.side ?? null,
    });
  }
  return byExercise;
}
