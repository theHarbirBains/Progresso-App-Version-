import { useMemo } from 'react';
import { useProfile } from '../profile/ProfileProvider';
import { WORKOUT_PROGRAMS } from './programCatalog';
import { openingDays, programsByDays } from './programs';
import { PROGRAMS_OPEN } from './programsAvailability';

/**
 * The complete splits for one days a week, as Workout Splits and Browse Splits show them -- the
 * catalogue's, in the app, so nothing to read: the days a week there are splits for (`counts`),
 * the one shown (`days`: the one picked where there are splits for it, else the person's own or
 * the nearest there are -- openingDays; null with none) and its splits (`group`).
 */
export function useSplitsForDays(picked: number | null) {
  const { profile } = useProfile();
  const groups = useMemo(() => (PROGRAMS_OPEN ? programsByDays(WORKOUT_PROGRAMS) : []), []);
  const counts = groups.map((group) => group.daysPerWeek);
  const days =
    picked !== null && counts.includes(picked)
      ? picked
      : openingDays(counts, profile?.workoutFrequencyDays ?? null);
  const group = groups.find((entry) => entry.daysPerWeek === days);
  return { counts, days, group };
}
