import type { ProgramContent, ProgramDay, ProgramExercise } from './programTypes';

// The programming itself -- Harbir's, written by hand, never generated: each program's words
// (description, tags, benefits, guidance) and each variation's days, exercises, sets, reps, rest,
// notes, tips and alternatives, keyed by the program's and variation's ids in programCatalog.ts.
// A variation shows in the app once its days are here, each with its exercises; until then it's
// left out, and a program with none ready isn't shown at all. docs/WORKOUT_PROGRAMS.md says how
// it's written; programCatalog.test.ts checks every entry.

/** An exercise of Harbir's programs: 8–12 reps, 3 sets unless he says otherwise (his). */
function planned(
  slug: string,
  note: string,
  alternatives: string[],
  more: { sets?: number; tips?: string[] } = {},
): ProgramExercise {
  return {
    slug,
    sets: more.sets ?? 3,
    reps: { min: 8, max: 12 },
    note,
    alternatives,
    ...(more.tips ? { tips: more.tips } : {}),
  };
}

/** Feet low for the quads, on the hack squat or the leg press (Harbir's). */
const QUAD_BIASED_TIP = [
  'Feet low on the platform, on the hack squat or the leg press, to bias the quads.',
];

// The Legs day of both of Harbir's men's programs -- the Push / Pull / Legs and the Arnold Split
// give it exactly alike (2026-12-04): hamstrings, quads, adductors and calves, no glute exercise
// of its own (the RDL still works them). Two he named aren't separate built-ins: Cable Leg
// Extension isn't in the library, and "Barbell RDL" and "Standing Calf Raise Machine" are the
// main exercises again -- each left out.
const LEGS: ProgramDay = {
  name: 'Legs',
  muscleGroups: ['hamstrings', 'quads', 'adductors', 'calves'],
  exercises: [
    planned('bb-romanian-deadlift', 'Hamstrings and glutes', [
      'sm-romanian-deadlift',
      'db-romanian-deadlift',
    ]),
    planned('pl-hack-squat', 'Quads · quad-biased', ['pl-leg-press', 'sm-squat'], {
      tips: QUAD_BIASED_TIP,
    }),
    planned('mc-seated-leg-curl', 'Hamstrings', ['mc-lying-leg-curl', 'mc-standing-leg-curl']),
    planned('mc-leg-extension', 'Quads', ['mc-single-leg-extension']),
    planned('mc-hip-adduction', 'Adductors', ['cb-hip-adduction']),
    planned('mc-standing-calf-raise', 'Calves', ['sm-calf-raise']),
  ],
};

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
  LEGS,
];

// Harbir's Men's Arnold Split (2026-12-04): Chest, Back & Abs, then Shoulders & Arms, then Legs,
// one rotation for both schedules as the Push / Pull / Legs is -- machines and steady movements
// first, free weights among the alternatives, each line saying what the exercise is for so a swap
// keeps it. Matched to the built-ins as the Push / Pull / Legs was (docs/proposals/mens-ppl): the
// same handles and nearest machines; Weighted Decline Crunch isn't in the library, so the Ab
// Crunch Machine has one fewer alternative.
const MENS_ARNOLD_DAYS: ProgramDay[] = [
  {
    name: 'Chest, Back & Abs',
    muscleGroups: ['chest', 'back', 'abs'],
    exercises: [
      planned('mc-incline-chest-press', 'Upper chest', [
        'sm-incline-bench-press',
        'db-incline-bench-press',
      ]),
      planned('mc-pec-deck', 'Mid chest', ['cb-fly-mid', 'mc-chest-press', 'db-bench-press']),
      planned('pl-t-bar-row-upper', 'Upper and mid back · elbows flared', [
        'mc-seated-row-wide',
        'cb-seated-row-wide-bar',
      ]),
      planned('cb-lat-pulldown-wide', 'Lats', [
        'cb-lat-pulldown-neutral',
        'mc-assisted-pull-up',
        'pl-lat-pulldown',
      ]),
      planned('cb-seated-row-v-handle', 'Lats · elbows tucked', [
        'mc-seated-row-neutral',
        'cb-seated-row-single-arm',
      ]),
      planned('mc-ab-crunch', 'Abs', ['cb-crunch']),
    ],
  },
  {
    name: 'Shoulders & Arms',
    muscleGroups: ['shoulders', 'biceps', 'triceps'],
    exercises: [
      planned('mc-shoulder-press', 'Front delts', [
        'sm-shoulder-press',
        'db-seated-shoulder-press',
      ]),
      planned('mc-lateral-raise', 'Side delts', ['cb-lateral-raise', 'db-lateral-raise']),
      planned('mc-reverse-pec-deck', 'Rear delts', ['cb-rear-delt-fly', 'db-rear-delt-fly']),
      planned('mc-preacher-curl', 'Biceps · supinated', [
        'bb-preacher-curl',
        'db-incline-curl',
        'cb-curl-straight-bar',
      ]),
      planned('cb-curl-rope', 'Biceps · hammer grip', [
        'db-hammer-curl',
        'db-cross-body-hammer-curl',
      ]),
      planned('cb-pushdown-straight-bar', 'Triceps', [
        'mc-triceps-extension',
        'cb-overhead-extension-rope',
        'db-overhead-triceps-extension',
      ]),
    ],
  },
  LEGS,
];

// Harbir's Chest & Quad Priority (Upper / Lower) (2026-12-04): four days -- Upper A, Lower A,
// Upper B, Lower B -- bringing up the chest and quads, hamstrings trained, no glute exercise of its
// own. His sets: on an upper day, an exercise that's its muscle group's only one there gets 3,
// every other exercise 2 (the lower days' included). Lower B is Lower A with the hamstrings first.
// Matched as his other programs were; "Dumbbell Shoulder Press" is the seated one, as in them, and
// Cable Leg Extension and "Standing Calf Raise Machine" are left out as there.
//
// Both Upper / Lower splits' alternatives were then filled out at his ask (2026-12-04): 2-3 for
// every exercise, each the same muscle and the same movement -- machines first, then cable and
// free weights -- from the built-in library. Leg Extension, Hip Adduction and Hip Abduction keep
// one each: the library has no other active knee extension, hip adduction or hip abduction.
const CQP_LOWER = {
  hackSquat: planned(
    'pl-hack-squat',
    'Quads · quad-biased',
    ['pl-leg-press', 'sm-squat', 'pl-pendulum-squat'],
    {
      sets: 2,
      tips: QUAD_BIASED_TIP,
    },
  ),
  legExtension: planned('mc-leg-extension', 'Quads', ['mc-single-leg-extension'], { sets: 2 }),
  rdl: planned(
    'bb-romanian-deadlift',
    'Hamstrings',
    ['sm-romanian-deadlift', 'db-romanian-deadlift', 'cb-romanian-deadlift'],
    {
      sets: 2,
    },
  ),
  legCurl: planned(
    'mc-seated-leg-curl',
    'Hamstrings',
    ['mc-lying-leg-curl', 'mc-standing-leg-curl', 'cb-standing-leg-curl'],
    {
      sets: 2,
    },
  ),
  adduction: planned('mc-hip-adduction', 'Adductors', ['cb-hip-adduction'], { sets: 2 }),
  calves: planned(
    'mc-standing-calf-raise',
    'Calves',
    ['sm-calf-raise', 'pl-leg-press-calf-raise', 'db-standing-calf-raise'],
    { sets: 2 },
  ),
};

/** What every upper day of the Chest & Quad Priority shares after its chest and shoulders. */
function cqpUpper(chest: ProgramExercise[], shoulders: ProgramExercise[]): ProgramExercise[] {
  return [
    ...chest,
    planned(
      'pl-t-bar-row-upper',
      'Upper and mid back · elbows flared',
      ['mc-seated-row-wide', 'cb-seated-row-wide-bar', 'db-chest-supported-row'],
      { sets: 2 },
    ),
    planned(
      'cb-lat-pulldown-wide',
      'Lats',
      ['cb-lat-pulldown-neutral', 'mc-assisted-pull-up', 'pl-lat-pulldown'],
      {
        sets: 2,
      },
    ),
    ...shoulders,
    planned(
      'mc-preacher-curl',
      'Biceps · supinated',
      ['bb-preacher-curl', 'db-incline-curl', 'cb-curl-straight-bar'],
      {
        sets: 2,
      },
    ),
    planned(
      'cb-curl-rope',
      'Biceps · hammer grip',
      ['db-hammer-curl', 'db-cross-body-hammer-curl'],
      {
        sets: 2,
      },
    ),
    planned('cb-pushdown-straight-bar', 'Triceps', [
      'mc-triceps-extension',
      'cb-overhead-extension-rope',
      'db-overhead-triceps-extension',
    ]),
  ];
}

const CHEST_QUAD_PRIORITY_DAYS: ProgramDay[] = [
  {
    name: 'Upper A',
    muscleGroups: ['chest', 'back', 'shoulders', 'biceps', 'triceps'],
    exercises: cqpUpper(
      [planned('mc-chest-press', 'Mid chest', ['mc-pec-deck', 'db-bench-press', 'bb-bench-press'])],
      [
        planned(
          'mc-shoulder-press',
          'Front delts',
          ['sm-shoulder-press', 'db-seated-shoulder-press'],
          {
            sets: 2,
          },
        ),
        planned('mc-lateral-raise', 'Side delts', ['cb-lateral-raise', 'db-lateral-raise'], {
          sets: 2,
        }),
      ],
    ),
  },
  {
    name: 'Lower A',
    muscleGroups: ['quads', 'hamstrings', 'adductors', 'calves'],
    exercises: [
      CQP_LOWER.hackSquat,
      CQP_LOWER.legExtension,
      CQP_LOWER.rdl,
      CQP_LOWER.legCurl,
      CQP_LOWER.adduction,
      CQP_LOWER.calves,
    ],
  },
  {
    name: 'Upper B',
    muscleGroups: ['chest', 'back', 'shoulders', 'biceps', 'triceps'],
    exercises: cqpUpper(
      [
        planned(
          'mc-incline-chest-press',
          'Upper chest',
          ['sm-incline-bench-press', 'db-incline-bench-press'],
          { sets: 2 },
        ),
        planned('mc-pec-deck', 'Mid chest', ['cb-fly-mid', 'mc-chest-press', 'db-bench-press'], {
          sets: 2,
        }),
      ],
      [planned('mc-lateral-raise', 'Side delts', ['cb-lateral-raise', 'db-lateral-raise'])],
    ),
  },
  {
    name: 'Lower B',
    muscleGroups: ['hamstrings', 'quads', 'adductors', 'calves'],
    exercises: [
      CQP_LOWER.rdl,
      CQP_LOWER.legCurl,
      CQP_LOWER.hackSquat,
      CQP_LOWER.legExtension,
      CQP_LOWER.adduction,
      CQP_LOWER.calves,
    ],
  },
];

// Harbir's Glute Priority (Upper / Lower) (2026-12-04): four days -- Upper A, a glute-first Lower
// A, Upper B, a quad-first Lower B -- for the back, shoulders, arms and lower body, with no direct
// chest training. Every exercise 2 sets of 8–12 (his). He named no alternatives and asked for
// suitable ones (2-3 each, as for the Chest & Quad Priority above).
const GP = {
  upperBack: planned(
    'pl-t-bar-row-upper',
    'Upper back · elbows flared',
    ['mc-seated-row-wide', 'cb-seated-row-wide-bar', 'db-chest-supported-row'],
    { sets: 2 },
  ),
  lats: planned(
    'cb-lat-pulldown-wide',
    'Lats',
    ['cb-lat-pulldown-neutral', 'mc-assisted-pull-up', 'pl-lat-pulldown'],
    { sets: 2 },
  ),
  rdl: planned(
    'bb-romanian-deadlift',
    'Hamstrings and glutes',
    ['sm-romanian-deadlift', 'db-romanian-deadlift', 'cb-romanian-deadlift'],
    { sets: 2 },
  ),
  legCurl: planned(
    'mc-seated-leg-curl',
    'Hamstrings',
    ['mc-lying-leg-curl', 'mc-standing-leg-curl', 'cb-standing-leg-curl'],
    { sets: 2 },
  ),
  legExtension: planned('mc-leg-extension', 'Quads', ['mc-single-leg-extension'], { sets: 2 }),
  calves: planned(
    'mc-standing-calf-raise',
    'Calves',
    ['sm-calf-raise', 'pl-leg-press-calf-raise', 'db-standing-calf-raise'],
    { sets: 2 },
  ),
};

const GLUTE_PRIORITY_DAYS: ProgramDay[] = [
  {
    name: 'Upper A',
    muscleGroups: ['back', 'shoulders'],
    exercises: [
      GP.upperBack,
      GP.lats,
      planned(
        'cb-seated-row-v-handle',
        'Mid back · elbows tucked',
        ['mc-seated-row-neutral', 'cb-seated-row-single-arm', 'db-single-arm-row'],
        { sets: 2 },
      ),
      planned(
        'mc-shoulder-press',
        'Front delts',
        ['sm-shoulder-press', 'db-seated-shoulder-press'],
        {
          sets: 2,
        },
      ),
      planned('mc-lateral-raise', 'Side delts', ['cb-lateral-raise', 'db-lateral-raise'], {
        sets: 2,
      }),
    ],
  },
  {
    name: 'Lower A – Glute Focus',
    muscleGroups: ['glutes', 'hamstrings', 'quads', 'calves'],
    exercises: [
      planned('mc-hip-thrust', 'Glutes', ['pl-glute-drive', 'sm-hip-thrust', 'bb-hip-thrust'], {
        sets: 2,
      }),
      GP.rdl,
      GP.legCurl,
      planned('mc-hip-abduction', 'Glutes', ['cb-hip-abduction'], { sets: 2 }),
      GP.legExtension,
      GP.calves,
    ],
  },
  {
    name: 'Upper B',
    muscleGroups: ['back', 'biceps', 'triceps', 'abs'],
    exercises: [
      GP.upperBack,
      GP.lats,
      planned(
        'mc-preacher-curl',
        'Biceps · supinated',
        ['bb-preacher-curl', 'db-incline-curl', 'cb-curl-straight-bar'],
        { sets: 2 },
      ),
      planned(
        'cb-curl-rope',
        'Biceps · hammer grip',
        ['db-hammer-curl', 'db-cross-body-hammer-curl'],
        { sets: 2 },
      ),
      planned(
        'cb-pushdown-straight-bar',
        'Triceps',
        ['mc-triceps-extension', 'cb-overhead-extension-rope', 'db-overhead-triceps-extension'],
        { sets: 2 },
      ),
      planned('mc-ab-crunch', 'Abs', ['cb-crunch', 'db-weighted-crunch'], { sets: 2 }),
    ],
  },
  {
    name: 'Lower B – Quad Focus',
    muscleGroups: ['quads', 'hamstrings', 'adductors', 'calves'],
    exercises: [
      planned('pl-hack-squat', 'Quads', ['pl-leg-press', 'sm-squat', 'pl-pendulum-squat'], {
        sets: 2,
      }),
      GP.legExtension,
      GP.rdl,
      GP.legCurl,
      planned('mc-hip-adduction', 'Adductors', ['cb-hip-adduction'], { sets: 2 }),
      GP.calves,
    ],
  },
];

// Harbir's Chest & Arms Priority (Upper / Lower) (2026-12-04), written for men: Upper A (chest
// and triceps), Lower A (quads first), a rest day, Upper B (back and biceps), Lower B (hamstrings
// and glutes first), a rest day. Every exercise 2 sets of 8–12 (his). His alternatives, matched as
// his other programs' were: "Dumbbell Shoulder Press" the seated one; Cable Leg Extension isn't in
// the library, and "Calf Raise Machine" is the Standing Calf Raise again -- each left out.
const CAP = {
  inclinePress: planned(
    'mc-incline-chest-press',
    'Upper chest',
    ['sm-incline-bench-press', 'db-incline-bench-press'],
    { sets: 2 },
  ),
  upperBack: planned(
    'pl-t-bar-row-upper',
    'Upper back · elbows flared',
    ['mc-seated-row-wide', 'cb-seated-row-wide-bar'],
    { sets: 2 },
  ),
  lats: planned(
    'cb-lat-pulldown-wide',
    'Lats',
    ['cb-lat-pulldown-neutral', 'mc-assisted-pull-up'],
    {
      sets: 2,
    },
  ),
  sideDelts: planned('mc-lateral-raise', 'Side delts', ['cb-lateral-raise', 'db-lateral-raise'], {
    sets: 2,
  }),
  rdl: planned(
    'bb-romanian-deadlift',
    'Hamstrings and glutes',
    ['sm-romanian-deadlift', 'db-romanian-deadlift'],
    { sets: 2 },
  ),
  legCurl: planned(
    'mc-seated-leg-curl',
    'Hamstrings',
    ['mc-lying-leg-curl', 'mc-standing-leg-curl'],
    { sets: 2 },
  ),
  calves: planned('mc-standing-calf-raise', 'Calves', ['sm-calf-raise'], { sets: 2 }),
};

const CHEST_ARMS_PRIORITY_DAYS: ProgramDay[] = [
  {
    name: 'Upper A – Chest & Triceps',
    muscleGroups: ['chest', 'back', 'shoulders', 'triceps'],
    exercises: [
      CAP.inclinePress,
      planned('mc-pec-deck', 'Mid chest', ['cb-fly-mid', 'mc-chest-press', 'db-bench-press'], {
        sets: 2,
      }),
      CAP.upperBack,
      CAP.lats,
      planned(
        'mc-shoulder-press',
        'Front delts',
        ['sm-shoulder-press', 'db-seated-shoulder-press'],
        {
          sets: 2,
        },
      ),
      CAP.sideDelts,
      planned(
        'cb-pushdown-straight-bar',
        'Triceps',
        ['mc-triceps-extension', 'cb-overhead-extension-rope'],
        { sets: 2 },
      ),
    ],
  },
  {
    name: 'Lower A – Quad Focus',
    muscleGroups: ['quads', 'hamstrings', 'adductors', 'calves'],
    exercises: [
      planned('pl-hack-squat', 'Quads', ['pl-leg-press', 'sm-squat'], {
        sets: 2,
        tips: QUAD_BIASED_TIP,
      }),
      planned('mc-leg-extension', 'Quads', ['mc-single-leg-extension'], { sets: 2 }),
      CAP.legCurl,
      CAP.rdl,
      planned('mc-hip-adduction', 'Adductors', ['cb-hip-adduction'], { sets: 2 }),
      CAP.calves,
    ],
  },
  {
    name: 'Upper B – Back & Biceps',
    muscleGroups: ['chest', 'back', 'shoulders', 'biceps'],
    exercises: [
      CAP.inclinePress,
      CAP.upperBack,
      CAP.lats,
      planned(
        'cb-seated-row-v-handle',
        'Mid back · elbows tucked',
        ['mc-seated-row-neutral', 'cb-seated-row-single-arm'],
        { sets: 2 },
      ),
      CAP.sideDelts,
      planned('mc-preacher-curl', 'Biceps · supinated', ['bb-preacher-curl', 'db-incline-curl'], {
        sets: 2,
      }),
      planned(
        'cb-curl-rope',
        'Biceps · hammer grip',
        ['db-hammer-curl', 'db-cross-body-hammer-curl'],
        { sets: 2 },
      ),
    ],
  },
  {
    name: 'Lower B – Hamstring & Glute Focus',
    muscleGroups: ['glutes', 'hamstrings', 'quads', 'calves'],
    exercises: [
      planned('mc-hip-thrust', 'Glutes', ['sm-hip-thrust', 'bb-hip-thrust'], { sets: 2 }),
      CAP.rdl,
      CAP.legCurl,
      planned('pl-leg-press', 'Quads', ['pl-hack-squat', 'sm-squat'], { sets: 2 }),
      planned('mc-hip-abduction', 'Glutes', ['cb-hip-abduction'], { sets: 2 }),
      CAP.calves,
    ],
  },
];

// What each split is, in a few lines (Harbir asked for them, 2026-12-04): what it focuses on, who
// it suits, and what it puts first or leaves out -- each said only from the programming above.
const MENS_PPL_DESCRIPTION =
  'Push, Pull and Legs in turn: chest, shoulders and triceps; back, rear delts and biceps; then legs. Built on machines and stable lifts that are easy to learn, it suits beginners and experienced lifters alike. Upper body comes first, with no exercise just for the glutes.';
const MENS_ARNOLD_DESCRIPTION =
  'Chest, back and abs together, then shoulders and arms, then legs, so your shoulders and arms get a workout of their own. Machine-based and stable, it suits lifters who want extra upper-body and arm work. Upper body comes first, with no exercise just for the glutes.';
const GLUTE_PRIORITY_DESCRIPTION =
  'Four days built around your glutes, back, shoulders and arms: one lower day leads with the glutes, the other with the quads, and the upper days train your back, shoulders, arms and abs. There’s no direct chest work, so it suits lifters who’d rather leave chest out and want their glutes to lead. Stable and machine-based throughout.';
const CHEST_ARMS_PRIORITY_DESCRIPTION =
  'Upper and lower days, each twice a week, built to bring up your chest and arms: chest on both upper days, triceps on Upper A and two biceps exercises on Upper B, with a quad-first and a hamstring-and-glute lower day between. Two sets of each exercise on stable machines, for lifters training 4 days a week who want their chest and arms to lead.';
const CHEST_QUAD_PRIORITY_DESCRIPTION =
  'Upper and lower days, each twice a week, built to bring up your chest and quads: chest on both upper days and two quad exercises on every lower day. Hamstrings are trained too, but there’s no exercise just for the glutes. Stable and machine-based, for lifters who train 4 days a week.';

// And a line each to see yourself in (Harbir's ask, 2026-12-04: short, catchy, a little funny,
// gym-culture -- every one different, never saying who a split is for).
const TAGLINES = {
  ppl: 'The gym’s greatest hits, on repeat.',
  arnold: 'Old-school volume for golden-era pump chasers 🏆',
  chestQuad: 'A shelf of a chest, and quads that test your jeans’ seams 👖',
  glute: 'Peach first, everything else second 🍑',
  chestArms: 'Because sleeve-stretching arms don’t build themselves 💪',
} as const;

export const PROGRAM_CONTENT: Readonly<Record<string, ProgramContent>> = {
  'push-pull-legs': {
    variations: {
      // One rotation, Push → Pull → Legs, for both: once a week through, or twice.
      '3-day': { days: MENS_PPL_DAYS, description: MENS_PPL_DESCRIPTION, tagline: TAGLINES.ppl },
      '6-day': { days: MENS_PPL_DAYS, description: MENS_PPL_DESCRIPTION, tagline: TAGLINES.ppl },
    },
  },
  'arnold-split': {
    variations: {
      // One rotation, Chest, Back & Abs → Shoulders & Arms → Legs: once a week through, or twice.
      '3-day': {
        days: MENS_ARNOLD_DAYS,
        description: MENS_ARNOLD_DESCRIPTION,
        tagline: TAGLINES.arnold,
      },
      '6-day': {
        days: MENS_ARNOLD_DAYS,
        description: MENS_ARNOLD_DESCRIPTION,
        tagline: TAGLINES.arnold,
      },
    },
  },
  'upper-lower': {
    variations: {
      'chest-quad-priority': {
        days: CHEST_QUAD_PRIORITY_DAYS,
        description: CHEST_QUAD_PRIORITY_DESCRIPTION,
        tagline: TAGLINES.chestQuad,
      },
      'glute-priority': {
        days: GLUTE_PRIORITY_DAYS,
        description: GLUTE_PRIORITY_DESCRIPTION,
        tagline: TAGLINES.glute,
      },
      'chest-arms-priority': {
        days: CHEST_ARMS_PRIORITY_DAYS,
        description: CHEST_ARMS_PRIORITY_DESCRIPTION,
        tagline: TAGLINES.chestArms,
        // His week: two days on, a rest day, two more, a rest day.
        note: 'Upper A, Lower A, a rest day, then Upper B, Lower B and another rest day.',
      },
    },
  },
};
