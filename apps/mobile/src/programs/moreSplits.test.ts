import { WORKOUT_PROGRAMS } from './programCatalog';
import { programById, REST_BETWEEN_SETS, splitNameFor, variationById } from './programs';
import type { PriorityArea, ProgramVariation } from './programTypes';
import { NO_PREFERENCES, recommendPrograms, type ProgramPreferences } from './recommendations';
import { findSplits } from './splitFinder';

// Harbir's third batch of 2026-12-04, every one for anyone: Push / Pull Swap (3 and 6 days), Glute
// Priority (3), Glutes, Back & Shoulders (3 and 5), Push / Pull / Legs / Upper / Lower, Bodybuilding
// Specialization, Chest, Back & Arms Priority and Lower Body Specialization (5), Push / Pull / Legs
// A / B, the Arnold Split A / B and Body-Part Specialization (6). Four of the batch weren't added,
// being splits already here again (his rule): Quad & Glute Development (Lower / Upper / Lower),
// Body-Part Specialization's 5 days and Arms & Shoulders Specialization (Bodybuilding
// Specialization), and Quad & Glute Priority (Glutes, Back & Shoulders' 5 days).

const X = {
  incline: 'mc-incline-chest-press',
  inclineSmith: 'sm-incline-bench-press',
  flat: 'mc-chest-press',
  pecDeck: 'mc-pec-deck',
  cableFly: 'cb-fly-mid',
  tBar: 'pl-t-bar-row-upper',
  machineRow: 'mc-seated-row-wide',
  pulldown: 'cb-lat-pulldown-wide',
  neutralPulldown: 'cb-lat-pulldown-neutral',
  cableRow: 'cb-seated-row-v-handle',
  press: 'mc-shoulder-press',
  lateral: 'mc-lateral-raise',
  rearDelts: 'mc-reverse-pec-deck',
  preacher: 'mc-preacher-curl',
  rope: 'cb-curl-rope',
  cableCurl: 'cb-curl-straight-bar',
  pushdown: 'cb-pushdown-straight-bar',
  overhead: 'cb-overhead-extension-rope',
  hack: 'pl-hack-squat',
  legPress: 'pl-leg-press',
  extension: 'mc-leg-extension',
  curl: 'mc-seated-leg-curl',
  rdl: 'bb-romanian-deadlift',
  thrust: 'mc-hip-thrust',
  abduction: 'mc-hip-abduction',
  adduction: 'mc-hip-adduction',
  kickback: 'cb-glute-kickback',
  calves: 'mc-standing-calf-raise',
  crunch: 'mc-ab-crunch',
} as const;

/** His alternatives for each exercise, in every form he gave them this batch. */
const HIS_ALTERNATIVES: Record<string, string[][]> = {
  [X.incline]: [['sm-incline-bench-press', 'db-incline-bench-press']],
  [X.inclineSmith]: [['mc-incline-chest-press', 'db-incline-bench-press']],
  [X.flat]: [['db-bench-press', 'bb-bench-press']],
  [X.pecDeck]: [
    ['cb-fly-mid', 'mc-chest-press', 'db-bench-press'],
    ['cb-fly-mid', 'mc-chest-press'],
    // Cable Chest Fly and Incline Cable Fly -- the Low-to-High Cable Fly standing in for it.
    ['cb-fly-mid', 'cb-fly-low-to-high'],
  ],
  [X.tBar]: [['mc-seated-row-wide', 'cb-seated-row-wide-bar']],
  [X.machineRow]: [['pl-t-bar-row-upper', 'cb-seated-row-wide-bar']],
  [X.pulldown]: [['cb-lat-pulldown-neutral', 'mc-assisted-pull-up']],
  [X.neutralPulldown]: [['cb-lat-pulldown-wide', 'mc-assisted-pull-up']],
  [X.cableRow]: [['mc-seated-row-neutral', 'cb-seated-row-single-arm']],
  [X.press]: [['sm-shoulder-press', 'db-seated-shoulder-press']],
  [X.lateral]: [['cb-lateral-raise', 'db-lateral-raise']],
  [X.rearDelts]: [['cb-rear-delt-fly', 'db-rear-delt-fly']],
  [X.preacher]: [['bb-preacher-curl', 'db-incline-curl']],
  [X.rope]: [['db-hammer-curl', 'db-cross-body-hammer-curl']],
  // His Straight-Bar Cable Curl is the cable curl itself.
  [X.cableCurl]: [['bb-ez-bar-curl']],
  [X.pushdown]: [
    ['mc-triceps-extension', 'cb-overhead-extension-rope'],
    // Where he named a Straight-Bar Pushdown: the pushdown itself.
    ['mc-triceps-extension'],
  ],
  [X.overhead]: [['db-overhead-triceps-extension', 'mc-triceps-extension']],
  [X.hack]: [['pl-leg-press', 'sm-squat']],
  // A leg press, or the glute-biased one (High-Foot Leg Press is it again).
  [X.legPress]: [['pl-hack-squat', 'sm-squat'], ['sm-squat']],
  // Cable Leg Extension and Weighted Decline Crunch aren't in the library.
  [X.extension]: [['mc-single-leg-extension']],
  [X.curl]: [['mc-lying-leg-curl', 'mc-standing-leg-curl']],
  [X.rdl]: [['sm-romanian-deadlift', 'db-romanian-deadlift']],
  [X.thrust]: [['sm-hip-thrust', 'bb-hip-thrust']],
  [X.abduction]: [['cb-hip-abduction']],
  [X.adduction]: [['cb-hip-adduction']],
  [X.kickback]: [['mc-glute-kickback', 'sm-reverse-lunge']],
  [X.calves]: [['pl-seated-calf-raise', 'pl-leg-press-calf-raise']],
  [X.crunch]: [['cb-crunch']],
};

const split = (programId: string, variationId: string) => {
  const program = programById(programId)!;
  return { program, variation: variationById(program, variationId) };
};

/** Its days as he wrote them -- names and exercises -- each 3 sets of 8–12 with his alternatives
 * (where he gave them). */
function expectAsHeWroteIt(
  variation: ProgramVariation,
  days: [string, string[]][],
  { hisAlternatives = true } = {},
) {
  expect(variation.days.map((day) => [day.name, day.exercises.map((e) => e.slug)])).toEqual(days);
  expect(variation.audience).toBeUndefined();
  for (const exercise of variation.days.flatMap((day) => day.exercises)) {
    expect(exercise.sets).toBe(3);
    expect(exercise.reps).toEqual({ min: 8, max: 12 });
    if (hisAlternatives) {
      expect(HIS_ALTERNATIVES[exercise.slug]).toContainEqual(exercise.alternatives);
    }
  }
}

const someone: ProgramPreferences = {
  ...NO_PREFERENCES,
  goals: ['build_muscle'],
  equipment: 'full_gym',
  sex: 'female',
};
const top = (prefs: ProgramPreferences) => {
  const first = findSplits(prefs)[0];
  return first?.kind === 'program'
    ? `${first.recommendation.program.id}/${first.recommendation.variation.id}`
    : null;
};

describe('the Push / Pull Swap', () => {
  it('on 3 days: chest, shoulders and biceps; legs; back and triceps', () => {
    const { program, variation } = split('push-pull-swap', '3-day');
    expectAsHeWroteIt(variation, [
      ['Chest, Shoulders & Biceps', [X.incline, X.pecDeck, X.press, X.lateral, X.preacher, X.rope]],
      ['Legs', [X.hack, X.rdl, X.curl, X.extension, X.thrust, X.adduction, X.calves, X.crunch]],
      ['Back & Triceps', [X.tBar, X.pulldown, X.cableRow, X.rearDelts, X.pushdown, X.overhead]],
    ]);
    expect(splitNameFor(program, variation)).toBe('Push / Pull Swap (3-Day)');
  });

  it('on 6 days: the same pairings twice, the second round different', () => {
    const { program, variation } = split('push-pull-swap', '6-day');
    expectAsHeWroteIt(variation, [
      [
        'Chest, Shoulders & Biceps A',
        [X.incline, X.pecDeck, X.press, X.lateral, X.preacher, X.rope],
      ],
      ['Legs A – Quad Emphasis', [X.hack, X.extension, X.curl, X.calves]],
      ['Back & Triceps A', [X.tBar, X.pulldown, X.cableRow, X.pushdown, X.overhead]],
      [
        'Chest, Shoulders & Biceps B',
        [X.flat, X.incline, X.lateral, X.rearDelts, X.preacher, X.cableCurl],
      ],
      [
        'Legs B – Glute & Hamstring Emphasis',
        [X.rdl, X.thrust, X.curl, X.abduction, X.legPress, X.calves],
      ],
      ['Back & Triceps B', [X.neutralPulldown, X.machineRow, X.rearDelts, X.pushdown, X.overhead]],
    ]);
    expect(variation.note).toBe('Six days on, then a rest day.');
    expect(splitNameFor(program, variation)).toBe('Push / Pull Swap (6-Day)');
  });
});

describe('the Glute Priority (3-day)', () => {
  it('has glutes on both lower days, round one upper day', () => {
    const { variation } = split('glute-priority', '3-day');
    expectAsHeWroteIt(variation, [
      ['Glutes & Hamstrings', [X.thrust, X.rdl, X.curl, X.abduction, X.calves]],
      [
        'Upper Body',
        [X.pulldown, X.tBar, X.incline, X.lateral, X.rearDelts, X.preacher, X.pushdown],
      ],
      ['Glutes & Quads', [X.hack, X.thrust, X.extension, X.abduction, X.curl, X.adduction]],
    ]);
    expect(variation.emphasis).toEqual(['glutes']);
    expect(top({ ...someone, daysPerWeek: 3, priorities: ['glutes'] })).toBe(
      'glute-priority/3-day',
    );
    expect(top({ ...someone, sex: 'male', daysPerWeek: 3, priorities: ['glutes'] })).toBe(
      'glute-priority/3-day',
    );
  });
});

describe('the Glutes, Back & Shoulders', () => {
  it('on 3 and 5 days, with no chest exercise', () => {
    const three = split('glutes-back-shoulders', '3-day').variation;
    expectAsHeWroteIt(three, [
      ['Glutes & Hamstrings', [X.thrust, X.rdl, X.curl, X.abduction]],
      ['Back & Shoulders', [X.pulldown, X.tBar, X.cableRow, X.press, X.lateral, X.rearDelts]],
      [
        'Quads, Glutes & Arms',
        [X.hack, X.extension, X.thrust, X.abduction, X.preacher, X.pushdown, X.calves],
      ],
    ]);
    const five = split('glutes-back-shoulders', '5-day').variation;
    expectAsHeWroteIt(five, [
      ['Glutes & Hamstrings', [X.thrust, X.rdl, X.curl, X.abduction]],
      ['Back & Shoulders', [X.pulldown, X.tBar, X.press, X.lateral, X.rearDelts]],
      ['Quads & Glutes', [X.hack, X.extension, X.thrust, X.abduction, X.calves]],
      ['Arms & Back', [X.cableRow, X.neutralPulldown, X.preacher, X.rope, X.pushdown, X.overhead]],
      ['Glutes & Hamstrings', [X.thrust, X.rdl, X.curl, X.abduction, X.legPress]],
    ]);
    for (const variation of [three, five]) {
      expect(variation.emphasis).toEqual(['glutes', 'back', 'shoulders']);
      expect(variation.excludes).toEqual(['chest']);
      for (const day of variation.days) expect(day.muscleGroups).not.toContain('chest');
    }
  });

  it('is suggested to anyone putting glutes, back and shoulders first, never chest', () => {
    const priorities: PriorityArea[] = ['glutes', 'back', 'shoulders'];
    for (const sex of ['female', 'male', null] as const) {
      expect(top({ ...someone, priorities, sex, daysPerWeek: 3 })).toBe(
        'glutes-back-shoulders/3-day',
      );
      expect(top({ ...someone, priorities, sex, daysPerWeek: 5 })).toBe(
        'glutes-back-shoulders/5-day',
      );
    }
    const offered = recommendPrograms(
      WORKOUT_PROGRAMS,
      { ...someone, daysPerWeek: 5, priorities: ['chest', 'glutes'] },
      50,
    ).map((r) => r.program.id);
    expect(offered).not.toContain('glutes-back-shoulders');
  });
});

describe('the 5-day splits', () => {
  it('Push / Pull / Legs / Upper / Lower: the second upper and lower days different', () => {
    const { program, variation } = split('push-pull-legs-upper-lower', '5-day');
    expectAsHeWroteIt(variation, [
      ['Push', [X.incline, X.pecDeck, X.press, X.lateral, X.pushdown, X.overhead]],
      ['Pull', [X.tBar, X.pulldown, X.cableRow, X.rearDelts, X.preacher, X.rope]],
      ['Legs', [X.hack, X.rdl, X.curl, X.extension, X.thrust, X.calves]],
      ['Upper', [X.incline, X.machineRow, X.neutralPulldown, X.lateral, X.preacher, X.pushdown]],
      [
        'Lower',
        [X.legPress, X.thrust, X.curl, X.extension, X.abduction, X.adduction, X.calves, X.crunch],
      ],
    ]);
    expect(variation.note).toBe(
      'Rest days wherever they suit you, ideally one between Legs and Upper.',
    );
    expect(splitNameFor(program, variation)).toBe('Push / Pull / Legs / Upper / Lower');
    expect(top({ ...someone, daysPerWeek: 5 })).toBe('push-pull-legs-upper-lower/5-day');
  });

  it('Bodybuilding Specialization: a day for each body part', () => {
    const { variation } = split('bodybuilding-specialization', '5-day');
    expectAsHeWroteIt(variation, [
      ['Chest', [X.incline, X.flat, X.pecDeck, X.pushdown]],
      ['Back', [X.tBar, X.pulldown, X.cableRow, X.rearDelts, X.preacher, X.rope]],
      ['Quads & Calves', [X.hack, X.legPress, X.extension, X.adduction, X.calves]],
      [
        'Shoulders & Arms',
        [X.press, X.lateral, X.rearDelts, X.preacher, X.rope, X.pushdown, X.overhead],
      ],
      ['Glutes & Hamstrings', [X.thrust, X.rdl, X.curl, X.abduction, X.legPress, X.crunch]],
    ]);
    // Its quad-biased leg press and its glute-biased one.
    expect(variation.days[2]!.exercises[1]!.tips).toEqual([
      'Feet low on the platform, on the hack squat or the leg press, to bias the quads.',
    ]);
    expect(variation.days[4]!.exercises[4]!.tips).toEqual([
      'Feet high on the platform, to bias the glutes.',
    ]);
  });

  it('Chest, Back & Arms Priority: no exercise just for the glutes', () => {
    const { variation } = split('chest-back-arms-priority', '5-day');
    expectAsHeWroteIt(variation, [
      ['Chest & Triceps', [X.incline, X.flat, X.pecDeck, X.pushdown, X.overhead]],
      ['Back & Biceps', [X.tBar, X.pulldown, X.cableRow, X.preacher, X.rope]],
      ['Quads & Hamstrings', [X.hack, X.extension, X.curl, X.calves, X.crunch]],
      [
        'Chest, Shoulders & Arms',
        [X.incline, X.pecDeck, X.press, X.lateral, X.preacher, X.pushdown],
      ],
      [
        'Back & Arms',
        [X.neutralPulldown, X.machineRow, X.cableRow, X.rearDelts, X.rope, X.overhead],
      ],
    ]);
    expect(variation.emphasis).toEqual(['chest', 'back', 'arms']);
    expect(variation.excludes).toEqual(['glutes']);
    const glutes = new Set<string>([X.thrust, X.abduction, X.kickback]);
    for (const day of variation.days) {
      for (const exercise of day.exercises) expect(glutes.has(exercise.slug)).toBe(false);
    }
    expect(top({ ...someone, daysPerWeek: 5, priorities: ['chest', 'back', 'arms'] })).toBe(
      'chest-back-arms-priority/5-day',
    );
  });

  it('Lower Body Specialization: three lower days, two upper', () => {
    const { program, variation } = split('lower-body-specialization', '5-day');
    expectAsHeWroteIt(variation, [
      ['Glutes', [X.thrust, X.abduction, X.legPress, X.kickback]],
      ['Back & Shoulders', [X.pulldown, X.tBar, X.cableRow, X.press, X.lateral, X.rearDelts]],
      ['Quads', [X.hack, X.legPress, X.extension, X.adduction, X.calves]],
      ['Upper Body & Arms', [X.incline, X.pulldown, X.pecDeck, X.preacher, X.rope, X.pushdown]],
      ['Hamstrings & Glutes', [X.rdl, X.curl, X.thrust, X.abduction, X.calves]],
    ]);
    expect(variation.emphasis).toEqual(['legs', 'glutes']);
    expect(splitNameFor(program, variation)).toBe('Lower Body Specialization');
    expect(top({ ...someone, daysPerWeek: 5, priorities: ['legs'] })).toBe(
      'lower-body-specialization/5-day',
    );
  });
});

describe('the 6-day splits', () => {
  it('Push / Pull / Legs A / B: each day twice, the second time another emphasis', () => {
    const { program, variation } = split('push-pull-legs', 'ab-6-day');
    expectAsHeWroteIt(variation, [
      ['Push A – Chest Emphasis', [X.incline, X.pecDeck, X.press, X.lateral, X.pushdown]],
      ['Pull A – Back Thickness', [X.tBar, X.cableRow, X.rearDelts, X.preacher, X.rope]],
      ['Legs A – Quad Emphasis', [X.hack, X.extension, X.curl, X.calves]],
      ['Push B – Shoulder Emphasis', [X.press, X.lateral, X.rearDelts, X.incline, X.overhead]],
      [
        'Pull B – Back Width & Arms',
        [X.neutralPulldown, X.machineRow, X.preacher, X.rope, X.pushdown],
      ],
      [
        'Legs B – Glute & Hamstring Emphasis',
        [X.rdl, X.thrust, X.curl, X.abduction, X.legPress, X.calves],
      ],
    ]);
    expect(splitNameFor(program, variation)).toBe('Push / Pull / Legs (A / B)');
  });

  it('the Arnold Split A / B: its three days twice, the second round different', () => {
    const { program, variation } = split('arnold-split', 'ab-6-day');
    expectAsHeWroteIt(variation, [
      ['Chest & Back A', [X.incline, X.pecDeck, X.tBar, X.cableRow, X.pulldown]],
      ['Shoulders & Arms A', [X.press, X.lateral, X.preacher, X.rope, X.pushdown, X.overhead]],
      ['Legs A – Quad Emphasis', [X.hack, X.legPress, X.extension, X.curl, X.calves]],
      ['Chest & Back B', [X.inclineSmith, X.flat, X.neutralPulldown, X.machineRow, X.rearDelts]],
      ['Shoulders & Arms B', [X.lateral, X.rearDelts, X.preacher, X.rope, X.pushdown, X.overhead]],
      [
        'Legs B – Glute & Hamstring Emphasis',
        [X.rdl, X.thrust, X.curl, X.abduction, X.extension, X.calves],
      ],
    ]);
    expect(splitNameFor(program, variation)).toBe('Arnold Split (A / B)');
  });

  it('Body-Part Specialization: a day each, with 2-3 alternatives each where the library has them', () => {
    const { variation } = split('body-part-specialization', '6-day');
    expectAsHeWroteIt(
      variation,
      [
        ['Chest', [X.incline, X.flat, X.pecDeck, X.cableFly, X.press]],
        ['Back', [X.tBar, X.neutralPulldown, X.cableRow, X.machineRow, X.rearDelts]],
        ['Legs A – Quad Emphasis', [X.hack, X.legPress, X.extension, X.curl, X.calves]],
        [
          'Shoulders & Arms',
          [X.press, X.lateral, X.rearDelts, X.preacher, X.rope, X.pushdown, X.overhead],
        ],
        [
          'Legs B – Glute & Hamstring Emphasis',
          [X.rdl, X.thrust, X.curl, X.abduction, X.calves, X.adduction],
        ],
        [
          'Upper Body Accessories',
          [X.incline, X.machineRow, X.neutralPulldown, X.lateral, X.preacher, X.pushdown, X.crunch],
        ],
      ],
      { hisAlternatives: false },
    );
    const onlyOne = new Set<string>([X.extension, X.abduction, X.adduction]);
    for (const exercise of variation.days.flatMap((day) => day.exercises)) {
      const count = exercise.alternatives?.length ?? 0;
      if (onlyOne.has(exercise.slug)) expect(count).toBe(1);
      else expect([2, 3]).toContain(count);
      expect(exercise.alternatives).not.toContain(exercise.slug);
    }
  });
});

describe('every split of the batch', () => {
  const all = [
    split('push-pull-swap', '3-day'),
    split('push-pull-swap', '6-day'),
    split('glute-priority', '3-day'),
    split('glutes-back-shoulders', '3-day'),
    split('glutes-back-shoulders', '5-day'),
    split('push-pull-legs-upper-lower', '5-day'),
    split('bodybuilding-specialization', '5-day'),
    split('chest-back-arms-priority', '5-day'),
    split('lower-body-specialization', '5-day'),
    split('push-pull-legs', 'ab-6-day'),
    split('arnold-split', 'ab-6-day'),
    split('body-part-specialization', '6-day'),
  ];

  it('has his one-liner, word for word, and a description, never saying who it is for', () => {
    for (const { variation } of all) {
      expect(variation.tagline).toBeTruthy();
      expect(variation.description).toBeTruthy();
      expect(`${variation.tagline} ${variation.description}`).not.toMatch(
        /\b(men|women|guys|girls|girlies)\b/i,
      );
    }
    expect(split('glute-priority', '3-day').variation.tagline).toBe(
      'Two lower-body days, one upper-body day. Because glute day deserves a sequel. 🍑',
    );
    expect(new Set(all.map(({ variation }) => variation.tagline)).size).toBe(all.length);
  });

  it('never names a rest time: every split says to go again whenever you feel ready', () => {
    expect(REST_BETWEEN_SETS).toBe(
      'Do your next set whenever you feel ready, not after a set time.',
    );
    for (const program of WORKOUT_PROGRAMS) {
      for (const variation of program.variations) {
        expect(variation.note ?? '').not.toMatch(/minutes|seconds/);
        for (const exercise of variation.days.flatMap((day) => day.exercises)) {
          expect(exercise.restSeconds).toBeUndefined();
        }
      }
    }
  });
});
