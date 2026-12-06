import type { TrophyLift, TrophyLiftKey } from '../lib/api';
import { formatWeightKg, fromKg, roundWeight, toKg } from '../lib/units';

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

/** A lift's place on the podium: 1 the top step in the middle, 2 on its left, 3 on its right. */
export type TrophyPlace = 1 | 2 | 3;

/** The podium's places, as the person picks them: left to right. */
export const TROPHY_SPOTS: readonly { place: TrophyPlace; label: string }[] = [
  { place: 2, label: 'Left' },
  { place: 1, label: 'Middle' },
  { place: 3, label: 'Right' },
];

/**
 * Each lift's place: where its owner put it (Harbir's call, 2026-12-06 -- never ordered by weight
 * for them), and any they haven't placed in the places left, the heaviest highest (a tie to the
 * first in a meet's order) -- as every case was placed before they could choose.
 */
export function podiumPlaces(
  lifts: readonly TrophyLift[],
): { lift: TrophyLift; place: TrophyPlace }[] {
  const shown = trophiesInOrder(lifts);
  const placeOf = new Map<TrophyLiftKey, TrophyPlace>();
  for (const lift of shown) {
    const place = lift.place;
    if (place && ![...placeOf.values()].includes(place)) placeOf.set(lift.lift, place);
  }
  const free = ([1, 2, 3] as const).filter((place) => ![...placeOf.values()].includes(place));
  shown
    .map((lift, order) => ({ lift, order }))
    .filter(({ lift }) => !placeOf.has(lift.lift))
    .sort((a, b) => b.lift.weightKg - a.lift.weightKg || a.order - b.order)
    .forEach(({ lift }, index) => placeOf.set(lift.lift, free[index]!));
  return shown
    .map((lift) => ({ lift, place: placeOf.get(lift.lift)! }))
    .sort((a, b) => a.place - b.place);
}

/**
 * Every lift typed, placed (podiumPlaces), with `key` moved to `place` -- the lift standing there
 * taking the place `key` had.
 */
export function moveTrophy(
  lifts: readonly TrophyLift[],
  key: TrophyLiftKey,
  place: TrophyPlace,
): Record<TrophyLiftKey, TrophyPlace | null> {
  const places: Record<TrophyLiftKey, TrophyPlace | null> = {
    squat: null,
    bench: null,
    deadlift: null,
  };
  for (const placed of podiumPlaces(lifts)) places[placed.lift.lift] = placed.place;
  const was = places[key];
  const there = TROPHY_LIFTS.find(({ key: other }) => other !== key && places[other] === place);
  if (there) places[there.key] = was;
  places[key] = place;
  return places;
}

/** Where each stands, left to right, as on a podium: second, first, third. */
export function podiumOrder<T extends { place: TrophyPlace }>(placed: readonly T[]): T[] {
  return ([2, 1, 3] as const).flatMap((place) => placed.filter((entry) => entry.place === place));
}

/**
 * The three added up in the person's unit, as a meet's total -- each as it's shown, so the total
 * is the sum of the figures on the podium -- or null unless all three are typed.
 */
export function trophyTotal(lifts: readonly TrophyLift[], unit: 'kg' | 'lb'): number | null {
  const shown = trophiesInOrder(lifts);
  if (shown.length < TROPHY_LIFTS.length) return null;
  const figures = shown.map((lift) => Number(formatWeightKg(lift.weightKg, unit)));
  return roundWeight(figures.reduce((sum, figure) => sum + figure, 0));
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
