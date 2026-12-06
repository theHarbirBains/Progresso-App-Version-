import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { recallShown, rememberShown } from '../lib/lastShown';
import { useProfile } from '../profile/ProfileProvider';
import {
  COMPARISON_WEEKS,
  computeWeeklySummary,
  weekRange,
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
}

/**
 * This week's and last week's summaries for Progress. Read once when Progress opens -- it opens
 * fresh on every visit, so a workout logged elsewhere shows the next time -- in one read: the
 * workouts and sets from COMPARISON_WEEKS before last week to now (no food: nutrition is the
 * Nutrition view's alone). The weekly workout goal comes from what's already loaded. Until the
 * read comes back it shows what Progress last showed this same week (lib/lastShown.ts), so a
 * reopened Progress doesn't load the week from nothing.
 */
export function useWeeklySummaries(now: Date = new Date()): {
  summaries: WeekSummaries | null;
  error: string | null;
} {
  const { user } = useAuth();
  const userId = user?.id;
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
    fetchSummaryTraining(userId, since, thisWeek.end)
      .then((training) => {
        if (cancelled) return;
        const next = { workouts: training.workouts, sets: training.sets };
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
  }, [loaded, profile, weeks, rangeFor]);

  return { summaries, error };
}
