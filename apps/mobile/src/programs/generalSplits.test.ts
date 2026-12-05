import { WORKOUT_PROGRAMS } from './programCatalog';
import { focusSummary, programById, splitNameFor, variationById } from './programs';
import type { ProgramDay } from './programTypes';
import { NO_PREFERENCES, recommendPrograms, type ProgramPreferences } from './recommendations';
import { findSplits } from './splitFinder';

// Harbir's splits of 2026-12-04's second batch: the Upper Body & Glute Priority (Upper / Lower),
// and his splits for everyone -- Balanced Full Body A / B, Upper / Lower on 2 days, Full Body
// Strength & Hypertrophy A / B, Push / Pull on 2 days, Balanced Full Body A / B / C and Lower /
// Upper / Lower. (His Push / Pull / Legs and Upper / Lower / Upper of the same batch weren't added:
// they're his Men's Push / Pull / Legs and Arnold Split again -- his call, "if I ever send a split
// that is pretty much the same as another we can remove it".)

const split = (programId: string, variationId: string) => {
  const program = programById(programId)!;
  return { program, variation: variationById(program, variationId) };
};
const slugs = (days: ProgramDay[]) => days.map((day) => day.exercises.map((e) => e.slug));

/** His alternatives, by exercise, as he gave them for this batch. */
const HIS_ALTERNATIVES: Record<string, string[]> = {
  'mc-incline-chest-press': ['sm-incline-bench-press', 'db-incline-bench-press'],
  'mc-pec-deck': ['cb-fly-mid', 'mc-chest-press', 'db-bench-press'],
  'mc-chest-press': ['db-bench-press', 'bb-bench-press'],
  'pl-t-bar-row-upper': ['mc-seated-row-wide', 'cb-seated-row-wide-bar'],
  'cb-lat-pulldown-wide': ['cb-lat-pulldown-neutral', 'mc-assisted-pull-up'],
  'cb-lat-pulldown-neutral': ['cb-lat-pulldown-wide', 'mc-assisted-pull-up'],
  'cb-seated-row-v-handle': ['mc-seated-row-neutral', 'cb-seated-row-single-arm'],
  'mc-shoulder-press': ['sm-shoulder-press', 'db-seated-shoulder-press'],
  'mc-lateral-raise': ['cb-lateral-raise', 'db-lateral-raise'],
  'mc-reverse-pec-deck': ['cb-rear-delt-fly', 'db-rear-delt-fly'],
  'mc-preacher-curl': ['bb-preacher-curl', 'db-incline-curl'],
  'cb-curl-rope': ['db-hammer-curl', 'db-cross-body-hammer-curl'],
  'cb-pushdown-straight-bar': ['mc-triceps-extension', 'cb-overhead-extension-rope'],
  'pl-hack-squat': ['pl-leg-press', 'sm-squat'],
  'pl-leg-press': ['pl-hack-squat', 'sm-squat'],
  // Cable Leg Extension and Weighted Decline Crunch aren't in the library.
  'mc-leg-extension': ['mc-single-leg-extension'],
  'mc-seated-leg-curl': ['mc-lying-leg-curl', 'mc-standing-leg-curl'],
  'bb-romanian-deadlift': ['sm-romanian-deadlift', 'db-romanian-deadlift'],
  'mc-hip-thrust': ['sm-hip-thrust', 'bb-hip-thrust'],
  'mc-hip-abduction': ['cb-hip-abduction'],
  'mc-hip-adduction': ['cb-hip-adduction'],
  'mc-standing-calf-raise': ['pl-seated-calf-raise', 'pl-leg-press-calf-raise'],
  'mc-ab-crunch': ['cb-crunch'],
};
/** Where he named only two alternatives for the pec deck. */
const PEC_DECK_TWO = ['cb-fly-mid', 'mc-chest-press'];

/** Every exercise with his sets, reps and alternatives (`exceptions` where a split differs). */
function expectAsHeWroteIt(
  days: ProgramDay[],
  sets: number,
  exceptions: Record<string, string[]> = {},
) {
  for (const exercise of days.flatMap((day) => day.exercises)) {
    expect(exercise.sets).toBe(sets);
    expect(exercise.alternatives).toEqual(
      exceptions[exercise.slug] ?? HIS_ALTERNATIVES[exercise.slug],
    );
  }
}
const eightToTwelve = (days: ProgramDay[]) =>
  days.flatMap((day) => day.exercises.map((e) => e.reps));

describe('the Upper Body & Glute Priority (Upper / Lower)', () => {
  const { program, variation } = split('upper-lower', 'upper-body-glute-priority');

  it('runs four days with his rest days: glutes, shoulders and arms first, no chest', () => {
    expect(variation.daysPerWeek).toBe(4);
    expect(variation.days.map((d) => d.name)).toEqual([
      'Upper A – Shoulders & Arms',
      'Lower A – Glute & Hamstring',
      'Upper B – Back & Shoulders',
      'Lower B – Glute Priority',
    ]);
    expect(variation.note).toBe(
      'Upper A, Lower A, a rest day, then Upper B, Lower B and another rest day.',
    );
    expect(variation.emphasis).toEqual(['glutes', 'shoulders', 'arms']);
    expect(variation.excludes).toEqual(['chest']);
    // For anyone (his ask): never gender-locked.
    expect(variation.audience).toBeUndefined();
    expect(focusSummary(variation)).toBe(
      'Glutes & Hamstrings, Shoulders, Arms first · No Direct Chest',
    );
    expect(splitNameFor(program, variation)).toBe('Upper / Lower (Upper Body & Glute Priority)');
    for (const day of variation.days) expect(day.muscleGroups).not.toContain('chest');
  });

  it('runs each day as he wrote it: 2 sets of 8–12 with his alternatives', () => {
    expect(slugs(variation.days)).toEqual([
      [
        'mc-shoulder-press',
        'mc-lateral-raise',
        'mc-reverse-pec-deck',
        'mc-preacher-curl',
        'cb-curl-rope',
        'cb-pushdown-straight-bar',
        'cb-lat-pulldown-wide',
      ],
      ['mc-hip-thrust', 'bb-romanian-deadlift', 'mc-hip-abduction', 'mc-seated-leg-curl'],
      [
        'pl-t-bar-row-upper',
        'cb-lat-pulldown-neutral',
        'cb-seated-row-v-handle',
        'mc-lateral-raise',
        'mc-preacher-curl',
        'cb-pushdown-straight-bar',
      ],
      ['mc-hip-thrust', 'mc-hip-abduction', 'bb-romanian-deadlift', 'mc-leg-extension'],
    ]);
    expectAsHeWroteIt(variation.days, 2);
    for (const reps of eightToTwelve(variation.days)) expect(reps).toEqual({ min: 8, max: 12 });
  });

  it('is suggested to anyone putting glutes, shoulders and arms first, never over chest', () => {
    const someone: ProgramPreferences = {
      ...NO_PREFERENCES,
      daysPerWeek: 4,
      goals: ['build_muscle'],
      equipment: 'full_gym',
      priorities: ['glutes', 'shoulders', 'arms'],
    };
    const top = (prefs: ProgramPreferences) => {
      const first = findSplits(prefs)[0];
      return first?.kind === 'program' ? first.recommendation.variation.id : null;
    };
    for (const sex of ['female', 'male', null] as const) {
      expect(top({ ...someone, sex })).toBe('upper-body-glute-priority');
    }
    // Glutes alone still has the Glute Priority first.
    expect(top({ ...someone, sex: 'female', priorities: ['glutes'] })).toBe('glute-priority');
    const offered = recommendPrograms(
      WORKOUT_PROGRAMS,
      { ...someone, priorities: ['chest', 'arms'] },
      20,
    ).map((r) => r.variation.id);
    expect(offered).not.toContain('upper-body-glute-priority');
  });
});

describe('the Balanced Full Body A / B', () => {
  const { program, variation } = split('full-body', 'ab-2-day');

  it('is two full-body days, 3 sets of 8–12 with his alternatives', () => {
    expect(variation.daysPerWeek).toBe(2);
    expect(variation.days.map((d) => d.name)).toEqual(['Full Body A', 'Full Body B']);
    expect(slugs(variation.days)).toEqual([
      [
        'mc-incline-chest-press',
        'pl-t-bar-row-upper',
        'pl-hack-squat',
        'mc-seated-leg-curl',
        'mc-lateral-raise',
        'mc-preacher-curl',
        'cb-pushdown-straight-bar',
        'mc-ab-crunch',
      ],
      [
        'mc-pec-deck',
        'cb-lat-pulldown-wide',
        'mc-hip-thrust',
        'bb-romanian-deadlift',
        'mc-shoulder-press',
        'mc-reverse-pec-deck',
        'mc-standing-calf-raise',
        'mc-hip-adduction',
      ],
    ]);
    expectAsHeWroteIt(variation.days, 3);
    for (const reps of eightToTwelve(variation.days)) expect(reps).toEqual({ min: 8, max: 12 });
    expect(variation.note).toBe('Rest days wherever they suit you.');
    expect(splitNameFor(program, variation)).toBe('Full Body (A / B)');
  });
});

describe('the Upper / Lower on 2 days', () => {
  const { program, variation } = split('upper-lower', '2-day');

  it('is an upper day and a lower day, 3 sets of 8–12 with his alternatives', () => {
    expect(variation.days.map((d) => d.name)).toEqual(['Upper Body', 'Lower Body']);
    expect(slugs(variation.days)).toEqual([
      [
        'mc-incline-chest-press',
        'mc-pec-deck',
        'pl-t-bar-row-upper',
        'cb-lat-pulldown-wide',
        'mc-shoulder-press',
        'mc-lateral-raise',
        'mc-preacher-curl',
        'cb-pushdown-straight-bar',
      ],
      [
        'pl-hack-squat',
        'mc-hip-thrust',
        'bb-romanian-deadlift',
        'mc-seated-leg-curl',
        'mc-leg-extension',
        'mc-hip-abduction',
        'mc-hip-adduction',
        'mc-standing-calf-raise',
        'mc-ab-crunch',
      ],
    ]);
    expectAsHeWroteIt(variation.days, 3);
    expect(variation.emphasis).toEqual([]);
    // Named for its schedule: the Upper / Lower has its 4-day splits too.
    expect(splitNameFor(program, variation)).toBe('Upper / Lower (2-Day)');
  });
});

describe('the Full Body Strength & Hypertrophy A / B', () => {
  const { program, variation } = split('full-body', 'strength-hypertrophy-2-day');

  it('is a strength day at 6–10 and a hypertrophy day at 10–15, 8–12 for its compound lift', () => {
    expect(variation.days.map((d) => d.name)).toEqual([
      'Full Body A – Strength Emphasis',
      'Full Body B – Hypertrophy Emphasis',
    ]);
    const [strength, hypertrophy] = variation.days;
    expect(strength!.exercises.map((e) => [e.slug, e.reps])).toEqual(
      [
        'pl-hack-squat',
        'mc-incline-chest-press',
        'pl-t-bar-row-upper',
        'bb-romanian-deadlift',
        'mc-shoulder-press',
        'cb-lat-pulldown-wide',
      ].map((slug) => [slug, { min: 6, max: 10 }]),
    );
    expect(hypertrophy!.exercises.map((e) => [e.slug, e.reps])).toEqual([
      ['mc-leg-extension', { min: 10, max: 15 }],
      ['mc-seated-leg-curl', { min: 10, max: 15 }],
      ['mc-pec-deck', { min: 10, max: 15 }],
      ['cb-seated-row-v-handle', { min: 8, max: 12 }],
      ['mc-lateral-raise', { min: 10, max: 15 }],
      ['mc-preacher-curl', { min: 10, max: 15 }],
      ['cb-pushdown-straight-bar', { min: 10, max: 15 }],
      ['mc-standing-calf-raise', { min: 10, max: 15 }],
      ['mc-ab-crunch', { min: 10, max: 15 }],
    ]);
    expectAsHeWroteIt(variation.days, 3, { 'mc-pec-deck': PEC_DECK_TWO });
    expect(variation.goals).toEqual(['get_stronger', 'build_muscle']);
    expect(splitNameFor(program, variation)).toBe('Full Body (Strength & Hypertrophy)');
  });
});

describe('the Push / Pull on 2 days', () => {
  const { program, variation } = split('push-pull', '2-day');

  it('is push with the quads and pull with the posterior chain, 3 sets of 8–12', () => {
    expect(variation.days.map((d) => d.name)).toEqual(['Push + Quads', 'Pull + Posterior Chain']);
    expect(slugs(variation.days)).toEqual([
      [
        'pl-hack-squat',
        'mc-incline-chest-press',
        'mc-pec-deck',
        'mc-shoulder-press',
        'mc-lateral-raise',
        'cb-pushdown-straight-bar',
        'mc-leg-extension',
      ],
      [
        'bb-romanian-deadlift',
        'mc-seated-leg-curl',
        'cb-lat-pulldown-wide',
        'pl-t-bar-row-upper',
        'cb-seated-row-v-handle',
        'mc-reverse-pec-deck',
        'mc-preacher-curl',
        'cb-curl-rope',
        'mc-standing-calf-raise',
      ],
    ]);
    expectAsHeWroteIt(variation.days, 3, { 'mc-pec-deck': PEC_DECK_TWO });
    expect(splitNameFor(program, variation)).toBe('Push / Pull');
  });
});

describe('the Balanced Full Body A / B / C', () => {
  const { program, variation } = split('full-body', 'abc-3-day');

  it('is three different full-body days, 3 sets of 8–12 with his alternatives', () => {
    expect(variation.days.map((d) => d.name)).toEqual([
      'Full Body A – Chest & Quad Emphasis',
      'Full Body B – Back & Posterior Chain Emphasis',
      'Full Body C – Balanced Development',
    ]);
    expect(slugs(variation.days)).toEqual([
      slugs(split('full-body', 'ab-2-day').variation.days)[0],
      [
        'cb-lat-pulldown-wide',
        'mc-pec-deck',
        'bb-romanian-deadlift',
        'mc-hip-thrust',
        'mc-shoulder-press',
        'mc-reverse-pec-deck',
        'cb-curl-rope',
        'mc-standing-calf-raise',
      ],
      [
        'mc-chest-press',
        'cb-seated-row-v-handle',
        'pl-leg-press',
        'mc-leg-extension',
        'mc-seated-leg-curl',
        'mc-lateral-raise',
        'cb-pushdown-straight-bar',
        'mc-preacher-curl',
        'mc-hip-abduction',
      ],
    ]);
    expectAsHeWroteIt(variation.days, 3);
    expect(splitNameFor(program, variation)).toBe('Full Body (A / B / C)');
  });
});

describe('the Lower / Upper / Lower', () => {
  const { program, variation } = split('lower-upper-lower', '3-day');

  it('is a quad day, an upper day and a glute-and-hamstring day, 3 sets of 8–12', () => {
    expect(variation.days.map((d) => d.name)).toEqual([
      'Lower A – Quad Emphasis',
      'Upper – Complete Upper Body',
      'Lower B – Glute & Hamstring Emphasis',
    ]);
    expect(slugs(variation.days)).toEqual([
      [
        'pl-hack-squat',
        'mc-leg-extension',
        'mc-hip-thrust',
        'mc-seated-leg-curl',
        'mc-hip-adduction',
        'mc-standing-calf-raise',
      ],
      [
        'mc-incline-chest-press',
        'mc-pec-deck',
        'pl-t-bar-row-upper',
        'cb-lat-pulldown-wide',
        'mc-shoulder-press',
        'mc-lateral-raise',
        'mc-preacher-curl',
        'cb-pushdown-straight-bar',
      ],
      [
        'bb-romanian-deadlift',
        'mc-hip-thrust',
        'mc-seated-leg-curl',
        'mc-hip-abduction',
        'pl-leg-press',
        'mc-standing-calf-raise',
        'mc-ab-crunch',
      ],
    ]);
    // The leg press on Lower B is his glute-biased one: High-Foot Leg Press is it again.
    expectAsHeWroteIt(variation.days, 3, {
      'mc-pec-deck': PEC_DECK_TWO,
      'pl-leg-press': ['sm-squat'],
    });
    const gluteLegPress = variation.days[2]!.exercises[4]!;
    expect(gluteLegPress.alternatives).toEqual(['sm-squat']);
    expect(gluteLegPress.tips).toEqual(['Feet high on the platform, to bias the glutes.']);
    expect(variation.emphasis).toEqual(['legs', 'glutes']);
    expect(splitNameFor(program, variation)).toBe('Lower / Upper / Lower');
  });

  it('is suggested on 3 days to someone putting quads or glutes first, never as everyone’s', () => {
    const someone: ProgramPreferences = {
      ...NO_PREFERENCES,
      daysPerWeek: 3,
      goals: ['build_muscle'],
      equipment: 'full_gym',
      sex: 'female',
    };
    const top = (prefs: ProgramPreferences) => {
      const first = findSplits(prefs)[0];
      return first?.kind === 'program' ? first.recommendation.program.id : null;
    };
    expect(top({ ...someone, priorities: ['legs'] })).toBe('lower-upper-lower');
    expect(top({ ...someone, priorities: ['legs', 'glutes'] })).toBe('lower-upper-lower');
    expect(top({ ...someone, sex: 'male', priorities: ['legs'] })).toBe('lower-upper-lower');
    // Glutes alone: his Glute Priority (3-day).
    expect(top({ ...someone, priorities: ['glutes'] })).toBe('glute-priority');
    expect(top(someone)).toBe('full-body');
    expect(top({ ...someone, priorities: ['chest'] })).toBe('full-body');
  });
});

describe('every split of the batch', () => {
  const all = [
    split('upper-lower', 'upper-body-glute-priority'),
    split('full-body', 'ab-2-day'),
    split('upper-lower', '2-day'),
    split('full-body', 'strength-hypertrophy-2-day'),
    split('push-pull', '2-day'),
    split('full-body', 'abc-3-day'),
    split('lower-upper-lower', '3-day'),
  ];

  it('has his one-liner and a description, never saying who it is for', () => {
    for (const { variation } of all) {
      expect(variation.tagline).toBeTruthy();
      expect(variation.description).toBeTruthy();
      expect(variation.audience).toBeUndefined();
      expect(`${variation.tagline} ${variation.description}`).not.toMatch(
        /\b(men|women|guys|girls|girlies)\b/i,
      );
    }
    expect(split('push-pull', '2-day').variation.tagline).toBe(
      'Push everything on Day 1. Pull everything on Day 2. Legs still have a seat at the table.',
    );
    expect(split('upper-lower', 'upper-body-glute-priority').variation.tagline).toBe(
      'Let the glutes, shoulders and arms do all the talking 🍑',
    );
  });
});
