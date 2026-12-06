import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { recallShown, rememberShown } from '../lib/lastShown';
import { fetchFoodLogsForRange } from '../nutrition/foodLogQueries';
import { useNutritionGoals } from '../nutrition/NutritionGoalsProvider';
import { useProfile } from '../profile/ProfileProvider';
import {
  COMPARISON_WEEKS,
  computeWeeklySummary,
  weekRange,
  type SummaryFoodLog,
  type SummarySet,
  type SummaryWorkout,
  type WeeklySummary,
} from './weeklySummary';
import { useRangeFor } from '../workouts/topSetRanges';
import { fetchSummaryTraining } from './weeklySummaryQueries';

export interface WeekSummaries {
  thisWeek: { range: { start: Date; end: Date }; summary: WeeklySummary };
  lastWeek: { range: { start: Date; end: Date }; summary: WeeklySummary };
}

interface Loaded {
  workouts: SummaryWorkout[];
  sets: SummarySet[];
  foodLogs: SummaryFoodLog[];
}

function startOfTomorrow(): Date {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
}

function earlierOf(a: Date, b: Date): Date {
  return a.getTime() <= b.getTime() ? a : b;
}

/**
 * This week's and last week's summaries for Progress. Read once when Progress opens -- it opens
 * fresh on every visit, so a workout or a food logged elsewhere shows the next time -- in two
 * reads: the workouts and sets from COMPARISON_WEEKS before last week to now, and both weeks'
 * food logs. The targets and the weekly workout goal come from what's already loaded. Until the
 * read comes back it shows what Progress last showed this same week (lib/lastShown.ts), so a
 * reopened Progress doesn't load the week from nothing.
 */
export function useWeeklySummaries(now: Date = new Date()): {
  summaries: WeekSummaries | null;
  error: string | null;
} {
  const { user } = useAuth();
  const userId = user?.id;
  const { goals } = useNutritionGoals();
  const { profile } = useProfile();
  const [error, setError] = useState<string | null>(null);
  // The weeks are fixed when Progress opens.
  const [weeks] = useState(() => ({ thisWeek: weekRange(now), lastWeek: weekRange(now, 1) }));
  const weekKey = weeks.thisWeek.start.toISOString();
  const [loaded, setLoaded] = useState<Loaded | null>(() => {
    const last = recallShown<{ weekKey: string; loaded: Loaded }>(userId, 'progress.week');
    return last && last.weekKey === weekKey ? last.loaded : null;
  });

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    const { thisWeek, lastWeek } = weeks;
    const since = new Date(
      lastWeek.start.getFullYear(),
      lastWeek.start.getMonth(),
      lastWeek.start.getDate() - COMPARISON_WEEKS * 7,
    );
    Promise.all([
      fetchSummaryTraining(userId, since, thisWeek.end),
      // Only what's been eaten: food planned for a day ahead of today isn't counted yet.
      fetchFoodLogsForRange(userId, lastWeek.start, earlierOf(thisWeek.end, startOfTomorrow())),
    ])
      .then(([training, logs]) => {
        if (cancelled) return;
        const next = {
          ...training,
          foodLogs: logs.map((log) => ({
            loggedAt: log.loggedAt,
            calories: log.calories,
            proteinG: log.proteinG,
          })),
        };
        setLoaded(next);
        rememberShown(userId, 'progress.week', { weekKey, loaded: next });
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Failed to load the week');
      });
    return () => {
      cancelled = true;
    };
  }, [userId, weeks, weekKey]);

  // Each exercise's rep range, so Top Sets follows the top-set rule as everywhere else.
  const rangeFor = useRangeFor(userId);
  const summaries = useMemo(() => {
    if (!loaded) return null;
    const shared = {
      ...loaded,
      rangeFor,
      dailyCalorieTarget: goals?.calories ?? null,
      dailyProteinTarget: goals?.proteinG ?? null,
      weeklyWorkoutGoal: profile?.workoutFrequencyDays ?? null,
    };
    return {
      thisWeek: {
        range: weeks.thisWeek,
        summary: computeWeeklySummary({ ...shared, week: weeks.thisWeek }),
      },
      lastWeek: {
        range: weeks.lastWeek,
        summary: computeWeeklySummary({ ...shared, week: weeks.lastWeek }),
      },
    };
  }, [loaded, goals, profile, weeks, rangeFor]);

  return { summaries, error };
}
