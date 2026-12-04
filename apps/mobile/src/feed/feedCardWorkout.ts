import type { FriendsFeedItem } from '../lib/feedApi';
import type { SplitMuscleGroup } from '../workouts/splitMuscleGroups';
import type { FeedItem } from './feedQueries';
import type { WorkoutCardData } from './WorkoutFeedCard';

/**
 * A workout as its Feed card shows it -- yours (feedQueries) or a friend's (the API's friends
 * feed) alike: its split day's name over its own, and with cardio its total time (from an API
 * before totalMinutes, the same figure as activeMinutes).
 */
export function feedCardWorkout(
  workout: FeedItem['workout'] | FriendsFeedItem['workout'],
): WorkoutCardData {
  return {
    id: workout.id,
    name: workout.splitDayName ?? workout.name,
    muscleGroups: workout.muscleGroups as SplitMuscleGroup[],
    durationMinutes: workout.durationMinutes,
    completedExerciseCount: workout.completedExerciseCount,
    completedSetCount: workout.completedSetCount,
    topSets: workout.topSets,
    cardio: workout.cardio,
    totalMinutes:
      workout.totalMinutes ?? ('activeMinutes' in workout ? workout.activeMinutes : null) ?? null,
  };
}
