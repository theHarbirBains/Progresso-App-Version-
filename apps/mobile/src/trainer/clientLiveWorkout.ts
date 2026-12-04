import { startLiveWorkout } from '../lib/api';
import type { RootStackParamList } from '../navigation/types';
import { startPlannedWorkout } from '../workouts/startPlannedWorkout';
import { setWorkoutSplitDay } from '../workouts/workoutQueries';

/** Who a trainer's live workout is for. */
export interface LiveClient {
  id: string;
  name: string;
}

/**
 * Starts a live workout a trainer runs for their client, exactly as a person starts their own
 * (startPlannedWorkout): a day of the client's split -- tagged with it, its plan copied in, guided --
 * or a custom one. No asking the client: an active trainer link is their say-so (Harbir's call,
 * 2026-12-04). The session itself is opened by the API (one at a time, recorded as live.started);
 * the day is set under the trainer's RLS, where the database keeps only a day of the client's own
 * split. Should the day not save, the workout still starts, as a custom one with the day's name.
 */
export async function startClientWorkout(
  accessToken: string,
  client: LiveClient,
  name: string,
  dayId: string | undefined,
): Promise<RootStackParamList['TrainerLiveWorkout']> {
  const result = await startPlannedWorkout(client.id, name, dayId, async (workoutName, day) => {
    const { workoutId } = await startLiveWorkout(accessToken, client.id, workoutName);
    const savedDay = day ? await setWorkoutSplitDay(workoutId, day).catch(() => null) : null;
    return {
      type: 'created',
      workout: {
        id: workoutId,
        name: workoutName,
        performedAt: new Date().toISOString(),
        completedAt: null,
        workoutSplitDayId: savedDay,
      },
    };
  });
  // The API opens a session or refuses with why (the client or you have one going) -- never a
  // conflict to resume from here.
  if (result.type === 'conflict') throw new Error('This client already has a live workout.');
  return { ...result.params, clientId: client.id, clientName: client.name };
}
