import { WORKOUT_PROGRAMS } from './programCatalog';
import { focusSummary, programById, splitNameFor, variationById } from './programs';
import { slotOptions } from './programSwaps';
import { NO_PREFERENCES, recommendPrograms, type ProgramPreferences } from './recommendations';
import { findSplits } from './splitFinder';

// Harbir's Chest & Quad Priority (Upper / Lower) (2026-12-04): the Upper / Lower program's
// variation of that name, four days a week.

const upperLower = programById('upper-lower')!;
const split = variationById(upperLower, 'chest-quad-priority');
const day = (name: string) => split.days.find((d) => d.name === name)!;
const plan = (name: string) => day(name).exercises.map((e) => [e.slug, e.sets]);

describe('the Chest & Quad Priority (Upper / Lower)', () => {
  it('is written as the Upper / Lower, on 4 days a week, Upper A, Lower A, Upper B, Lower B', () => {
    expect(split.id).toBe('chest-quad-priority');
    expect(split.daysPerWeek).toBe(4);
    expect(split.focus).toBe('Chest & Quad Priority');
    expect(split.days.map((d) => d.name)).toEqual(['Upper A', 'Lower A', 'Upper B', 'Lower B']);
    expect(splitNameFor(upperLower, split)).toBe('Upper / Lower (Chest & Quad Priority)');
  });

  it('puts chest and legs first and leaves glutes out, saying so', () => {
    expect(split.emphasis).toEqual(['chest', 'legs']);
    expect(split.excludes).toEqual(['glutes']);
    expect(focusSummary(split)).toBe('Chest, Quads first · No Direct Glutes');
    for (const d of split.days) expect(d.muscleGroups).not.toContain('glutes');
    expect(split.description).toMatch(/chest and quads/);
    expect(split.description).toMatch(/no exercise just for the glutes/);
  });

  it("gives an upper day's only exercise for a muscle 3 sets, and every other 2", () => {
    expect(plan('Upper A')).toEqual([
      ['mc-chest-press', 3],
      ['pl-t-bar-row-upper', 2],
      ['cb-lat-pulldown-wide', 2],
      ['mc-shoulder-press', 2],
      ['mc-lateral-raise', 2],
      ['mc-preacher-curl', 2],
      ['cb-curl-rope', 2],
      ['cb-pushdown-straight-bar', 3],
    ]);
    expect(plan('Upper B')).toEqual([
      ['mc-incline-chest-press', 2],
      ['mc-pec-deck', 2],
      ['pl-t-bar-row-upper', 2],
      ['cb-lat-pulldown-wide', 2],
      ['mc-lateral-raise', 3],
      ['mc-preacher-curl', 2],
      ['cb-curl-rope', 2],
      ['cb-pushdown-straight-bar', 3],
    ]);
    expect(plan('Lower A')).toEqual([
      ['pl-hack-squat', 2],
      ['mc-leg-extension', 2],
      ['bb-romanian-deadlift', 2],
      ['mc-seated-leg-curl', 2],
      ['mc-hip-adduction', 2],
      ['mc-standing-calf-raise', 2],
    ]);
  });

  it('is Lower A with the hamstrings first on Lower B', () => {
    expect(plan('Lower B')).toEqual([
      ['bb-romanian-deadlift', 2],
      ['mc-seated-leg-curl', 2],
      ['pl-hack-squat', 2],
      ['mc-leg-extension', 2],
      ['mc-hip-adduction', 2],
      ['mc-standing-calf-raise', 2],
    ]);
    expect([...day('Lower B').exercises].sort((a, b) => a.slug.localeCompare(b.slug))).toEqual(
      [...day('Lower A').exercises].sort((a, b) => a.slug.localeCompare(b.slug)),
    );
  });

  it('plans 8–12 reps for every exercise, each with its aim and its alternatives', () => {
    for (const exercise of split.days.flatMap((d) => d.exercises)) {
      expect(exercise.reps).toEqual({ min: 8, max: 12 });
      expect(exercise.note).toBeTruthy();
      expect(exercise.alternatives?.length ?? 0).toBeGreaterThan(0);
      expect(new Set(slotOptions(exercise)).size).toBe(slotOptions(exercise).length);
    }
    expect(day('Upper A').exercises[0]!.alternatives).toEqual([
      'mc-pec-deck',
      'db-bench-press',
      'bb-bench-press',
    ]);
    expect(day('Upper A').exercises[2]!.alternatives).toEqual([
      'cb-lat-pulldown-neutral',
      'mc-assisted-pull-up',
      'pl-lat-pulldown',
    ]);
    expect(day('Upper A').exercises[7]!.alternatives).toEqual([
      'mc-triceps-extension',
      'cb-overhead-extension-rope',
      'db-overhead-triceps-extension',
    ]);
  });

  it('gives every exercise 2-3 alternatives, but where the library has only one', () => {
    const onlyOne = ['mc-leg-extension', 'mc-hip-adduction'];
    for (const exercise of split.days.flatMap((d) => d.exercises)) {
      const count = exercise.alternatives?.length ?? 0;
      if (onlyOne.includes(exercise.slug)) expect(count).toBe(1);
      else expect([2, 3]).toContain(count);
    }
  });
});

describe('who it is suggested to', () => {
  const someone: ProgramPreferences = {
    ...NO_PREFERENCES,
    daysPerWeek: 4,
    goals: ['build_muscle'],
    equipment: 'full_gym',
    sex: 'female',
  };
  const names = (prefs: ProgramPreferences) =>
    findSplits(prefs).map((s) =>
      s.kind === 'program'
        ? `program:${s.recommendation.program.id}/${s.recommendation.variation.id}`
        : `preset:${s.preset.id}`,
    );

  it('anyone training 4 days who puts chest or legs first, whoever they are', () => {
    expect(names({ ...someone, priorities: ['chest'] })[0]).toBe(
      'program:upper-lower/chest-quad-priority',
    );
    expect(names({ ...someone, sex: 'male', priorities: ['legs'] })[0]).toBe(
      'program:upper-lower/chest-quad-priority',
    );
    // The plain ready-made Upper / Lower stays: this one is a focus of it, not the same split.
    expect(names({ ...someone, priorities: ['chest'] })).toContain('preset:upper-lower');
  });

  it('never as everyone’s 4-day split, nor to someone putting glutes first', () => {
    expect(names(someone)).toEqual(['preset:upper-lower', 'preset:full-body']);
    expect(names({ ...someone, priorities: ['glutes', 'chest'] })[0]).toBe('preset:upper-lower');
    const recommended = recommendPrograms(WORKOUT_PROGRAMS, {
      ...someone,
      priorities: ['glutes'],
    }).map((r) => r.variation.id);
    expect(recommended).not.toContain('chest-quad-priority');
  });
});
