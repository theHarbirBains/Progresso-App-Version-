import { computeDurationMinutes, totalMinutes } from '../feed/workout-cardio';

/**
 * A person's workout figures for their profile's Stats tab -- the same the app works out for its
 * own (apps/mobile ProfileScreen's YourTraining), so a friend sees what they see (Harbir's call,
 * 2026-12-03). Only workout figures: never nutrition.
 */
export interface ProfileTraining {
  /** This week, from Monday in their own time zone: workouts, working sets and volume. */
  thisWeek: { workouts: number; sets: number; volumeKg: number };
  /** Every working set they've done -- never a warm-up, a drop being part of its set. */
  totalSets: number;
  /** Their time trained: each workout start to finish, or with cardio, its total time. */
  totalMinutes: number;
  /** The five muscle groups with the most working sets (each its exercise's own), most first. */
  muscleGroups: { group: string; sets: number }[];
  /**
   * Their busiest month: the month (YYYY-MM, in their own time zone) with the most workouts, the
   * latest on a tie, and how many. Null with none.
   */
  bestMonth: { month: string; workouts: number } | null;
}

/** person_training_figures' answer (20261229100000_person_training_figures.sql). */
export interface TrainingFiguresRow {
  this_week_workouts: number;
  this_week_sets: number;
  this_week_volume_kg: number | string;
  total_sets: number;
  /** Start to finish, to the minute, summed over the workouts without cardio. */
  plain_minutes: number | string;
  cardio_workouts: {
    performed_at: string;
    completed_at: string;
    cardio_seconds: number | string;
    has_strength: boolean;
    set_times: string[];
  }[];
  muscle_groups: { group: string; sets: number | string }[];
  /** From 20261231100000; absent before it. */
  best_month?: { month: string; workouts: number | string } | null;
}

/**
 * The figures from the database's: a workout with cardio counts at its total time (strength
 * training and cardio together, workout-cardio.ts's totalMinutes), else start to finish.
 */
export function toProfileTraining(row: TrainingFiguresRow): ProfileTraining {
  const cardioMinutes = row.cardio_workouts.reduce(
    (sum, workout) =>
      sum +
      (totalMinutes({
        performedAt: workout.performed_at,
        completedAt: workout.completed_at,
        hasStrength: workout.has_strength,
        setTimes: workout.set_times,
        cardio: [{ durationSeconds: Number(workout.cardio_seconds) }],
      }) ??
        computeDurationMinutes(workout.performed_at, workout.completed_at) ??
        0),
    0,
  );
  return {
    thisWeek: {
      workouts: Number(row.this_week_workouts),
      sets: Number(row.this_week_sets),
      volumeKg: Number(row.this_week_volume_kg),
    },
    totalSets: Number(row.total_sets),
    totalMinutes: Number(row.plain_minutes) + cardioMinutes,
    muscleGroups: row.muscle_groups.map((m) => ({ group: m.group, sets: Number(m.sets) })),
    bestMonth: row.best_month
      ? { month: row.best_month.month, workouts: Number(row.best_month.workouts) }
      : null,
  };
}
