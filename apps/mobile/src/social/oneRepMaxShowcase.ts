import type { MeasurementType } from '../exercises/movementTypes';

export type ShowcaseLiftKey = 'squat' | 'bench' | 'deadlift';

interface ShowcaseLift {
  key: ShowcaseLiftKey;
  title: string;
  /** The built-ins that count as this lift, by slug, each with what sets it apart (null for the lift itself). */
  variants: readonly { slug: string; label: string | null }[];
}

/**
 * The 1RM display case's three lifts (Harbir's call, 2026-12-03), in a meet's order -- squat,
 * bench, deadlift -- each the barbell lifts a meet counts as it: the back squat (high- or
 * low-bar), the flat barbell bench, and the deadlift (conventional or sumo). Built-ins only, by
 * slug, so a look-alike of a person's own never stands in for one.
 */
export const SHOWCASE_LIFTS: readonly ShowcaseLift[] = [
  {
    key: 'squat',
    title: 'Squat',
    variants: [
      { slug: 'bb-back-squat', label: null },
      { slug: 'bb-high-bar-squat', label: 'High-Bar' },
      { slug: 'bb-low-bar-squat', label: 'Low-Bar' },
    ],
  },
  {
    key: 'bench',
    title: 'Bench Press',
    variants: [{ slug: 'bb-bench-press', label: null }],
  },
  {
    key: 'deadlift',
    title: 'Deadlift',
    variants: [
      { slug: 'bb-deadlift', label: null },
      { slug: 'bb-sumo-deadlift', label: 'Sumo' },
    ],
  },
];

/** A lift they've done, and which of their exercises could hold its 1RM, in the lift's order. */
export interface ShowcaseCandidate {
  key: ShowcaseLiftKey;
  title: string;
  exercises: { exerciseId: string; variant: string | null }[];
}

/** One plaque: a lift's heaviest true 1RM, from whichever of its versions holds it. */
export interface ShowcaseEntry {
  key: ShowcaseLiftKey;
  title: string;
  /** What sets the version apart ("Sumo"), or null for the lift itself. */
  variant: string | null;
  exerciseId: string;
  exerciseName: string;
  weightKg: number;
  achievedAt: string;
}

/**
 * The lifts of the case they've done, each with the exercises that could hold its 1RM -- read
 * from what their profile lists, a built-in known by its slug. A lift they've never done is left
 * out, so nothing is asked about it.
 */
export function showcaseCandidates(
  exercises: readonly { exerciseId: string; measurementType: MeasurementType }[],
  slugOf: (exerciseId: string) => string | undefined,
): ShowcaseCandidate[] {
  const weighted = exercises.filter((exercise) => exercise.measurementType === 'weight_reps');
  return SHOWCASE_LIFTS.flatMap((lift) => {
    const found = lift.variants.flatMap((variant) =>
      weighted
        .filter((exercise) => slugOf(exercise.exerciseId) === variant.slug)
        .map((exercise) => ({ exerciseId: exercise.exerciseId, variant: variant.label })),
    );
    return found.length > 0 ? [{ key: lift.key, title: lift.title, exercises: found }] : [];
  });
}

/**
 * What the case holds: each lift's heaviest true 1RM across its versions (the lift's own first on
 * a tie), in a meet's order. A lift with no logged single isn't there at all -- the case is only
 * ever as wide as what they have.
 */
export function showcaseEntries(
  candidates: readonly ShowcaseCandidate[],
  records: ReadonlyMap<
    string,
    { exerciseName: string; oneRepMax: { weightKg: number; achievedAt: string } | null }
  >,
): ShowcaseEntry[] {
  return candidates.flatMap((lift) => {
    let best: ShowcaseEntry | null = null;
    for (const { exerciseId, variant } of lift.exercises) {
      const record = records.get(exerciseId);
      const max = record?.oneRepMax;
      if (!record || !max || (best && max.weightKg <= best.weightKg)) continue;
      best = {
        key: lift.key,
        title: lift.title,
        variant,
        exerciseId,
        exerciseName: record.exerciseName,
        weightKg: max.weightKg,
        achievedAt: max.achievedAt,
      };
    }
    return best ? [best] : [];
  });
}

/** The heaviest lift in the case, for its accent edge -- the first in a meet's order on a tie. */
export function heaviestLift(entries: readonly ShowcaseEntry[]): ShowcaseLiftKey | null {
  let heaviest: ShowcaseEntry | null = null;
  for (const entry of entries) {
    if (!heaviest || entry.weightKg > heaviest.weightKg) heaviest = entry;
  }
  return heaviest?.key ?? null;
}
