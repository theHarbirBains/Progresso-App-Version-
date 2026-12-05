import type { ProfileTraining } from '../lib/api';
import { workingSets } from '../workouts/exerciseHistoryGrouping';
import type { HistoricalSetWithExercise } from '../workouts/allExerciseHistoryQueries';
import type { WorkoutSummary } from '../workouts/workoutQueries';
import { computeLifetimeStats } from './lifetimeStats';
import { computeMuscleGroupSetCounts } from './muscleGroupProgress';
import {
  computeWeeklySetCounts,
  computeWeeklyVolumeKg,
  computeWeeklyWorkoutCounts,
} from './trainingOverTime';

/** How many of the most-trained muscle groups a profile's Stats lists. */
export const TOP_MUSCLE_GROUPS_LIMIT = 5;

/**
 * A profile's workout figures (social/TrainingFigures) from someone's whole history: this week's
 * workouts, sets and volume, their total sets and time, and their most-trained muscle groups --
 * the same functions Progress uses. Your own profile's Stats, and a trainer's view of a client.
 */
export function trainingFiguresFrom(
  allWorkouts: WorkoutSummary[],
  allSetHistory: HistoricalSetWithExercise[],
): ProfileTraining {
  return {
    // computeWeekly*'s own contract: one week asked for is this week.
    thisWeek: {
      workouts: computeWeeklyWorkoutCounts(allWorkouts, 1)[0]?.value ?? 0,
      sets: computeWeeklySetCounts(allSetHistory, 1)[0]?.value ?? 0,
      volumeKg: computeWeeklyVolumeKg(allSetHistory, 1)[0]?.value ?? 0,
    },
    totalSets: workingSets(allSetHistory).length,
    totalMinutes: computeLifetimeStats(allWorkouts).totalMinutes,
    muscleGroups: computeMuscleGroupSetCounts(allSetHistory)
      .slice(0, TOP_MUSCLE_GROUPS_LIMIT)
      .map((mg) => ({ group: mg.group, sets: mg.count })),
  };
}
