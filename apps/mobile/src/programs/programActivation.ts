import { supabase } from '../lib/supabase';
import { fetchExerciseSettings } from '../workouts/exerciseSettingsQueries';
import type { RepRange } from '../workouts/progression';
import { addPlannedExercises } from '../workouts/splitPlanQueries';
import {
  createWorkoutSplit,
  createWorkoutSplitDay,
  deleteWorkoutSplit,
  setWorkoutSplitDayMuscleGroups,
  type WorkoutSplitSummary,
} from '../workouts/workoutSplitQueries';
import { splitNameFor } from './programs';
import { pickedSlug, type ProgramSwaps } from './programSwaps';
import type { Amount, ProgramVariation, WorkoutProgram } from './programTypes';

/** The built-ins' ids, by slug -- every slug asked for, or it says which aren't there. */
export async function builtinIds(slugs: readonly string[]): Promise<Map<string, string>> {
  const { data, error } = await supabase
    .from('exercises')
    .select('id, slug')
    .in('slug', [...slugs])
    .is('created_by', null);
  if (error) throw new Error(error.message);
  const ids = new Map(((data ?? []) as { id: string; slug: string }[]).map((r) => [r.slug, r.id]));
  const missing = slugs.filter((slug) => !ids.has(slug));
  if (missing.length > 0) {
    throw new Error("This program uses an exercise that isn't available yet. Try another program.");
  }
  return ids;
}

/** A planned number of reps as a rep range ("8-12", or 10 as 10-10). */
function asRange(reps: Amount): RepRange {
  return typeof reps === 'number' ? { min: reps, max: reps } : { min: reps.min, max: reps.max };
}

/**
 * Gives each of these exercises the reps its program plans, as its own rep range (Harbir's call,
 * 2026-12-04) -- the per-exercise ranges people change any time (Settings > Workout Preferences >
 * Rep Range Exceptions, or an exercise's menu in a workout): only where that differs from their
 * own range, and never over a range they've set for it themselves.
 */
export async function setPlannedRepRanges(
  userId: string,
  planned: readonly { exerciseId: string; range: RepRange }[],
  personal: RepRange,
): Promise<void> {
  const differing = new Map<string, RepRange>();
  for (const { exerciseId, range } of planned) {
    if (range.min !== personal.min || range.max !== personal.max) differing.set(exerciseId, range);
  }
  if (differing.size === 0) return;
  const existing = await fetchExerciseSettings(userId);
  const rows = [...differing]
    .filter(([exerciseId]) => !existing.get(exerciseId)?.range)
    .map(([exerciseId, range]) => ({
      user_id: userId,
      exercise_id: exerciseId,
      rep_range_min: range.min,
      rep_range_max: range.max,
      weight_increment_kg: null,
    }));
  if (rows.length === 0) return;
  const { error } = await supabase
    .from('exercise_progression_settings')
    .upsert(rows, { onConflict: 'user_id,exercise_id' });
  if (error) throw new Error(error.message);
}

/**
 * Makes a program's variation an ordinary split of the person's own -- named for the program,
 * with each day's name, muscle groups and planned exercises (each with its sets) -- exactly as
 * if they'd built it themselves, so it works everywhere a split does (Start Workout, the guided
 * workout, Next Workout) and can be changed like any other. Each exercise is the one picked on
 * the program's pages (`swaps`: an alternative swapped in), else its first choice. With their own
 * rep range given, its exercises get the program's reps as their own range where those differ
 * (setPlannedRepRanges). Nothing else they have is touched. A split half made when something fails
 * is taken away again. Making it the active split is the caller's (a profile change).
 */
export async function activateProgram(
  userId: string,
  program: WorkoutProgram,
  variation: ProgramVariation,
  { swaps = {}, repRange = null }: { swaps?: ProgramSwaps; repRange?: RepRange | null } = {},
): Promise<WorkoutSplitSummary> {
  const days = variation.days.map((day, d) => ({
    ...day,
    exercises: day.exercises.map((exercise, e) => ({
      ...exercise,
      slug: pickedSlug(exercise, swaps, d, e),
    })),
  }));
  const slugs = [...new Set(days.flatMap((day) => day.exercises.map((e) => e.slug)))];
  const ids = await builtinIds(slugs);
  const split = await createWorkoutSplit(userId, splitNameFor(program, variation));
  try {
    for (let i = 0; i < days.length; i++) {
      const day = days[i]!;
      const newDay = await createWorkoutSplitDay(split.id, day.name, i + 1);
      if (day.muscleGroups.length > 0) {
        await setWorkoutSplitDayMuscleGroups(newDay.id, day.muscleGroups);
      }
      await addPlannedExercises(
        newDay.id,
        day.exercises.map((exercise) => ({
          exerciseId: ids.get(exercise.slug)!,
          targetSets: exercise.sets,
        })),
      );
    }
    if (repRange) {
      await setPlannedRepRanges(
        userId,
        days.flatMap((day) =>
          day.exercises.flatMap((exercise) =>
            exercise.reps === undefined
              ? []
              : [{ exerciseId: ids.get(exercise.slug)!, range: asRange(exercise.reps) }],
          ),
        ),
        repRange,
      );
    }
  } catch (error) {
    await deleteWorkoutSplit(split.id).catch(() => undefined);
    throw error;
  }
  return split;
}
