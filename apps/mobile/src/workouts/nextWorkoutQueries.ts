import { computeNextWorkout, type NextWorkoutPlan } from './nextWorkout';
import { fetchLastWorkoutSplitDayId, fetchWorkoutSplitDetail } from './workoutSplitQueries';

/**
 * The person's next workout on their active split, read fresh -- the split and the last day they
 * did, side by side -- for Feed, Workout History and the Next Workout widget alike.
 */
export async function fetchNextWorkout(
  userId: string,
  activeSplitId: string,
): Promise<NextWorkoutPlan | null> {
  return (await fetchNextWorkoutDay(userId, activeSplitId))?.plan ?? null;
}

/**
 * The same, with where its day sits among the split's days in order (0 the first) -- Workout
 * Splits lights that day's chip. Its days' order numbers can have gaps, so it's counted, never
 * read off them.
 */
export async function fetchNextWorkoutDay(
  userId: string,
  activeSplitId: string,
): Promise<{ plan: NextWorkoutPlan; position: number } | null> {
  const [detail, lastDayId] = await Promise.all([
    fetchWorkoutSplitDetail(activeSplitId),
    fetchLastWorkoutSplitDayId(userId),
  ]);
  const plan = computeNextWorkout(detail, lastDayId);
  if (!plan) return null;
  const position = [...detail.days]
    .sort((a, b) => a.orderIndex - b.orderIndex)
    .findIndex((day) => day.id === plan.day.id);
  return { plan, position };
}
