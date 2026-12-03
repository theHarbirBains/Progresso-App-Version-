import type { TrophyLift, TrophyLiftKey } from '../lib/api';
import { fromKg, roundWeight, toKg } from '../lib/units';

// The trophy case (Harbir's call, 2026-12-03): the one-rep maxes someone types in Edit Profile --
// never filled in from what's logged -- shown on their profile under the montage (or under
// followers and following) to whoever can see their activity. Pure: the profile and the Edit
// Profile page read and write them the same way.

export type { TrophyLift, TrophyLiftKey } from '../lib/api';

/** The case's lifts in a meet's order, with their names. */
export const TROPHY_LIFTS: readonly { key: TrophyLiftKey; title: string }[] = [
  { key: 'squat', title: 'Squat' },
  { key: 'bench', title: 'Bench Press' },
  { key: 'deadlift', title: 'Deadlift' },
];

/** The most a 1RM can be typed as -- the database holds to it too (20261230100000). */
export const TROPHY_MAX_KG = 700;

export function trophyTitle(key: TrophyLiftKey): string {
  return TROPHY_LIFTS.find((lift) => lift.key === key)?.title ?? key;
}

/** The lifts in a meet's order, each once, leaving out anything that isn't one of the three. */
export function trophiesInOrder(lifts: readonly TrophyLift[]): TrophyLift[] {
  return TROPHY_LIFTS.flatMap(({ key }) => {
    const lift = lifts.find((candidate) => candidate.lift === key && candidate.weightKg > 0);
    return lift ? [lift] : [];
  });
}

/** The heaviest of them (the first in a meet's order on a tie), or null with none. */
export function heaviestTrophy(lifts: readonly TrophyLift[]): TrophyLiftKey | null {
  let heaviest: TrophyLift | null = null;
  for (const lift of trophiesInOrder(lifts)) {
    if (!heaviest || lift.weightKg > heaviest.weightKg) heaviest = lift;
  }
  return heaviest?.lift ?? null;
}

/**
 * What's typed for a lift, in the person's unit: its weight in kilograms (to the hundredth, as
 * kept), null when left empty -- it comes off the case -- or what's wrong with it.
 */
export function parseTrophyWeight(
  text: string,
  unit: 'kg' | 'lb',
): { kg: number | null; error?: undefined } | { kg?: undefined; error: string } {
  const typed = text.trim().replace(',', '.');
  if (typed === '') return { kg: null };
  const value = Number(typed);
  if (!Number.isFinite(value) || value <= 0) return { error: 'Enter a weight above 0.' };
  const kg = roundWeight(toKg(value, unit));
  if (kg > TROPHY_MAX_KG) {
    return { error: `Enter ${Math.floor(fromKg(TROPHY_MAX_KG, unit))} ${unit} or less.` };
  }
  return { kg };
}
