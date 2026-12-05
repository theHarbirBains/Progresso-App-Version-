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
    },
  },
};
