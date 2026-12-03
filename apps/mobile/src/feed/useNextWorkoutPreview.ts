import { useEffect, useState } from 'react';
import { recordQuietFailure } from '../lib/sentry';
import type { NextWorkoutPlan } from '../workouts/nextWorkout';
import {
  lastTimeValue,
  previousPairs,
  previousSets,
  usePastLastTimes,
} from '../workouts/pastLastTime';
import { fetchDayPlan, type PlannedExercise } from '../workouts/splitPlanQueries';

/** How many exercises the Next Workout card lists before "+N more", and boxes per exercise. */
export const PREVIEW_EXERCISES = 4;
export const PREVIEW_BOXES = 4;

export interface PreviewRow {
  id: string;
  name: string;
  /** The sets planned for it. */
  sets: number;
  /** One per planned set (up to PREVIEW_BOXES): last time's k-th working set, or null. */
  boxes: (string | null)[];
}

export interface WorkoutPreview {
  rows: PreviewRow[];
  /** Exercises past the ones listed. */
  more: number;
  exercises: number;
  sets: number;
}

/** The end of today: last time is any session before it, today's included. Turns over at midnight. */
function endOfToday(): string {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).toISOString();
}

/**
 * The next workout's plan for Feed's hero (Meet Day, Harbir's call: the plan with last time): the
 * day's planned exercises, read again whenever Feed reads its next workout (its 45-second gate --
 * `plan` is a new object each time). See useWorkoutPreview.
 */
export function useNextWorkoutPreview(
  userId: string | null,
  plan: NextWorkoutPlan | null,
  unit: 'kg' | 'lb',
): WorkoutPreview | null {
  return useWorkoutPreview(userId, plan?.day.id ?? null, plan, unit);
}

/**
 * A split day's plan as an attempt card (Feed's hero, Start Workout's card): its planned
 * exercises, read when `dayId` changes and again whenever `readKey` does, and the first few with
 * last time's sets (usePastLastTimes, read once per exercise a day). A day with nothing planned,
 * one not read yet, or a read that fails, shows nothing.
 */
export function useWorkoutPreview(
  userId: string | null,
  dayId: string | null,
  readKey: unknown,
  unit: 'kg' | 'lb',
): WorkoutPreview | null {
  const [read, setRead] = useState<{ dayId: string; exercises: PlannedExercise[] } | null>(null);

  useEffect(() => {
    if (!dayId) return;
    let live = true;
    fetchDayPlan(dayId)
      .then((exercises) => {
        if (live) setRead({ dayId, exercises });
      })
      .catch((error: unknown) => recordQuietFailure('workoutPreview.dayPlan', error));
    return () => {
      live = false;
    };
  }, [dayId, readKey]);

  const exercises = read && read.dayId === dayId ? read.exercises : null;
  const listed = exercises?.slice(0, PREVIEW_EXERCISES) ?? [];
  const [before] = useState(endOfToday);
  const lastTimeFor = usePastLastTimes({
    ownerId: userId,
    exerciseIds: listed.map((exercise) => exercise.exerciseId),
    before,
  });

  if (!exercises || exercises.length === 0) return null;
  return {
    rows: listed.map((exercise) => {
      const previous = lastTimeFor(exercise.exerciseId);
      const sets = previous
        ? exercise.movementType === 'unilateral'
          ? previousPairs(previous).map((pair) => pair.left)
          : previousSets(previous)
        : [];
      return {
        id: exercise.id,
        name: exercise.exerciseName,
        sets: exercise.targetSets,
        boxes: Array.from({ length: Math.min(exercise.targetSets, PREVIEW_BOXES) }, (_, k) => {
          const set = sets[k];
          return set ? (lastTimeValue(set, exercise.measurementType, unit)?.display ?? null) : null;
        }),
      };
    }),
    more: exercises.length - listed.length,
    exercises: exercises.length,
    sets: exercises.reduce((total, exercise) => total + exercise.targetSets, 0),
  };
}
