import { resolveClientExercise } from '../lib/api';
import { supabase } from '../lib/supabase';
import { fetchActiveSplitId } from '../profile/profileQueries';
import { computeNextWorkout, type NextWorkoutPlan } from '../workouts/nextWorkout';
import { addPlannedExercises, fetchDayPlan, fetchPlansForDays } from '../workouts/splitPlanQueries';
import type { PlannedExercise } from '../workouts/splitPlanQueries';
import type { WorkoutSplitPreset } from '../workouts/workoutSplitPresets';
import {
  createWorkoutSplit,
  createWorkoutSplitDay,
  fetchLastWorkoutSplitDayId,
  fetchWorkoutSplitDetail,
  materializeWorkoutSplitPreset,
  setWorkoutSplitDayMuscleGroups,
  type WorkoutSplitDetail,
  type WorkoutSplitSummary,
} from '../workouts/workoutSplitQueries';

// A trainer and their client's workout split (Harbir's call, 2026-12-03 --
// 20270107100000_trainer_sets_client_splits.sql): the trainer reads and writes the client's
// splits through RLS, as they do the client's workouts, and makes one the client's active split
// (set_client_active_split) -- it's then the client's next workout exactly as a split they chose
// would be. It's the client's own split: both of them can edit it. Every trainer change is
// recorded by the database. Read fresh each time: the client can change it too.

/** A client's active split as their trainer sees it: its days, plans and the next day. */
export interface ClientSplit {
  detail: WorkoutSplitDetail;
  plans: Map<string, PlannedExercise[]>;
  /** Null for a split with no days yet. */
  next: NextWorkoutPlan | null;
}

/** A client's active split, its plans and their next day -- null when they have none. */
export async function fetchClientSplit(clientId: string): Promise<ClientSplit | null> {
  const splitId = await fetchActiveSplitId(clientId);
  if (!splitId) return null;
  const [detail, lastDayId] = await Promise.all([
    fetchWorkoutSplitDetail(splitId),
    fetchLastWorkoutSplitDayId(clientId),
  ]);
  // The plans are extras: a failure leaves the days as they are.
  const plans = await fetchPlansForDays(detail.days.map((day) => day.id)).catch(
    () => new Map<string, PlannedExercise[]>(),
  );
  return { detail, plans, next: computeNextWorkout(detail, lastDayId) };
}

/**
 * Each client's next split day, for the Clients list -- null for one with no split, or a split
 * with no days. A client whose read fails is left out, never shown wrong.
 */
export async function fetchClientsNextDays(
  clientIds: readonly string[],
): Promise<Map<string, NextWorkoutPlan | null>> {
  const found = new Map<string, NextWorkoutPlan | null>();
  if (clientIds.length === 0) return found;
  const { data, error } = await supabase
    .from('users')
    .select('id, active_workout_split_id')
    .in('id', [...clientIds]);
  if (error) throw new Error(error.message);
  await Promise.all(
    (data ?? []).map(async (row) => {
      const id = row.id as string;
      const splitId = row.active_workout_split_id as string | null;
      if (!splitId) {
        found.set(id, null);
        return;
      }
      try {
        const [detail, lastDayId] = await Promise.all([
          fetchWorkoutSplitDetail(splitId),
          fetchLastWorkoutSplitDayId(id),
        ]);
        found.set(id, computeNextWorkout(detail, lastDayId));
      } catch {
        // Left out: the row shows only what's known.
      }
    }),
  );
  return found;
}

/** Makes one of the client's splits their active one (or none) -- recorded as the trainer's. */
export async function setClientActiveSplit(
  clientId: string,
  splitId: string | null,
): Promise<void> {
  const { error } = await supabase.rpc('set_client_active_split', {
    p_client_id: clientId,
    p_split_id: splitId,
  });
  if (error) throw new Error(error.message);
}

/**
 * One of the trainer's own splits, copied onto the client's account and made their active split:
 * its name, days, muscle groups and planned exercises -- each exercise the client's own copy
 * where it's the trainer's own (the API's resolve, as a live session does), a built-in as it is.
 */
export async function copySplitToClient(
  accessToken: string,
  clientId: string,
  splitId: string,
): Promise<WorkoutSplitSummary> {
  const detail = await fetchWorkoutSplitDetail(splitId);
  const copy = await createWorkoutSplit(clientId, detail.name);
  const resolved = new Map<string, string>();
  const forClient = async (exerciseId: string) => {
    let id = resolved.get(exerciseId);
    if (!id) {
      id = (await resolveClientExercise(accessToken, clientId, exerciseId)).exerciseId;
      resolved.set(exerciseId, id);
    }
    return id;
  };
  for (const day of [...detail.days].sort((a, b) => a.orderIndex - b.orderIndex)) {
    const newDay = await createWorkoutSplitDay(copy.id, day.name, day.orderIndex);
    if (day.muscleGroups.length > 0) {
      await setWorkoutSplitDayMuscleGroups(newDay.id, day.muscleGroups);
    }
    const plan = await fetchDayPlan(day.id);
    const items = [];
    for (const planned of plan) {
      items.push({
        exerciseId: await forClient(planned.exerciseId),
        targetSets: planned.targetSets,
      });
    }
    await addPlannedExercises(newDay.id, items);
  }
  await setClientActiveSplit(clientId, copy.id);
  return copy;
}

/** A preset made into the client's own split (its days and muscle groups) and made active. */
export async function presetSplitForClient(
  clientId: string,
  preset: WorkoutSplitPreset,
): Promise<WorkoutSplitSummary> {
  const split = await materializeWorkoutSplitPreset(clientId, preset);
  await setClientActiveSplit(clientId, split.id);
  return split;
}
