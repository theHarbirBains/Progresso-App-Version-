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
  more: { sets?: number; reps?: { min: number; max: number }; tips?: string[] } = {},
): ProgramExercise {
  return {
    slug,
    sets: more.sets ?? 3,
    reps: more.reps ?? { min: 8, max: 12 },
    note,
    alternatives,
    ...(more.tips ? { tips: more.tips } : {}),
  };
}

/** Feet low for the quads, on the hack squat or the leg press (Harbir's). */
const QUAD_BIASED_TIP = [
  'Feet low on the platform, on the hack squat or the leg press, to bias the quads.',
];

/** Feet high for the glutes, on the leg press (his "glute-biased foot placement"). */
const GLUTE_BIASED_TIP = ['Feet high on the platform, to bias the glutes.'];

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

// Harbir's men's Upper / Lower splits (2026-12-04): Chest & Arms, Back & Shoulder, Chest & Back,
// Arms & Shoulders, Back & Biceps and Chest Priority -- each four days, Upper A, Lower A, a rest
// day, Upper B, Lower B, a rest day; every exercise 2 sets of 8–12. They share their exercises
// (here, once each, with his alternatives, matched as his other programs' were) and their lower
// days: Lower A quads first, Lower B hamstrings first. Every exercise has 2-3 alternatives (his
// ask), but Leg Extension and Hip Adduction, which the library has only one other of, and the
// Low-to-High Cable Fly: his Incline Cable Fly isn't in the library, so his first alternative
// stands in for it, with Incline Dumbbell Fly. "Calf Raise Machine" is the Standing Calf Raise
// again, so the calf raise takes the Chest & Quad Priority's alternatives; "Overhead Tricep Machine
// Extension" is the Machine Triceps Extension, the library's one triceps machine.
const UL = {
  inclinePress: planned(
    'mc-incline-chest-press',
    'Upper chest',
    ['sm-incline-bench-press', 'db-incline-bench-press'],
    { sets: 2 },
  ),
  pecDeck: planned('mc-pec-deck', 'Mid chest', ['cb-fly-mid', 'mc-chest-press', 'db-bench-press'], {
    sets: 2,
  }),
  flatPress: planned(
    'mc-chest-press',
    'Mid chest',
    ['mc-pec-deck', 'db-bench-press', 'bb-bench-press'],
    { sets: 2 },
  ),
  upperChestFly: planned('cb-fly-low-to-high', 'Upper chest', ['db-incline-chest-fly'], {
    sets: 2,
  }),
  tBarRow: planned(
    'pl-t-bar-row-upper',
    'Upper back · elbows flared',
    ['mc-seated-row-wide', 'cb-seated-row-wide-bar'],
    { sets: 2 },
  ),
  machineRow: planned(
    'mc-seated-row-wide',
    'Upper back · elbows flared',
    ['pl-t-bar-row-upper', 'cb-seated-row-wide-bar'],
    { sets: 2 },
  ),
  cableRow: planned(
    'cb-seated-row-v-handle',
    'Mid back · elbows tucked',
    ['mc-seated-row-neutral', 'cb-seated-row-single-arm'],
    { sets: 2 },
  ),
  pulldown: planned(
    'cb-lat-pulldown-wide',
    'Lats',
    ['cb-lat-pulldown-neutral', 'mc-assisted-pull-up'],
    { sets: 2 },
  ),
  // The neutral grip first: with the machine pulldown too where he named it.
  neutralPulldown: planned(
    'cb-lat-pulldown-neutral',
    'Lats',
    ['cb-lat-pulldown-wide', 'mc-assisted-pull-up', 'pl-lat-pulldown'],
    { sets: 2 },
  ),
  neutralPulldownNoMachine: planned(
    'cb-lat-pulldown-neutral',
    'Lats',
    ['cb-lat-pulldown-wide', 'mc-assisted-pull-up'],
    { sets: 2 },
  ),
  shoulderPress: planned(
    'mc-shoulder-press',
    'Front delts',
    ['sm-shoulder-press', 'db-seated-shoulder-press'],
    { sets: 2 },
  ),
  lateralRaise: planned(
    'mc-lateral-raise',
    'Side delts',
    ['cb-lateral-raise', 'db-lateral-raise'],
    { sets: 2 },
  ),
  reversePecDeck: planned(
    'mc-reverse-pec-deck',
    'Rear delts',
    ['cb-rear-delt-fly', 'db-rear-delt-fly'],
    { sets: 2 },
  ),
  preacherCurl: planned(
    'mc-preacher-curl',
    'Biceps · supinated',
    ['bb-preacher-curl', 'db-incline-curl'],
    { sets: 2 },
  ),
  hammerCurl: planned(
    'cb-curl-rope',
    'Biceps · hammer grip',
    ['db-hammer-curl', 'db-cross-body-hammer-curl'],
    { sets: 2 },
  ),
  pushdown: planned(
    'cb-pushdown-straight-bar',
    'Triceps',
    ['mc-triceps-extension', 'cb-overhead-extension-rope'],
    { sets: 2 },
  ),
  overheadExtension: planned(
    'cb-overhead-extension-rope',
    'Triceps · overhead',
    ['db-overhead-triceps-extension', 'mc-triceps-extension'],
    { sets: 2 },
  ),
  hackSquat: planned('pl-hack-squat', 'Quads', ['pl-leg-press', 'sm-squat'], {
    sets: 2,
    tips: QUAD_BIASED_TIP,
  }),
  legPress: planned('pl-leg-press', 'Quads', ['pl-hack-squat', 'sm-squat'], { sets: 2 }),
  legExtension: planned('mc-leg-extension', 'Quads', ['mc-single-leg-extension'], { sets: 2 }),
  legCurl: planned(
    'mc-seated-leg-curl',
    'Hamstrings',
    ['mc-lying-leg-curl', 'mc-standing-leg-curl'],
    { sets: 2 },
  ),
  rdl: planned(
    'bb-romanian-deadlift',
    'Hamstrings',
    ['sm-romanian-deadlift', 'db-romanian-deadlift'],
    { sets: 2 },
  ),
  adduction: planned('mc-hip-adduction', 'Adductors', ['cb-hip-adduction'], { sets: 2 }),
  calves: planned(
    'mc-standing-calf-raise',
    'Calves',
    ['sm-calf-raise', 'pl-leg-press-calf-raise', 'db-standing-calf-raise'],
    { sets: 2 },
  ),
};

/** The glute work his women's split adds to them. */
const UL_GLUTES = {
  hipThrust: planned('mc-hip-thrust', 'Glutes', ['sm-hip-thrust', 'bb-hip-thrust'], { sets: 2 }),
  hipAbduction: planned('mc-hip-abduction', 'Glutes', ['cb-hip-abduction'], { sets: 2 }),
  rdl: planned(
    'bb-romanian-deadlift',
    'Hamstrings and glutes',
    ['sm-romanian-deadlift', 'db-romanian-deadlift'],
    { sets: 2 },
  ),
};

/** Lower A: the quads first. */
const QUAD_PRIORITY_DAY: ProgramDay = {
  name: 'Lower A – Quad Priority',
  muscleGroups: ['quads', 'hamstrings', 'adductors', 'calves'],
  exercises: [UL.hackSquat, UL.legExtension, UL.legCurl, UL.rdl, UL.adduction, UL.calves],
};

/** Lower B: the hamstrings first. */
const HAMSTRING_PRIORITY_DAY: ProgramDay = {
  name: 'Lower B – Hamstring Priority',
  muscleGroups: ['hamstrings', 'quads', 'adductors', 'calves'],
  exercises: [UL.rdl, UL.legCurl, UL.legPress, UL.legExtension, UL.adduction, UL.calves],
};

/** A men's Upper / Lower split's four days: its two upper days round the shared lower ones. */
function upperLowerDays(upperA: ProgramDay, upperB: ProgramDay): ProgramDay[] {
  return [upperA, QUAD_PRIORITY_DAY, upperB, HAMSTRING_PRIORITY_DAY];
}

const CHEST_ARMS_PRIORITY_DAYS = upperLowerDays(
  {
    name: 'Upper A – Chest & Triceps',
    muscleGroups: ['chest', 'back', 'shoulders', 'triceps'],
    exercises: [
      UL.inclinePress,
      UL.pecDeck,
      UL.tBarRow,
      UL.pulldown,
      UL.shoulderPress,
      UL.lateralRaise,
      UL.pushdown,
    ],
  },
  {
    name: 'Upper B – Back & Biceps',
    muscleGroups: ['chest', 'back', 'shoulders', 'biceps'],
    exercises: [
      UL.inclinePress,
      UL.tBarRow,
      UL.pulldown,
      UL.cableRow,
      UL.lateralRaise,
      UL.preacherCurl,
      UL.hammerCurl,
    ],
  },
);

const BACK_SHOULDER_PRIORITY_DAYS = upperLowerDays(
  {
    name: 'Upper A – Back Width & Shoulders',
    muscleGroups: ['back', 'chest', 'shoulders', 'biceps', 'triceps'],
    exercises: [
      UL.neutralPulldown,
      UL.tBarRow,
      UL.inclinePress,
      UL.shoulderPress,
      UL.lateralRaise,
      UL.preacherCurl,
      UL.pushdown,
    ],
  },
  {
    name: 'Upper B – Back Thickness & Arms',
    muscleGroups: ['back', 'chest', 'shoulders', 'biceps', 'triceps'],
    exercises: [
      UL.cableRow,
      UL.machineRow,
      UL.pulldown,
      UL.pecDeck,
      UL.lateralRaise,
      UL.reversePecDeck,
      UL.hammerCurl,
      UL.pushdown,
    ],
  },
);

const CHEST_BACK_PRIORITY_DAYS = upperLowerDays(
  {
    name: 'Upper A – Chest Emphasis',
    muscleGroups: ['chest', 'back', 'shoulders', 'triceps'],
    exercises: [
      UL.inclinePress,
      UL.flatPress,
      UL.tBarRow,
      UL.pulldown,
      UL.lateralRaise,
      UL.pushdown,
    ],
  },
  {
    name: 'Upper B – Back Emphasis',
    muscleGroups: ['chest', 'back', 'biceps'],
    exercises: [
      UL.inclinePress,
      UL.pecDeck,
      UL.tBarRow,
      UL.neutralPulldownNoMachine,
      UL.cableRow,
      UL.preacherCurl,
      UL.hammerCurl,
    ],
  },
);

const ARMS_SHOULDERS_PRIORITY_DAYS = upperLowerDays(
  {
    name: 'Upper A – Shoulders & Triceps',
    muscleGroups: ['shoulders', 'triceps', 'chest', 'back'],
    exercises: [
      UL.shoulderPress,
      UL.lateralRaise,
      UL.reversePecDeck,
      UL.pushdown,
      UL.inclinePress,
      UL.tBarRow,
    ],
  },
  {
    name: 'Upper B – Biceps & Triceps',
    muscleGroups: ['biceps', 'triceps', 'shoulders', 'chest', 'back'],
    exercises: [
      UL.preacherCurl,
      UL.hammerCurl,
      UL.pushdown,
      UL.overheadExtension,
      UL.lateralRaise,
      UL.pecDeck,
      UL.pulldown,
    ],
  },
);

const BACK_BICEPS_PRIORITY_DAYS = upperLowerDays(
  {
    name: 'Upper A – Back Width & Biceps',
    muscleGroups: ['back', 'biceps', 'chest', 'shoulders'],
    exercises: [
      UL.neutralPulldown,
      UL.tBarRow,
      UL.preacherCurl,
      UL.hammerCurl,
      UL.inclinePress,
      UL.lateralRaise,
    ],
  },
  {
    name: 'Upper B – Back Thickness & Arms',
    muscleGroups: ['back', 'biceps', 'triceps', 'shoulders'],
    exercises: [
      UL.cableRow,
      UL.machineRow,
      UL.pulldown,
      UL.preacherCurl,
      UL.hammerCurl,
      UL.pushdown,
      UL.reversePecDeck,
    ],
  },
);

const CHEST_PRIORITY_DAYS = upperLowerDays(
  {
    name: 'Upper A – Chest & Triceps',
    muscleGroups: ['chest', 'triceps', 'shoulders', 'back'],
    exercises: [
      UL.inclinePress,
      UL.pecDeck,
      UL.upperChestFly,
      UL.pushdown,
      UL.shoulderPress,
      UL.tBarRow,
    ],
  },
  {
    name: 'Upper B – Chest & Back',
    muscleGroups: ['chest', 'back', 'shoulders', 'biceps'],
    exercises: [
      UL.inclinePress,
      UL.flatPress,
      UL.tBarRow,
      UL.pulldown,
      UL.cableRow,
      UL.lateralRaise,
      UL.preacherCurl,
    ],
  },
);

// Harbir's Back & Glute Priority (Upper / Lower) (2026-12-04), written for women: back width and
// shoulders, a glute-and-hamstring lower day, back thickness and arms, a quad-and-glute lower day
// -- a hip thrust on both -- and no chest exercise. The same exercises as his men's splits, with
// his alternatives (Hip Abduction keeps one: the library has no other active hip abduction).
const BACK_GLUTE_PRIORITY_DAYS: ProgramDay[] = [
  {
    name: 'Upper A – Back Width & Shoulders',
    muscleGroups: ['back', 'shoulders'],
    exercises: [UL.neutralPulldown, UL.tBarRow, UL.cableRow, UL.lateralRaise, UL.reversePecDeck],
  },
  {
    name: 'Lower A – Glute & Hamstring Focus',
    muscleGroups: ['glutes', 'hamstrings', 'quads', 'calves'],
    exercises: [
      UL_GLUTES.hipThrust,
      UL_GLUTES.rdl,
      UL.legCurl,
      UL_GLUTES.hipAbduction,
      UL.legExtension,
      UL.calves,
    ],
  },
  {
    name: 'Upper B – Back Thickness & Arms',
    muscleGroups: ['back', 'biceps', 'triceps', 'shoulders'],
    exercises: [
      UL.tBarRow,
      UL.pulldown,
      UL.cableRow,
      UL.preacherCurl,
      UL.pushdown,
      UL.lateralRaise,
    ],
  },
  {
    name: 'Lower B – Quad & Glute Focus',
    muscleGroups: ['quads', 'glutes', 'hamstrings', 'adductors', 'calves'],
    exercises: [
      UL.hackSquat,
      UL_GLUTES.hipThrust,
      UL.legExtension,
      UL.legCurl,
      UL_GLUTES.hipAbduction,
      UL.adduction,
      UL.calves,
    ],
  },
];

// Harbir's Upper Body & Glute Priority (Upper / Lower) (2026-12-04): shoulders and arms, a glute-
// and-hamstring lower day, back and shoulders, a glute-first lower day -- the glutes, shoulders and
// arms doing the most work, little direct quad and hamstring work and no chest exercise. Every
// exercise 2 sets of 8–12 with his alternatives, the same as his other Upper / Lower splits' (Leg
// Extension and Hip Abduction keep one: Cable Leg Extension isn't in the library, and it has no
// other active hip abduction).
const UPPER_BODY_GLUTE_PRIORITY_DAYS: ProgramDay[] = [
  {
    name: 'Upper A – Shoulders & Arms',
    muscleGroups: ['shoulders', 'biceps', 'triceps', 'back'],
    exercises: [
      UL.shoulderPress,
      UL.lateralRaise,
      UL.reversePecDeck,
      UL.preacherCurl,
      UL.hammerCurl,
      UL.pushdown,
      UL.pulldown,
    ],
  },
  {
    name: 'Lower A – Glute & Hamstring',
    muscleGroups: ['glutes', 'hamstrings'],
    exercises: [UL_GLUTES.hipThrust, UL_GLUTES.rdl, UL_GLUTES.hipAbduction, UL.legCurl],
  },
  {
    name: 'Upper B – Back & Shoulders',
    muscleGroups: ['back', 'shoulders', 'biceps', 'triceps'],
    exercises: [
      UL.tBarRow,
      UL.neutralPulldownNoMachine,
      UL.cableRow,
      UL.lateralRaise,
      UL.preacherCurl,
      UL.pushdown,
    ],
  },
  {
    name: 'Lower B – Glute Priority',
    muscleGroups: ['glutes', 'hamstrings', 'quads'],
    exercises: [UL_GLUTES.hipThrust, UL_GLUTES.hipAbduction, UL_GLUTES.rdl, UL.legExtension],
  },
];

// Harbir's splits for everyone (2026-12-04): the Balanced Full Body A / B, the 2-day Upper / Lower,
// Full Body Strength & Hypertrophy A / B, the 2-day Push / Pull, the Balanced Full Body A / B / C and
// Lower / Upper / Lower. Every exercise 3 sets of 8–12 unless he said otherwise, with his
// alternatives, matched as his other programs' were. Two he named aren't in the library and are
// left out -- Weighted Decline Crunch and Cable Leg Extension -- and "High-Foot Leg Press" is the
// glute-biased Leg Press again. The hack squat carries the quad-biased tip where he named a
// Low-Foot Leg Press among its alternatives.
const BASE = {
  inclinePress: planned('mc-incline-chest-press', 'Upper chest', [
    'sm-incline-bench-press',
    'db-incline-bench-press',
  ]),
  pecDeck: planned('mc-pec-deck', 'Mid chest', ['cb-fly-mid', 'mc-chest-press', 'db-bench-press']),
  // Where he named only two alternatives.
  pecDeckTwo: planned('mc-pec-deck', 'Mid chest', ['cb-fly-mid', 'mc-chest-press']),
  flatPress: planned('mc-chest-press', 'Mid chest', ['db-bench-press', 'bb-bench-press']),
  tBarRow: planned('pl-t-bar-row-upper', 'Upper back · elbows flared', [
    'mc-seated-row-wide',
    'cb-seated-row-wide-bar',
  ]),
  pulldown: planned('cb-lat-pulldown-wide', 'Lats', [
    'cb-lat-pulldown-neutral',
    'mc-assisted-pull-up',
  ]),
  cableRow: planned('cb-seated-row-v-handle', 'Mid back · elbows tucked', [
    'mc-seated-row-neutral',
    'cb-seated-row-single-arm',
  ]),
  shoulderPress: planned('mc-shoulder-press', 'Front delts', [
    'sm-shoulder-press',
    'db-seated-shoulder-press',
  ]),
  lateralRaise: planned('mc-lateral-raise', 'Side delts', ['cb-lateral-raise', 'db-lateral-raise']),
  reversePecDeck: planned('mc-reverse-pec-deck', 'Rear delts', [
    'cb-rear-delt-fly',
    'db-rear-delt-fly',
  ]),
  preacherCurl: planned('mc-preacher-curl', 'Biceps · supinated', [
    'bb-preacher-curl',
    'db-incline-curl',
  ]),
  hammerCurl: planned('cb-curl-rope', 'Biceps · hammer grip', [
    'db-hammer-curl',
    'db-cross-body-hammer-curl',
  ]),
  pushdown: planned('cb-pushdown-straight-bar', 'Triceps', [
    'mc-triceps-extension',
    'cb-overhead-extension-rope',
  ]),
  hackSquat: planned('pl-hack-squat', 'Quads', ['pl-leg-press', 'sm-squat'], {
    tips: QUAD_BIASED_TIP,
  }),
  // Where he named the Leg Press itself, not a low-foot one.
  hackSquatPlain: planned('pl-hack-squat', 'Quads', ['pl-leg-press', 'sm-squat']),
  legPress: planned('pl-leg-press', 'Quads', ['pl-hack-squat', 'sm-squat']),
  gluteLegPress: planned('pl-leg-press', 'Glutes · feet high', ['sm-squat'], {
    tips: GLUTE_BIASED_TIP,
  }),
  legExtension: planned('mc-leg-extension', 'Quads', ['mc-single-leg-extension']),
  legCurl: planned('mc-seated-leg-curl', 'Hamstrings', [
    'mc-lying-leg-curl',
    'mc-standing-leg-curl',
  ]),
  rdl: planned('bb-romanian-deadlift', 'Hamstrings and glutes', [
    'sm-romanian-deadlift',
    'db-romanian-deadlift',
  ]),
  hipThrust: planned('mc-hip-thrust', 'Glutes', ['sm-hip-thrust', 'bb-hip-thrust']),
  hipAbduction: planned('mc-hip-abduction', 'Glutes', ['cb-hip-abduction']),
  adduction: planned('mc-hip-adduction', 'Adductors', ['cb-hip-adduction']),
  calves: planned('mc-standing-calf-raise', 'Calves', [
    'pl-seated-calf-raise',
    'pl-leg-press-calf-raise',
  ]),
  abCrunch: planned('mc-ab-crunch', 'Abs', ['cb-crunch']),
  // His third batch's (2026-12-04): the pec deck with two flies (Low-to-High Cable Fly standing in
  // for his Incline Cable Fly, which the library hasn't got); the pushdown where he named a
  // Straight-Bar Pushdown -- the pushdown itself again, so left out; the Cable Bicep Curl, the
  // straight-bar one (his Straight-Bar Cable Curl is it again).
  pecDeckFlies: planned('mc-pec-deck', 'Mid chest', ['cb-fly-mid', 'cb-fly-low-to-high']),
  pushdownBar: planned('cb-pushdown-straight-bar', 'Triceps', ['mc-triceps-extension']),
  overheadExtension: planned('cb-overhead-extension-rope', 'Triceps · overhead', [
    'db-overhead-triceps-extension',
    'mc-triceps-extension',
  ]),
  inclineSmithPress: planned('sm-incline-bench-press', 'Upper chest', [
    'mc-incline-chest-press',
    'db-incline-bench-press',
  ]),
  machineRow: planned('mc-seated-row-wide', 'Upper back · elbows flared', [
    'pl-t-bar-row-upper',
    'cb-seated-row-wide-bar',
  ]),
  neutralPulldown: planned('cb-lat-pulldown-neutral', 'Lats', [
    'cb-lat-pulldown-wide',
    'mc-assisted-pull-up',
  ]),
  quadLegPress: planned('pl-leg-press', 'Quads · feet low', ['pl-hack-squat', 'sm-squat'], {
    tips: QUAD_BIASED_TIP,
  }),
  cableCurl: planned('cb-curl-straight-bar', 'Biceps', ['bb-ez-bar-curl']),
  gluteKickback: planned('cb-glute-kickback', 'Glutes', ['mc-glute-kickback', 'sm-reverse-lunge']),
};

/** Full Body A of both his Balanced Full Body splits: chest and quads first. */
const FULL_BODY_A_EXERCISES = [
  BASE.inclinePress,
  BASE.tBarRow,
  BASE.hackSquat,
  BASE.legCurl,
  BASE.lateralRaise,
  BASE.preacherCurl,
  BASE.pushdown,
  BASE.abCrunch,
];
const FULL_BODY_A_MUSCLES: ProgramDay['muscleGroups'] = [
  'chest',
  'back',
  'quads',
  'hamstrings',
  'shoulders',
  'biceps',
  'triceps',
  'abs',
];

const FULL_BODY_AB_DAYS: ProgramDay[] = [
  { name: 'Full Body A', muscleGroups: FULL_BODY_A_MUSCLES, exercises: FULL_BODY_A_EXERCISES },
  {
    name: 'Full Body B',
    muscleGroups: ['chest', 'back', 'glutes', 'hamstrings', 'shoulders', 'calves', 'adductors'],
    exercises: [
      BASE.pecDeck,
      BASE.pulldown,
      BASE.hipThrust,
      BASE.rdl,
      BASE.shoulderPress,
      BASE.reversePecDeck,
      BASE.calves,
      BASE.adduction,
    ],
  },
];

const UPPER_LOWER_2_DAY_DAYS: ProgramDay[] = [
  {
    name: 'Upper Body',
    muscleGroups: ['chest', 'back', 'shoulders', 'biceps', 'triceps'],
    exercises: [
      BASE.inclinePress,
      BASE.pecDeck,
      BASE.tBarRow,
      BASE.pulldown,
      BASE.shoulderPress,
      BASE.lateralRaise,
      BASE.preacherCurl,
      BASE.pushdown,
    ],
  },
  {
    name: 'Lower Body',
    muscleGroups: ['quads', 'glutes', 'hamstrings', 'adductors', 'calves', 'abs'],
    exercises: [
      BASE.hackSquat,
      BASE.hipThrust,
      BASE.rdl,
      BASE.legCurl,
      BASE.legExtension,
      BASE.hipAbduction,
      BASE.adduction,
      BASE.calves,
      BASE.abCrunch,
    ],
  },
];

// Full Body Strength & Hypertrophy A / B: his reps -- 6–10 for every compound lift on the strength
// day, 10–15 for the isolation work on the hypertrophy day and 8–12 for the rest of it.
const heavy = (exercise: ProgramExercise): ProgramExercise => ({
  ...exercise,
  reps: { min: 6, max: 10 },
});
const pump = (exercise: ProgramExercise): ProgramExercise => ({
  ...exercise,
  reps: { min: 10, max: 15 },
});

const STRENGTH_HYPERTROPHY_DAYS: ProgramDay[] = [
  {
    name: 'Full Body A – Strength Emphasis',
    muscleGroups: ['quads', 'chest', 'back', 'hamstrings', 'shoulders'],
    exercises: [
      heavy(BASE.hackSquatPlain),
      heavy(BASE.inclinePress),
      heavy(BASE.tBarRow),
      heavy(BASE.rdl),
      heavy(BASE.shoulderPress),
      heavy(BASE.pulldown),
    ],
  },
  {
    name: 'Full Body B – Hypertrophy Emphasis',
    muscleGroups: [
      'quads',
      'hamstrings',
      'chest',
      'back',
      'shoulders',
      'biceps',
      'triceps',
      'calves',
      'abs',
    ],
    exercises: [
      pump(BASE.legExtension),
      pump(BASE.legCurl),
      pump(BASE.pecDeckTwo),
      BASE.cableRow,
      pump(BASE.lateralRaise),
      pump(BASE.preacherCurl),
      pump(BASE.pushdown),
      pump(BASE.calves),
      pump(BASE.abCrunch),
    ],
  },
];

const PUSH_PULL_2_DAY_DAYS: ProgramDay[] = [
  {
    name: 'Push + Quads',
    muscleGroups: ['quads', 'chest', 'shoulders', 'triceps'],
    exercises: [
      BASE.hackSquatPlain,
      BASE.inclinePress,
      BASE.pecDeckTwo,
      BASE.shoulderPress,
      BASE.lateralRaise,
      BASE.pushdown,
      BASE.legExtension,
    ],
  },
  {
    name: 'Pull + Posterior Chain',
    muscleGroups: ['hamstrings', 'glutes', 'back', 'shoulders', 'biceps', 'calves'],
    exercises: [
      BASE.rdl,
      BASE.legCurl,
      BASE.pulldown,
      BASE.tBarRow,
      BASE.cableRow,
      BASE.reversePecDeck,
      BASE.preacherCurl,
      BASE.hammerCurl,
      BASE.calves,
    ],
  },
];

const FULL_BODY_ABC_DAYS: ProgramDay[] = [
  {
    name: 'Full Body A – Chest & Quad Emphasis',
    muscleGroups: FULL_BODY_A_MUSCLES,
    exercises: FULL_BODY_A_EXERCISES,
  },
  {
    name: 'Full Body B – Back & Posterior Chain Emphasis',
    muscleGroups: ['back', 'chest', 'hamstrings', 'glutes', 'shoulders', 'biceps', 'calves'],
    exercises: [
      BASE.pulldown,
      BASE.pecDeck,
      BASE.rdl,
      BASE.hipThrust,
      BASE.shoulderPress,
      BASE.reversePecDeck,
      BASE.hammerCurl,
      BASE.calves,
    ],
  },
  {
    name: 'Full Body C – Balanced Development',
    muscleGroups: [
      'chest',
      'back',
      'quads',
      'hamstrings',
      'shoulders',
      'triceps',
      'biceps',
      'glutes',
    ],
    exercises: [
      BASE.flatPress,
      BASE.cableRow,
      BASE.legPress,
      BASE.legExtension,
      BASE.legCurl,
      BASE.lateralRaise,
      BASE.pushdown,
      BASE.preacherCurl,
      BASE.hipAbduction,
    ],
  },
];

const LOWER_UPPER_LOWER_DAYS: ProgramDay[] = [
  {
    name: 'Lower A – Quad Emphasis',
    muscleGroups: ['quads', 'glutes', 'hamstrings', 'adductors', 'calves'],
    exercises: [
      BASE.hackSquat,
      BASE.legExtension,
      BASE.hipThrust,
      BASE.legCurl,
      BASE.adduction,
      BASE.calves,
    ],
  },
  {
    name: 'Upper – Complete Upper Body',
    muscleGroups: ['chest', 'back', 'shoulders', 'biceps', 'triceps'],
    exercises: [
      BASE.inclinePress,
      BASE.pecDeckTwo,
      BASE.tBarRow,
      BASE.pulldown,
      BASE.shoulderPress,
      BASE.lateralRaise,
      BASE.preacherCurl,
      BASE.pushdown,
    ],
  },
  {
    name: 'Lower B – Glute & Hamstring Emphasis',
    muscleGroups: ['glutes', 'hamstrings', 'quads', 'calves', 'abs'],
    exercises: [
      BASE.rdl,
      BASE.hipThrust,
      BASE.legCurl,
      BASE.hipAbduction,
      BASE.gluteLegPress,
      BASE.calves,
      BASE.abCrunch,
    ],
  },
];

// Harbir's third batch (2026-12-04), for anyone -- each 3 sets of 8–12 with his alternatives, from
// the exercises above. (His Quad & Glute Development 3-day, Body-Part Specialization 5-day, Arms &
// Shoulders Specialization 5-day and Quad & Glute Priority 5-day weren't added: each is a split
// already here again -- his rule.)

/** Push / Pull Swap: Push / Pull / Legs with the biceps on the push day, the triceps on the pull. */
const PUSH_PULL_SWAP_3_DAY_DAYS: ProgramDay[] = [
  {
    name: 'Chest, Shoulders & Biceps',
    muscleGroups: ['chest', 'shoulders', 'biceps'],
    exercises: [
      BASE.inclinePress,
      BASE.pecDeck,
      BASE.shoulderPress,
      BASE.lateralRaise,
      BASE.preacherCurl,
      BASE.hammerCurl,
    ],
  },
  {
    name: 'Legs',
    muscleGroups: ['quads', 'hamstrings', 'glutes', 'adductors', 'calves', 'abs'],
    exercises: [
      BASE.hackSquat,
      BASE.rdl,
      BASE.legCurl,
      BASE.legExtension,
      BASE.hipThrust,
      BASE.adduction,
      BASE.calves,
      BASE.abCrunch,
    ],
  },
  {
    name: 'Back & Triceps',
    muscleGroups: ['back', 'shoulders', 'triceps'],
    exercises: [
      BASE.tBarRow,
      BASE.pulldown,
      BASE.cableRow,
      BASE.reversePecDeck,
      BASE.pushdownBar,
      BASE.overheadExtension,
    ],
  },
];

/** Push / Pull Swap × 2: the same pairings twice, the second round with other exercises. */
const PUSH_PULL_SWAP_6_DAY_DAYS: ProgramDay[] = [
  {
    name: 'Chest, Shoulders & Biceps A',
    muscleGroups: ['chest', 'shoulders', 'biceps'],
    exercises: [
      BASE.inclinePress,
      BASE.pecDeckTwo,
      BASE.shoulderPress,
      BASE.lateralRaise,
      BASE.preacherCurl,
      BASE.hammerCurl,
    ],
  },
  {
    name: 'Legs A – Quad Emphasis',
    muscleGroups: ['quads', 'hamstrings', 'calves'],
    exercises: [BASE.hackSquat, BASE.legExtension, BASE.legCurl, BASE.calves],
  },
  {
    name: 'Back & Triceps A',
    muscleGroups: ['back', 'triceps'],
    exercises: [
      BASE.tBarRow,
      BASE.pulldown,
      BASE.cableRow,
      BASE.pushdownBar,
      BASE.overheadExtension,
    ],
  },
  {
    name: 'Chest, Shoulders & Biceps B',
    muscleGroups: ['chest', 'shoulders', 'biceps'],
    exercises: [
      BASE.flatPress,
      BASE.inclinePress,
      BASE.lateralRaise,
      BASE.reversePecDeck,
      BASE.preacherCurl,
      BASE.cableCurl,
    ],
  },
  {
    name: 'Legs B – Glute & Hamstring Emphasis',
    muscleGroups: ['hamstrings', 'glutes', 'quads', 'calves'],
    exercises: [
      BASE.rdl,
      BASE.hipThrust,
      BASE.legCurl,
      BASE.hipAbduction,
      BASE.gluteLegPress,
      BASE.calves,
    ],
  },
  {
    name: 'Back & Triceps B',
    muscleGroups: ['back', 'shoulders', 'triceps'],
    exercises: [
      BASE.neutralPulldown,
      BASE.machineRow,
      BASE.reversePecDeck,
      BASE.pushdownBar,
      BASE.overheadExtension,
    ],
  },
];

/** Glute Priority: glutes on both lower days, round one upper day. */
const GLUTE_PRIORITY_3_DAY_DAYS: ProgramDay[] = [
  {
    name: 'Glutes & Hamstrings',
    muscleGroups: ['glutes', 'hamstrings', 'calves'],
    exercises: [BASE.hipThrust, BASE.rdl, BASE.legCurl, BASE.hipAbduction, BASE.calves],
  },
  {
    name: 'Upper Body',
    muscleGroups: ['back', 'chest', 'shoulders', 'biceps', 'triceps'],
    exercises: [
      BASE.pulldown,
      BASE.tBarRow,
      BASE.inclinePress,
      BASE.lateralRaise,
      BASE.reversePecDeck,
      BASE.preacherCurl,
      BASE.pushdown,
    ],
  },
  {
    name: 'Glutes & Quads',
    muscleGroups: ['glutes', 'quads', 'hamstrings', 'adductors'],
    exercises: [
      BASE.hackSquat,
      BASE.hipThrust,
      BASE.legExtension,
      BASE.hipAbduction,
      BASE.legCurl,
      BASE.adduction,
    ],
  },
];

/** Glutes, Back & Shoulders: no chest exercise on either schedule. */
const GLUTES_HAMSTRINGS_DAY: ProgramDay = {
  name: 'Glutes & Hamstrings',
  muscleGroups: ['glutes', 'hamstrings'],
  exercises: [BASE.hipThrust, BASE.rdl, BASE.legCurl, BASE.hipAbduction],
};

const GLUTES_BACK_SHOULDERS_3_DAY_DAYS: ProgramDay[] = [
  GLUTES_HAMSTRINGS_DAY,
  {
    name: 'Back & Shoulders',
    muscleGroups: ['back', 'shoulders'],
    exercises: [
      BASE.pulldown,
      BASE.tBarRow,
      BASE.cableRow,
      BASE.shoulderPress,
      BASE.lateralRaise,
      BASE.reversePecDeck,
    ],
  },
  {
    name: 'Quads, Glutes & Arms',
    muscleGroups: ['quads', 'glutes', 'biceps', 'triceps', 'calves'],
    exercises: [
      BASE.hackSquat,
      BASE.legExtension,
      BASE.hipThrust,
      BASE.hipAbduction,
      BASE.preacherCurl,
      BASE.pushdown,
      BASE.calves,
    ],
  },
];

const GLUTES_BACK_SHOULDERS_5_DAY_DAYS: ProgramDay[] = [
  GLUTES_HAMSTRINGS_DAY,
  {
    name: 'Back & Shoulders',
    muscleGroups: ['back', 'shoulders'],
    exercises: [
      BASE.pulldown,
      BASE.tBarRow,
      BASE.shoulderPress,
      BASE.lateralRaise,
      BASE.reversePecDeck,
    ],
  },
  {
    name: 'Quads & Glutes',
    muscleGroups: ['quads', 'glutes', 'calves'],
    exercises: [BASE.hackSquat, BASE.legExtension, BASE.hipThrust, BASE.hipAbduction, BASE.calves],
  },
  {
    name: 'Arms & Back',
    muscleGroups: ['back', 'biceps', 'triceps'],
    exercises: [
      BASE.cableRow,
      BASE.neutralPulldown,
      BASE.preacherCurl,
      BASE.hammerCurl,
      BASE.pushdownBar,
      BASE.overheadExtension,
    ],
  },
  {
    name: 'Glutes & Hamstrings',
    muscleGroups: ['glutes', 'hamstrings', 'quads'],
    exercises: [BASE.hipThrust, BASE.rdl, BASE.legCurl, BASE.hipAbduction, BASE.gluteLegPress],
  },
];

const PUSH_PULL_LEGS_UPPER_LOWER_DAYS: ProgramDay[] = [
  {
    name: 'Push',
    muscleGroups: ['chest', 'shoulders', 'triceps'],
    exercises: [
      BASE.inclinePress,
      BASE.pecDeck,
      BASE.shoulderPress,
      BASE.lateralRaise,
      BASE.pushdownBar,
      BASE.overheadExtension,
    ],
  },
  {
    name: 'Pull',
    muscleGroups: ['back', 'shoulders', 'biceps'],
    exercises: [
      BASE.tBarRow,
      BASE.pulldown,
      BASE.cableRow,
      BASE.reversePecDeck,
      BASE.preacherCurl,
      BASE.hammerCurl,
    ],
  },
  {
    name: 'Legs',
    muscleGroups: ['quads', 'hamstrings', 'glutes', 'calves'],
    exercises: [
      BASE.hackSquat,
      BASE.rdl,
      BASE.legCurl,
      BASE.legExtension,
      BASE.hipThrust,
      BASE.calves,
    ],
  },
  {
    name: 'Upper',
    muscleGroups: ['chest', 'back', 'shoulders', 'biceps', 'triceps'],
    exercises: [
      BASE.inclinePress,
      BASE.machineRow,
      BASE.neutralPulldown,
      BASE.lateralRaise,
      BASE.preacherCurl,
      BASE.pushdown,
    ],
  },
  {
    name: 'Lower',
    muscleGroups: ['quads', 'glutes', 'hamstrings', 'adductors', 'calves', 'abs'],
    exercises: [
      BASE.legPress,
      BASE.hipThrust,
      BASE.legCurl,
      BASE.legExtension,
      BASE.hipAbduction,
      BASE.adduction,
      BASE.calves,
      BASE.abCrunch,
    ],
  },
];

const BODYBUILDING_SPECIALIZATION_DAYS: ProgramDay[] = [
  {
    name: 'Chest',
    muscleGroups: ['chest', 'triceps'],
    exercises: [BASE.inclinePress, BASE.flatPress, BASE.pecDeckFlies, BASE.pushdownBar],
  },
  {
    name: 'Back',
    muscleGroups: ['back', 'shoulders', 'biceps'],
    exercises: [
      BASE.tBarRow,
      BASE.pulldown,
      BASE.cableRow,
      BASE.reversePecDeck,
      BASE.preacherCurl,
      BASE.hammerCurl,
    ],
  },
  {
    name: 'Quads & Calves',
    muscleGroups: ['quads', 'adductors', 'calves'],
    exercises: [BASE.hackSquat, BASE.quadLegPress, BASE.legExtension, BASE.adduction, BASE.calves],
  },
  {
    name: 'Shoulders & Arms',
    muscleGroups: ['shoulders', 'biceps', 'triceps'],
    exercises: [
      BASE.shoulderPress,
      BASE.lateralRaise,
      BASE.reversePecDeck,
      BASE.preacherCurl,
      BASE.hammerCurl,
      BASE.pushdownBar,
      BASE.overheadExtension,
    ],
  },
  {
    name: 'Glutes & Hamstrings',
    muscleGroups: ['glutes', 'hamstrings', 'abs'],
    exercises: [
      BASE.hipThrust,
      BASE.rdl,
      BASE.legCurl,
      BASE.hipAbduction,
      BASE.gluteLegPress,
      BASE.abCrunch,
    ],
  },
];

/** Chest, Back & Arms Priority: no exercise just for the glutes. */
const CHEST_BACK_ARMS_PRIORITY_DAYS: ProgramDay[] = [
  {
    name: 'Chest & Triceps',
    muscleGroups: ['chest', 'triceps'],
    exercises: [
      BASE.inclinePress,
      BASE.flatPress,
      BASE.pecDeckFlies,
      BASE.pushdownBar,
      BASE.overheadExtension,
    ],
  },
  {
    name: 'Back & Biceps',
    muscleGroups: ['back', 'biceps'],
    exercises: [BASE.tBarRow, BASE.pulldown, BASE.cableRow, BASE.preacherCurl, BASE.hammerCurl],
  },
  {
    name: 'Quads & Hamstrings',
    muscleGroups: ['quads', 'hamstrings', 'calves', 'abs'],
    exercises: [BASE.hackSquat, BASE.legExtension, BASE.legCurl, BASE.calves, BASE.abCrunch],
  },
  {
    name: 'Chest, Shoulders & Arms',
    muscleGroups: ['chest', 'shoulders', 'biceps', 'triceps'],
    exercises: [
      BASE.inclinePress,
      BASE.pecDeckTwo,
      BASE.shoulderPress,
      BASE.lateralRaise,
      BASE.preacherCurl,
      BASE.pushdownBar,
    ],
  },
  {
    name: 'Back & Arms',
    muscleGroups: ['back', 'shoulders', 'biceps', 'triceps'],
    exercises: [
      BASE.neutralPulldown,
      BASE.machineRow,
      BASE.cableRow,
      BASE.reversePecDeck,
      BASE.hammerCurl,
      BASE.overheadExtension,
    ],
  },
];

const LOWER_BODY_SPECIALIZATION_DAYS: ProgramDay[] = [
  {
    name: 'Glutes',
    muscleGroups: ['glutes', 'quads'],
    exercises: [BASE.hipThrust, BASE.hipAbduction, BASE.gluteLegPress, BASE.gluteKickback],
  },
  {
    name: 'Back & Shoulders',
    muscleGroups: ['back', 'shoulders'],
    exercises: [
      BASE.pulldown,
      BASE.tBarRow,
      BASE.cableRow,
      BASE.shoulderPress,
      BASE.lateralRaise,
      BASE.reversePecDeck,
    ],
  },
  {
    name: 'Quads',
    muscleGroups: ['quads', 'adductors', 'calves'],
    exercises: [BASE.hackSquat, BASE.quadLegPress, BASE.legExtension, BASE.adduction, BASE.calves],
  },
  {
    name: 'Upper Body & Arms',
    muscleGroups: ['chest', 'back', 'biceps', 'triceps'],
    exercises: [
      BASE.inclinePress,
      BASE.pulldown,
      BASE.pecDeckTwo,
      BASE.preacherCurl,
      BASE.hammerCurl,
      BASE.pushdown,
    ],
  },
  {
    name: 'Hamstrings & Glutes',
    muscleGroups: ['hamstrings', 'glutes', 'calves'],
    exercises: [BASE.rdl, BASE.legCurl, BASE.hipThrust, BASE.hipAbduction, BASE.calves],
  },
];

/** Push / Pull / Legs A / B: each day twice a week, the second time with another emphasis. */
const PUSH_PULL_LEGS_AB_DAYS: ProgramDay[] = [
  {
    name: 'Push A – Chest Emphasis',
    muscleGroups: ['chest', 'shoulders', 'triceps'],
    exercises: [
      BASE.inclinePress,
      BASE.pecDeckTwo,
      BASE.shoulderPress,
      BASE.lateralRaise,
      BASE.pushdownBar,
    ],
  },
  {
    name: 'Pull A – Back Thickness',
    muscleGroups: ['back', 'shoulders', 'biceps'],
    exercises: [
      BASE.tBarRow,
      BASE.cableRow,
      BASE.reversePecDeck,
      BASE.preacherCurl,
      BASE.hammerCurl,
    ],
  },
  {
    name: 'Legs A – Quad Emphasis',
    muscleGroups: ['quads', 'hamstrings', 'calves'],
    exercises: [BASE.hackSquat, BASE.legExtension, BASE.legCurl, BASE.calves],
  },
  {
    name: 'Push B – Shoulder Emphasis',
    muscleGroups: ['shoulders', 'chest', 'triceps'],
    exercises: [
      BASE.shoulderPress,
      BASE.lateralRaise,
      BASE.reversePecDeck,
      BASE.inclinePress,
      BASE.overheadExtension,
    ],
  },
  {
    name: 'Pull B – Back Width & Arms',
    muscleGroups: ['back', 'biceps', 'triceps'],
    exercises: [
      BASE.neutralPulldown,
      BASE.machineRow,
      BASE.preacherCurl,
      BASE.hammerCurl,
      BASE.pushdownBar,
    ],
  },
  {
    name: 'Legs B – Glute & Hamstring Emphasis',
    muscleGroups: ['hamstrings', 'glutes', 'quads', 'calves'],
    exercises: [
      BASE.rdl,
      BASE.hipThrust,
      BASE.legCurl,
      BASE.hipAbduction,
      BASE.gluteLegPress,
      BASE.calves,
    ],
  },
];

/** The Arnold Split A / B: its three days twice a week, the second round with other exercises. */
const ARNOLD_AB_DAYS: ProgramDay[] = [
  {
    name: 'Chest & Back A',
    muscleGroups: ['chest', 'back'],
    exercises: [BASE.inclinePress, BASE.pecDeckTwo, BASE.tBarRow, BASE.cableRow, BASE.pulldown],
  },
  {
    name: 'Shoulders & Arms A',
    muscleGroups: ['shoulders', 'biceps', 'triceps'],
    exercises: [
      BASE.shoulderPress,
      BASE.lateralRaise,
      BASE.preacherCurl,
      BASE.hammerCurl,
      BASE.pushdownBar,
      BASE.overheadExtension,
    ],
  },
  {
    name: 'Legs A – Quad Emphasis',
    muscleGroups: ['quads', 'hamstrings', 'calves'],
    exercises: [BASE.hackSquat, BASE.quadLegPress, BASE.legExtension, BASE.legCurl, BASE.calves],
  },
  {
    name: 'Chest & Back B',
    muscleGroups: ['chest', 'back', 'shoulders'],
    exercises: [
      BASE.inclineSmithPress,
      BASE.flatPress,
      BASE.neutralPulldown,
      BASE.machineRow,
      BASE.reversePecDeck,
    ],
  },
  {
    name: 'Shoulders & Arms B',
    muscleGroups: ['shoulders', 'biceps', 'triceps'],
    exercises: [
      BASE.lateralRaise,
      BASE.reversePecDeck,
      BASE.preacherCurl,
      BASE.hammerCurl,
      BASE.pushdownBar,
      BASE.overheadExtension,
    ],
  },
  {
    name: 'Legs B – Glute & Hamstring Emphasis',
    muscleGroups: ['hamstrings', 'glutes', 'quads', 'calves'],
    exercises: [
      BASE.rdl,
      BASE.hipThrust,
      BASE.legCurl,
      BASE.hipAbduction,
      BASE.legExtension,
      BASE.calves,
    ],
  },
];

// Body-Part Specialization (6-day): he named its exercises and asked for 2-3 alternatives each from
// the library -- his own for each exercise where he's given them, the nearest of the same movement
// for the three he never has (Cable Chest Fly, the Wide-Grip Machine Row and the Chest-Supported
// Row, made the machine row as elsewhere). Leg Extension, Hip Abduction and Hip Adduction keep one:
// the library has no more.
const BODY_PART_SPECIALIZATION_DAYS: ProgramDay[] = [
  {
    name: 'Chest',
    muscleGroups: ['chest', 'shoulders'],
    exercises: [
      BASE.inclinePress,
      BASE.flatPress,
      BASE.pecDeck,
      planned('cb-fly-mid', 'Mid chest', ['db-chest-fly', 'cb-fly-low-to-high']),
      BASE.shoulderPress,
    ],
  },
  {
    name: 'Back',
    muscleGroups: ['back', 'shoulders'],
    exercises: [
      BASE.tBarRow,
      BASE.neutralPulldown,
      BASE.cableRow,
      planned('mc-seated-row-wide', 'Upper back · elbows flared', [
        'cb-seated-row-wide-bar',
        'db-chest-supported-row',
      ]),
      BASE.reversePecDeck,
    ],
  },
  {
    name: 'Legs A – Quad Emphasis',
    muscleGroups: ['quads', 'hamstrings', 'calves'],
    exercises: [BASE.hackSquat, BASE.quadLegPress, BASE.legExtension, BASE.legCurl, BASE.calves],
  },
  {
    name: 'Shoulders & Arms',
    muscleGroups: ['shoulders', 'biceps', 'triceps'],
    exercises: [
      BASE.shoulderPress,
      BASE.lateralRaise,
      BASE.reversePecDeck,
      BASE.preacherCurl,
      BASE.hammerCurl,
      BASE.pushdown,
      BASE.overheadExtension,
    ],
  },
  {
    name: 'Legs B – Glute & Hamstring Emphasis',
    muscleGroups: ['hamstrings', 'glutes', 'adductors', 'calves'],
    exercises: [
      BASE.rdl,
      BASE.hipThrust,
      BASE.legCurl,
      BASE.hipAbduction,
      BASE.calves,
      BASE.adduction,
    ],
  },
  {
    name: 'Upper Body Accessories',
    muscleGroups: ['chest', 'back', 'shoulders', 'biceps', 'triceps', 'abs'],
    exercises: [
      BASE.inclinePress,
      BASE.machineRow,
      BASE.neutralPulldown,
      BASE.lateralRaise,
      BASE.preacherCurl,
      BASE.pushdown,
      planned('mc-ab-crunch', 'Abs', ['cb-crunch', 'db-weighted-crunch']),
    ],
  },
];

/** Where he left the rest days to the person. (Rest between sets is every split's page's own
 * line: whenever you feel ready -- `REST_BETWEEN_SETS`.) */
const ANY_REST_DAYS_NOTE = 'Rest days wherever they suit you.';
/** His week for a six-day split of six different days. */
const SIX_DAYS_NOTE = 'Six days on, then a rest day.';

/** His week for each: two days on, a rest day, two more, a rest day. */
const UL_REST_DAYS_NOTE =
  'Upper A, Lower A, a rest day, then Upper B, Lower B and another rest day.';

// What each split is, in a few lines (Harbir asked for them, 2026-12-04): what it focuses on, who
// it suits, and what it puts first or leaves out -- each said only from the programming above.
const MENS_PPL_DESCRIPTION =
  'Push, Pull and Legs in turn: chest, shoulders and triceps; back, rear delts and biceps; then legs. Built on machines and stable lifts that are easy to learn, it suits beginners and experienced lifters alike. Upper body comes first, with no exercise just for the glutes.';
const MENS_ARNOLD_DESCRIPTION =
  'Chest, back and abs together, then shoulders and arms, then legs, so your shoulders and arms get a workout of their own. Machine-based and stable, it suits lifters who want extra upper-body and arm work. Upper body comes first, with no exercise just for the glutes.';
const GLUTE_PRIORITY_DESCRIPTION =
  'Four days built around your glutes, back, shoulders and arms: one lower day leads with the glutes, the other with the quads, and the upper days train your back, shoulders, arms and abs. There’s no direct chest work, so it suits lifters who’d rather leave chest out and want their glutes to lead. Stable and machine-based throughout.';
const CHEST_ARMS_PRIORITY_DESCRIPTION =
  'Upper and lower days, each twice a week, built to bring up your chest and arms: chest on both upper days, triceps on Upper A and two biceps exercises on Upper B, with a quad-first and a hamstring-first lower day. Two sets of each exercise on stable machines, for lifters training 4 days a week who want their chest and arms to lead.';
const BACK_SHOULDER_PRIORITY_DESCRIPTION =
  'Upper and lower days, each twice a week, built for a wider back and bigger shoulders: lat width with your front and side delts on Upper A, back thickness, rear delts and arms on Upper B, and a quad-first and a hamstring-first lower day. Two sets of each exercise on stable machines, for lifters chasing a V-taper on 4 days a week.';
const CHEST_BACK_PRIORITY_DESCRIPTION =
  'Upper and lower days, each twice a week, for a bigger chest and a thicker back: two chest exercises on each upper day, back work on both and the most of it on Upper B, with a quad-first and a hamstring-first lower day. Two sets of each exercise on stable machines, for lifters training 4 days a week.';
const ARMS_SHOULDERS_PRIORITY_DESCRIPTION =
  'Upper and lower days, each twice a week, built around your arms and shoulders: every head of the delts with triceps on Upper A, a full arm day of biceps and triceps on Upper B, chest and back kept ticking over, and a quad-first and a hamstring-first lower day. Two sets of each exercise on stable machines, for lifters training 4 days a week.';
const BACK_BICEPS_PRIORITY_DESCRIPTION =
  'Upper and lower days, each twice a week, for a wider, thicker back and bigger biceps: back width and two curls on Upper A, back thickness, two more curls and rear delts on Upper B, and a quad-first and a hamstring-first lower day. Two sets of each exercise on stable machines, for lifters training 4 days a week.';
const BACK_GLUTE_PRIORITY_DESCRIPTION =
  'Upper and lower days, each twice a week, for a wider back and stronger glutes: back width with side and rear delts on Upper A, back thickness and arms on Upper B, a glute-and-hamstring lower day and a quad-and-glute one, with a hip thrust on both. No chest work. Two sets of each exercise on stable machines, for lifters training 4 days a week.';
const CHEST_PRIORITY_DESCRIPTION =
  'Upper and lower days, each twice a week, with your chest first: three chest exercises on Upper A and two more on Upper B, upper and mid chest both, with your back, shoulders and arms kept up and a quad-first and a hamstring-first lower day. Two sets of each exercise on stable machines, for lifters training 4 days a week.';
const CHEST_QUAD_PRIORITY_DESCRIPTION =
  'Upper and lower days, each twice a week, built to bring up your chest and quads: chest on both upper days and two quad exercises on every lower day. Hamstrings are trained too, but there’s no exercise just for the glutes. Stable and machine-based, for lifters who train 4 days a week.';
const UPPER_BODY_GLUTE_PRIORITY_DESCRIPTION =
  'Upper and lower days, each twice a week, with your glutes, shoulders and arms doing the most work: shoulders and arms on Upper A, back and shoulders on Upper B, and two short lower days led by the hip thrust, with only a little direct quad and hamstring work. No chest work. Two sets of each exercise, mostly on machines, for lifters training 4 days a week.';
const FULL_BODY_AB_DESCRIPTION =
  'Two full-body workouts that cover every major muscle group between them: Full Body A presses, rows, squats and curls; Full Body B flies, pulls down, thrusts and hinges, with calves and inner thighs. Three sets of each exercise, mostly on machines, for lifters training 2 days a week.';
const UPPER_LOWER_2_DAY_DESCRIPTION =
  'Your whole upper body on one day and your whole lower body on the other: chest, back, shoulders and arms, then quads, glutes, hamstrings, inner and outer thighs, calves and abs. Three sets of each exercise, mostly on machines, for lifters training 2 days a week.';
const STRENGTH_HYPERTROPHY_DESCRIPTION =
  'Two full-body days with two jobs: Full Body A is six compound lifts for 6–10 reps, to get stronger; Full Body B is mostly isolation work for 10–15 reps, to build muscle. Three sets of each exercise, mostly on machines, for lifters training 2 days a week.';
const PUSH_PULL_2_DAY_DESCRIPTION =
  'Chest, shoulders, triceps and quads on the push day; back, rear delts, biceps, hamstrings and calves on the pull day. Three sets of each exercise, mostly on machines, for lifters training 2 days a week.';
const FULL_BODY_ABC_DESCRIPTION =
  'Three full-body workouts, each with its own lead: chest and quads on A, back, hamstrings and glutes on B, and an even mix on C, so no two days are the same. Three sets of each exercise, mostly on machines, for lifters training 3 days a week.';
const PUSH_PULL_SWAP_3_DAY_DESCRIPTION =
  'Push / Pull / Legs with the arms swapped: chest, shoulders and biceps on one day, legs on the next, and back and triceps on the third. Three sets of each exercise, mostly on machines, for lifters training 3 days a week.';
const PUSH_PULL_SWAP_6_DAY_DESCRIPTION =
  'The swapped pairings twice a week, every workout different: chest, shoulders and biceps, a quad-first leg day and back and triceps, then each again with new exercises, the second leg day led by the glutes and hamstrings. Three sets of each exercise, mostly on machines, for lifters training 6 days a week.';
const GLUTE_PRIORITY_3_DAY_DESCRIPTION =
  'Two lower days and one upper, with glutes on both lower days: glutes and hamstrings on the first, glutes and quads on the third, and chest, back, shoulders and arms in between. Three sets of each exercise, mostly on machines, for lifters training 3 days a week who want their glutes to lead.';
const GLUTES_BACK_SHOULDERS_3_DAY_DESCRIPTION =
  'Glutes and hamstrings, then back and shoulders, then quads, glutes and arms: glutes on two days and a V-taper day in between. No chest work. Three sets of each exercise, mostly on machines, for lifters training 3 days a week.';
const GLUTES_BACK_SHOULDERS_5_DAY_DESCRIPTION =
  'Three lower days and two upper: glutes and hamstrings twice, quads and glutes once, a back-and-shoulders day and an arms-and-back day. No chest work. Three sets of each exercise, mostly on machines, for lifters training 5 days a week.';
const PUSH_PULL_LEGS_UPPER_LOWER_DESCRIPTION =
  'Push, Pull and Legs, then an Upper and a Lower day, so most muscle groups are trained twice a week, the second time with different exercises. Three sets of each exercise, mostly on machines, for lifters training 5 days a week.';
const BODYBUILDING_SPECIALIZATION_DESCRIPTION =
  'A day each for chest, back, quads and calves, shoulders and arms, then glutes and hamstrings, with your arms trained again on the chest and back days. Three sets of each exercise, mostly on machines, for lifters training 5 days a week.';
const CHEST_BACK_ARMS_PRIORITY_DESCRIPTION =
  'Chest, back and arms twice a week each, round one leg day: chest and triceps, back and biceps, quads and hamstrings, chest, shoulders and arms, then back and arms. No exercise just for the glutes. Three sets of each exercise, mostly on machines, for lifters training 5 days a week.';
const LOWER_BODY_SPECIALIZATION_DESCRIPTION =
  'Three lower days, one each for the glutes, the quads, and the hamstrings with the glutes, round a back-and-shoulders day and an upper-body-and-arms day. Three sets of each exercise, mostly on machines, for lifters training 5 days a week who want their legs to lead.';
const PUSH_PULL_LEGS_AB_DESCRIPTION =
  'Push, Pull and Legs twice a week, every workout different: chest, then shoulders first on the push days; back thickness, then width and arms on the pull days; quads, then glutes and hamstrings first on the leg days. Three sets of each exercise, mostly on machines, for lifters training 6 days a week.';
const ARNOLD_AB_DESCRIPTION =
  'Chest and back, shoulders and arms, then legs, twice a week with different exercises each time, the second leg day led by the glutes and hamstrings. Three sets of each exercise, mostly on machines, for lifters training 6 days a week.';
const BODY_PART_SPECIALIZATION_DESCRIPTION =
  'A day each for chest, back, and shoulders and arms, a quad-first and a glute-and-hamstring leg day, then an upper-body accessory day to finish the week. Three sets of each exercise, mostly on machines, for lifters training 6 days a week.';
const LOWER_UPPER_LOWER_DESCRIPTION =
  'Two lower days and one upper: Lower A leads with the quads, Lower B with the glutes and hamstrings, and the upper day covers chest, back, shoulders and arms in one go. Three sets of each exercise, mostly on machines, for lifters training 3 days a week who want their legs to lead.';

// And a line each to see yourself in (Harbir's ask, 2026-12-04: short, catchy, a little funny,
// gym-culture -- every one different, never saying who a split is for).
const TAGLINES = {
  ppl: 'The gym’s greatest hits, on repeat.',
  arnold: 'Old-school volume for golden-era pump chasers 🏆',
  chestQuad: 'A shelf of a chest, and quads that test your jeans’ seams 👖',
  glute: 'Peach first, everything else second 🍑',
  chestArms: 'Bigger pecs and sleeve-stretching arms. The mirror will notice 💪',
  backShoulder:
    'Built for the V-taper chasers: wider lats, bigger delts, a back that fills the shirt.',
  chestBack: 'A chest that pops and a back that fills the shirt. Both sides covered.',
  armsShoulders: 'Shoulders that fill the shirt, arms that refuse to fit the sleeves.',
  backBiceps: 'Wider lats, thicker back, and biceps that show up before you do.',
  chest: 'All chest, all week (well, mostly): upper, mid and plenty of pressing 🏋️',
  backGlute: 'Back days and booty days, handled: a V-taper up top and glutes that steal the show.',
  // His own lines for these (2026-12-04), word for word but the one saying who it's for.
  upperBodyGlute: 'Let the glutes, shoulders and arms do all the talking 🍑',
  fullBodyAB:
    'Two days, full-body coverage. No muscle group left behind, no complicated split required.',
  upperLower2Day:
    'One day for the upper body, one day for the lower. Simple, balanced, and straight to the point.',
  strengthHypertrophy:
    'One day to move some serious weight. One day to chase the pump. Build strength and muscle without living in the gym.',
  pushPull2Day:
    'Push everything on Day 1. Pull everything on Day 2. Legs still have a seat at the table.',
  fullBodyABC:
    'Three days. Full-body development. A little bit of everything, a whole lot of progress.',
  lowerUpperLower:
    'Lower-body development takes priority. Two dedicated leg days, one upper-body day, and plenty of room to build.',
  pushPullSwap3Day:
    'PPL with a twist. Chest, shoulders and biceps together; back and triceps get their own day. Switch things up without sacrificing balance.',
  pushPullSwap6Day:
    'PPL, but with the pairings switched up. Chest, shoulders and biceps on one day; back and triceps on another. Six focused sessions.',
  glutePriority3Day:
    'Two lower-body days, one upper-body day. Because glute day deserves a sequel. 🍑',
  glutesBackShoulders3Day:
    'Glutes downstairs, V-taper upstairs. A little extra attention where it counts.',
  glutesBackShoulders5Day:
    'For the glute and upper-body builders. Bigger glutes, defined shoulders and a back that brings the whole look together. 🍑',
  pushPullLegsUpperLower:
    'Five days of focused training. Build your upper body, develop your legs, and give every major muscle group room to grow.',
  bodybuildingSpecialization:
    'Dedicated days, dedicated focus. Build your upper body while giving quads and glutes their own spotlight.',
  chestBackArms:
    'Upper-body growth takes centre stage. Bigger chest, wider back and arms that make sleeves work overtime.',
  lowerBodySpecialization:
    'Every lower-body muscle gets its own spotlight. Three dedicated leg sessions, two upper-body sessions, and plenty of room to specialize.',
  pushPullLegsAB:
    'Six days. Two rounds. Every major muscle group gets trained twice weekly. The classic bodybuilding routine for serious consistency.',
  arnoldAB:
    'Old-school bodybuilding with a modern approach. Chest, back, shoulders, arms and legs all get their time to grow.',
  bodyPartSpecialization:
    'One muscle group gets the spotlight each day. More focus, less rushing, and plenty of room to bring up your weak points.',
} as const;

export const PROGRAM_CONTENT: Readonly<Record<string, ProgramContent>> = {
  'push-pull-legs': {
    variations: {
      // One rotation, Push → Pull → Legs, for both: once a week through, or twice.
      '3-day': { days: MENS_PPL_DAYS, description: MENS_PPL_DESCRIPTION, tagline: TAGLINES.ppl },
      '6-day': { days: MENS_PPL_DAYS, description: MENS_PPL_DESCRIPTION, tagline: TAGLINES.ppl },
      'ab-6-day': {
        days: PUSH_PULL_LEGS_AB_DAYS,
        description: PUSH_PULL_LEGS_AB_DESCRIPTION,
        tagline: TAGLINES.pushPullLegsAB,
        note: SIX_DAYS_NOTE,
      },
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
      'ab-6-day': {
        days: ARNOLD_AB_DAYS,
        description: ARNOLD_AB_DESCRIPTION,
        tagline: TAGLINES.arnoldAB,
        note: SIX_DAYS_NOTE,
      },
    },
  },
  'upper-lower': {
    variations: {
      '2-day': {
        days: UPPER_LOWER_2_DAY_DAYS,
        description: UPPER_LOWER_2_DAY_DESCRIPTION,
        tagline: TAGLINES.upperLower2Day,
        note: ANY_REST_DAYS_NOTE,
      },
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
        note: UL_REST_DAYS_NOTE,
      },
      'back-shoulder-priority': {
        days: BACK_SHOULDER_PRIORITY_DAYS,
        description: BACK_SHOULDER_PRIORITY_DESCRIPTION,
        tagline: TAGLINES.backShoulder,
        note: UL_REST_DAYS_NOTE,
      },
      'chest-back-priority': {
        days: CHEST_BACK_PRIORITY_DAYS,
        description: CHEST_BACK_PRIORITY_DESCRIPTION,
        tagline: TAGLINES.chestBack,
        note: UL_REST_DAYS_NOTE,
      },
      'arms-shoulders-priority': {
        days: ARMS_SHOULDERS_PRIORITY_DAYS,
        description: ARMS_SHOULDERS_PRIORITY_DESCRIPTION,
        tagline: TAGLINES.armsShoulders,
        note: UL_REST_DAYS_NOTE,
      },
      'back-biceps-priority': {
        days: BACK_BICEPS_PRIORITY_DAYS,
        description: BACK_BICEPS_PRIORITY_DESCRIPTION,
        tagline: TAGLINES.backBiceps,
        note: UL_REST_DAYS_NOTE,
      },
      'chest-priority': {
        days: CHEST_PRIORITY_DAYS,
        description: CHEST_PRIORITY_DESCRIPTION,
        tagline: TAGLINES.chest,
        note: UL_REST_DAYS_NOTE,
      },
      'back-glute-priority': {
        days: BACK_GLUTE_PRIORITY_DAYS,
        description: BACK_GLUTE_PRIORITY_DESCRIPTION,
        tagline: TAGLINES.backGlute,
        note: UL_REST_DAYS_NOTE,
      },
      'upper-body-glute-priority': {
        days: UPPER_BODY_GLUTE_PRIORITY_DAYS,
        description: UPPER_BODY_GLUTE_PRIORITY_DESCRIPTION,
        tagline: TAGLINES.upperBodyGlute,
        note: UL_REST_DAYS_NOTE,
      },
    },
  },
  'full-body': {
    variations: {
      'ab-2-day': {
        days: FULL_BODY_AB_DAYS,
        description: FULL_BODY_AB_DESCRIPTION,
        tagline: TAGLINES.fullBodyAB,
        note: ANY_REST_DAYS_NOTE,
      },
      'strength-hypertrophy-2-day': {
        days: STRENGTH_HYPERTROPHY_DAYS,
        description: STRENGTH_HYPERTROPHY_DESCRIPTION,
        tagline: TAGLINES.strengthHypertrophy,
      },
      'abc-3-day': {
        days: FULL_BODY_ABC_DAYS,
        description: FULL_BODY_ABC_DESCRIPTION,
        tagline: TAGLINES.fullBodyABC,
        note: ANY_REST_DAYS_NOTE,
      },
    },
  },
  'push-pull': {
    variations: {
      '2-day': {
        days: PUSH_PULL_2_DAY_DAYS,
        description: PUSH_PULL_2_DAY_DESCRIPTION,
        tagline: TAGLINES.pushPull2Day,
      },
    },
  },
  'lower-upper-lower': {
    variations: {
      '3-day': {
        days: LOWER_UPPER_LOWER_DAYS,
        description: LOWER_UPPER_LOWER_DESCRIPTION,
        tagline: TAGLINES.lowerUpperLower,
      },
    },
  },
  'push-pull-swap': {
    variations: {
      '3-day': {
        days: PUSH_PULL_SWAP_3_DAY_DAYS,
        description: PUSH_PULL_SWAP_3_DAY_DESCRIPTION,
        tagline: TAGLINES.pushPullSwap3Day,
      },
      '6-day': {
        days: PUSH_PULL_SWAP_6_DAY_DAYS,
        description: PUSH_PULL_SWAP_6_DAY_DESCRIPTION,
        tagline: TAGLINES.pushPullSwap6Day,
        note: SIX_DAYS_NOTE,
      },
    },
  },
  'push-pull-legs-upper-lower': {
    variations: {
      '5-day': {
        days: PUSH_PULL_LEGS_UPPER_LOWER_DAYS,
        description: PUSH_PULL_LEGS_UPPER_LOWER_DESCRIPTION,
        tagline: TAGLINES.pushPullLegsUpperLower,
        note: 'Rest days wherever they suit you, ideally one between Legs and Upper.',
      },
    },
  },
  'glute-priority': {
    variations: {
      '3-day': {
        days: GLUTE_PRIORITY_3_DAY_DAYS,
        description: GLUTE_PRIORITY_3_DAY_DESCRIPTION,
        tagline: TAGLINES.glutePriority3Day,
      },
    },
  },
  'glutes-back-shoulders': {
    variations: {
      '3-day': {
        days: GLUTES_BACK_SHOULDERS_3_DAY_DAYS,
        description: GLUTES_BACK_SHOULDERS_3_DAY_DESCRIPTION,
        tagline: TAGLINES.glutesBackShoulders3Day,
      },
      '5-day': {
        days: GLUTES_BACK_SHOULDERS_5_DAY_DAYS,
        description: GLUTES_BACK_SHOULDERS_5_DAY_DESCRIPTION,
        tagline: TAGLINES.glutesBackShoulders5Day,
      },
    },
  },
  'chest-back-arms-priority': {
    variations: {
      '5-day': {
        days: CHEST_BACK_ARMS_PRIORITY_DAYS,
        description: CHEST_BACK_ARMS_PRIORITY_DESCRIPTION,
        tagline: TAGLINES.chestBackArms,
      },
    },
  },
  'lower-body-specialization': {
    variations: {
      '5-day': {
        days: LOWER_BODY_SPECIALIZATION_DAYS,
        description: LOWER_BODY_SPECIALIZATION_DESCRIPTION,
        tagline: TAGLINES.lowerBodySpecialization,
      },
    },
  },
  'bodybuilding-specialization': {
    variations: {
      '5-day': {
        days: BODYBUILDING_SPECIALIZATION_DAYS,
        description: BODYBUILDING_SPECIALIZATION_DESCRIPTION,
        tagline: TAGLINES.bodybuildingSpecialization,
      },
    },
  },
  'body-part-specialization': {
    variations: {
      '6-day': {
        days: BODY_PART_SPECIALIZATION_DAYS,
        description: BODY_PART_SPECIALIZATION_DESCRIPTION,
        tagline: TAGLINES.bodyPartSpecialization,
      },
    },
  },
};
