import type { MuscleGroup } from '../exercises/muscleGroups';
import { addDays, startOfDay } from '../lib/dayKey';
import { computeMuscleGroupSetCounts } from '../progress/muscleGroupProgress';
import {
  computeWeeklySetCounts,
  computeWeeklyVolumeKg,
  computeWeeklyWorkoutCounts,
  type WeeklyPoint,
} from '../progress/trainingOverTime';
import type { HistoricalSetWithExercise } from '../workouts/exerciseHistoryGrouping';
import { workingSets } from '../workouts/exerciseHistoryGrouping';
import { topSetPRFlags } from '../workouts/topSetPRs';
import { topLoggedSet, type RangeFor } from '../workouts/topSetRule';
import type { SetRecord } from '../workouts/workoutQueries';

// What a client's Overview tells their trainer (Harbir's ask, 2026-12-05: "every single thing has
// a purpose and actually helps the trainer gain valuable insight"), all from the whole history the
// page has read already -- no read of its own.

/**
 * Workouts in each of the last `weeks` weeks -- Sunday to Saturday, trainer mode's week (Harbir's
 * call, 2026-12-05) -- oldest first, this week last.
 */
export function weeklyWorkouts(
  workouts: { performedAt: string }[],
  weeks = 8,
  now: Date = new Date(),
): WeeklyPoint[] {
  return computeWeeklyWorkoutCounts(workouts, weeks, now, 'sunday');
}

/** The average a week over the full weeks before this one ("2.5"), or null with none. */
export function weeklyAverage(points: readonly WeeklyPoint[]): number | null {
  const full = points.slice(0, -1);
  if (full.length === 0) return null;
  const total = full.reduce((sum, point) => sum + point.value, 0);
  return Math.round((total / full.length) * 10) / 10;
}

export interface WeekFigures {
  workouts: number;
  sets: number;
  volumeKg: number;
}

/** This week's workouts, sets and volume beside last week's -- weeks Sunday to Saturday. */
export function thisWeekAgainstLast(
  workouts: { performedAt: string }[],
  history: HistoricalSetWithExercise[],
  now: Date = new Date(),
): { thisWeek: WeekFigures; lastWeek: WeekFigures } {
  const w = computeWeeklyWorkoutCounts(workouts, 2, now, 'sunday');
  const s = computeWeeklySetCounts(history, 2, now, 'sunday');
  const v = computeWeeklyVolumeKg(history, 2, now, 'sunday');
  return {
    lastWeek: { workouts: w[0]?.value ?? 0, sets: s[0]?.value ?? 0, volumeKg: v[0]?.value ?? 0 },
    thisWeek: { workouts: w[1]?.value ?? 0, sets: s[1]?.value ?? 0, volumeKg: v[1]?.value ?? 0 },
  };
}

/** A PR a client set: the top set that beat every one before it, and when. */
export interface RecentPR {
  exerciseId: string;
  exerciseName: string;
  weightKg: number;
  reps: number;
  performedAt: string;
}

/**
 * The PRs set since `since`, newest first -- by the one PR rule (topSetPRs.ts): each workout's top
 * set of an exercise (topLoggedSet, in the client's own rep range) that beat the best top set of
 * every earlier workout of it. Weighted exercises only (the history is weighted sets).
 */
export function recentPRs(
  history: HistoricalSetWithExercise[],
  rangeFor: RangeFor,
  since: Date,
  limit = 5,
): RecentPR[] {
  // Each exercise's workouts, oldest first.
  const byExercise = new Map<string, Map<string, HistoricalSetWithExercise[]>>();
  for (const set of history) {
    const workouts = byExercise.get(set.exerciseId) ?? new Map();
    const sets = workouts.get(set.workoutExerciseId) ?? [];
    sets.push(set);
    workouts.set(set.workoutExerciseId, sets);
    byExercise.set(set.exerciseId, workouts);
  }
  const prs: RecentPR[] = [];
  for (const [exerciseId, workouts] of byExercise) {
    const range = rangeFor(exerciseId);
    const occurrences = [...workouts.values()]
      .map((sets) => {
        const working: SetRecord[] = workingSets(sets).map((set, i) => ({
          id: set.setId,
          setIndex: i,
          weightKg: set.weightKg,
          reps: set.reps,
          completedAt: set.performedAt,
          side: null,
        }));
        return {
          performedAt: sets[0]!.performedAt,
          name: sets[0]!.exerciseName,
          sets: working,
          topSet: topLoggedSet(working, 'weight_reps', range),
        };
      })
      .sort((a, b) => new Date(a.performedAt).getTime() - new Date(b.performedAt).getTime());
    const flags = topSetPRFlags(occurrences, 'weight_reps', range);
    occurrences.forEach((occurrence, i) => {
      const top = occurrence.topSet;
      if (!flags[i] || !top || new Date(occurrence.performedAt) < since) return;
      prs.push({
        exerciseId,
        exerciseName: occurrence.name,
        weightKg: top.weightKg ?? 0,
        reps: top.reps ?? 0,
        performedAt: occurrence.performedAt,
      });
    });
  }
  return prs
    .sort((a, b) => new Date(b.performedAt).getTime() - new Date(a.performedAt).getTime())
    .slice(0, limit);
}

/** The muscle groups most trained since `since`, by working sets, most first. */
export function mostTrainedSince(
  history: HistoricalSetWithExercise[],
  since: Date,
  limit = 5,
): { group: MuscleGroup; sets: number }[] {
  const recent = history.filter((set) => new Date(set.performedAt) >= since);
  return computeMuscleGroupSetCounts(recent)
    .slice(0, limit)
    .map((row) => ({ group: row.group, sets: row.count }));
}

/** The day `days` before today began. */
export function daysAgo(days: number, now: Date = new Date()): Date {
  return addDays(startOfDay(now), -days);
}
