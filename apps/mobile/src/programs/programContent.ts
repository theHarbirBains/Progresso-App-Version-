import type { ProgramContent, ProgramDay, ProgramExercise } from './programTypes';

// The programming itself -- Harbir's, written by hand, never generated: each program's words
// (description, tags, benefits, guidance) and each variation's days, exercises, sets, reps, rest,
// notes, tips and alternatives, keyed by the program's and variation's ids in programCatalog.ts.
// A variation shows in the app once its days are here, each with its exercises; until then it's
// left out, and a program with none ready isn't shown at all. docs/WORKOUT_PROGRAMS.md says how
// it's written; programCatalog.test.ts checks every entry.

/** Every exercise of the Men's Push / Pull / Legs: 3 sets of 8–12 (Harbir's). */
function planned(
  slug: string,
  note: string,
  alternatives: string[],
  tips?: string[],
): ProgramExercise {
  return {
    slug,
    sets: 3,
    reps: { min: 8, max: 12 },
    note,
    alternatives,
    ...(tips ? { tips } : {}),
  };
}

// Harbir's Men's Push / Pull / Legs (2026-12-04, docs/proposals/mens-ppl): upper body first, on
// machines and steady movements a beginner can learn, and no glute exercise of its own. Each line
// under an exercise says what it's for, so a swap keeps that aim; the alternatives are his, in his
// order, each matched to a built-in (two he named aren't in the library -- Hammer Curl Machine and
// Cable Leg Extension -- and two were the main exercise again, so they're left out).
const MENS_PPL_DAYS: ProgramDay[] = [
  {
    name: 'Push',
    muscleGroups: ['chest', 'shoulders', 'triceps'],
    exercises: [
      planned('mc-incline-chest-press', 'Upper chest', [
        'sm-incline-bench-press',
        'db-incline-bench-press',
      ]),
      planned('mc-pec-deck', 'Mid chest', [
        'cb-fly-mid',
        'mc-chest-press',
        'db-bench-press',
        'bb-bench-press',
      ]),
      planned('mc-shoulder-press', 'Front delts', [
        'sm-shoulder-press',
        'db-seated-shoulder-press',
      ]),
      planned('mc-lateral-raise', 'Side delts', ['cb-lateral-raise', 'db-lateral-raise']),
      planned('cb-pushdown-straight-bar', 'Triceps', [
        'mc-triceps-extension',
        'cb-overhead-extension-rope',
        'db-overhead-triceps-extension',
      ]),
    ],
  },
  {
    name: 'Pull',
    muscleGroups: ['back', 'shoulders', 'biceps'],
    exercises: [
      planned('pl-t-bar-row-upper', 'Upper and mid back · elbows flared', [
        'mc-seated-row-wide',
        'cb-seated-row-wide-bar',
      ]),
      planned('cb-lat-pulldown-wide', 'Lats', [
        'cb-lat-pulldown-neutral',
        'mc-assisted-pull-up',
        'pl-lat-pulldown',
      ]),
      planned('cb-seated-row-v-handle', 'Lats and mid back · elbows tucked', [
        'mc-seated-row-neutral',
        'cb-seated-row-single-arm',
      ]),
      planned('mc-reverse-pec-deck', 'Rear delts', ['cb-rear-delt-fly', 'db-rear-delt-fly']),
      planned('mc-preacher-curl', 'Biceps', [
        'bb-preacher-curl',
        'db-incline-curl',
        'cb-curl-straight-bar',
      ]),
      planned('cb-curl-rope', 'Biceps · hammer grip', [
        'db-hammer-curl',
        'db-cross-body-hammer-curl',
      ]),
    ],
  },
  {
    name: 'Legs',
    muscleGroups: ['hamstrings', 'quads', 'adductors', 'calves'],
    exercises: [
      planned('bb-romanian-deadlift', 'Hamstrings and glutes', [
        'sm-romanian-deadlift',
        'db-romanian-deadlift',
      ]),
      planned(
        'pl-hack-squat',
        'Quads · quad-biased',
        ['pl-leg-press', 'sm-squat'],
        ['Feet low on the platform, on the hack squat or the leg press, to bias the quads.'],
      ),
      planned('mc-seated-leg-curl', 'Hamstrings', ['mc-lying-leg-curl', 'mc-standing-leg-curl']),
      planned('mc-leg-extension', 'Quads', ['mc-single-leg-extension']),
      planned('mc-hip-adduction', 'Adductors', ['cb-hip-adduction']),
      planned('mc-standing-calf-raise', 'Calves', ['sm-calf-raise']),
    ],
  },
];

export const PROGRAM_CONTENT: Readonly<Record<string, ProgramContent>> = {
  'push-pull-legs': {
    variations: {
      // One rotation, Push → Pull → Legs, for both: once a week through, or twice.
      '3-day': { days: MENS_PPL_DAYS },
      '6-day': { days: MENS_PPL_DAYS },
    },
  },
};
