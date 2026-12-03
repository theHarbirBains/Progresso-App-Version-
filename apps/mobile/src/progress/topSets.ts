import { NO_RANGES, type RangeFor } from '../workouts/topSetRule';
import type { MachineDetails } from '../exercises/machineDetails';
import type { MuscleGroup } from '../exercises/muscleGroups';
import type { HistoricalSetWithExercise } from '../workouts/allExerciseHistoryQueries';
import { workingSets } from '../workouts/exerciseHistoryGrouping';

/** Its exercise's photo, gym and handle (MachineDetails) come with it, for the row to show. */
export interface TopSetRow extends MachineDetails {
  /** The set it is, in the workout it was logged in -- what editing it changes. */
  setId: string;
  exerciseId: string;
  exerciseName: string;
  muscleGroup: MuscleGroup;
  weightKg: number;
  reps: number;
  performedAt: string;
}

/**
 * One row per exercise: its top set of all time (Harbir's call, 2026-12-03) -- the heaviest
 * completed working set with its reps in the person's rep range for it (`rangeFor`: the
 * exercise's own range, else theirs), and where none is in range, the heaviest of all. Ties on
 * weight break toward the higher rep count, then the more recent date, so the pick is fully
 * deterministic. Output is sorted alphabetically by exercise name (this page's default/only
 * ordering).
 *
 * Takes the same raw per-set history every other Progress section already fetches once
 * (fetchAllExerciseHistory) -- no separate query, and no left/right merging: a unilateral
 * exercise's sets stay exactly as logged (each one its own row in `history`).
 */
export function computeTopSets(
  history: HistoricalSetWithExercise[],
  rangeFor: RangeFor = NO_RANGES,
): TopSetRow[] {
  const inRangeByExercise = new Map<string, TopSetRow>();
  const anyByExercise = new Map<string, TopSetRow>();
  const better = (s: HistoricalSetWithExercise, current: TopSetRow | undefined) =>
    !current ||
    s.weightKg > current.weightKg ||
    (s.weightKg === current.weightKg && s.reps > current.reps) ||
    (s.weightKg === current.weightKg &&
      s.reps === current.reps &&
      new Date(s.performedAt).getTime() > new Date(current.performedAt).getTime());
  const rowOf = (s: HistoricalSetWithExercise): TopSetRow => ({
    setId: s.setId,
    exerciseId: s.exerciseId,
    exerciseName: s.exerciseName,
    muscleGroup: s.muscleGroup,
    weightKg: s.weightKg,
    reps: s.reps,
    performedAt: s.performedAt,
    photoUrl: s.photoUrl ?? null,
    gym: s.gym ?? null,
    grip: s.grip ?? null,
    attachment: s.attachment ?? null,
  });
  // A drop set is never a top set.
  for (const s of workingSets(history)) {
    if (better(s, anyByExercise.get(s.exerciseId))) anyByExercise.set(s.exerciseId, rowOf(s));
    const range = rangeFor(s.exerciseId);
    if (range && s.reps >= range.min && s.reps <= range.max) {
      if (better(s, inRangeByExercise.get(s.exerciseId))) {
        inRangeByExercise.set(s.exerciseId, rowOf(s));
      }
    }
  }
  const bestByExercise = new Map(anyByExercise);
  for (const [exerciseId, row] of inRangeByExercise) bestByExercise.set(exerciseId, row);
  return Array.from(bestByExercise.values()).sort((a, b) =>
    a.exerciseName.localeCompare(b.exerciseName),
  );
}
