import { WORKOUT_PROGRAMS } from './programCatalog';
import { programById, schedulesOf, variationById, weekText } from './programs';
import { programOptionsFor, slotOptions } from './programSwaps';
import { NO_PREFERENCES, recommendPrograms, type ProgramPreferences } from './recommendations';
import { findSplits } from './splitFinder';

// Harbir's Men's Arnold Split (2026-12-04): the catalogue's Arnold Split, 3-Day and 6-Day, written
// as one rotation -- Chest, Back & Abs, Shoulders & Arms, Legs.

const arnold = programById('arnold-split')!;
const threeDay = variationById(arnold, '3-day');
const sixDay = variationById(arnold, '6-day');
const ppl = variationById(programById('push-pull-legs')!, '3-day');

describe("the Men's Arnold Split", () => {
  it('is written, on 3 and 6 days a week', () => {
    expect(arnold).toBeTruthy();
    expect(schedulesOf(arnold).map((s) => [s.schedule, s.daysPerWeek])).toEqual([
      ['3-Day', 3],
      ['6-Day', 6],
    ]);
  });

  it('runs its three days in turn on both, twice through a week on 6 days', () => {
    for (const variation of [threeDay, sixDay]) {
      expect(variation.days.map((day) => day.name)).toEqual([
        'Chest, Back & Abs',
        'Shoulders & Arms',
        'Legs',
      ]);
    }
    expect(sixDay.days).toEqual(threeDay.days);
    expect(weekText(sixDay)).toBe('The 3 workouts, twice through each week, then a rest day.');
    expect(weekText(threeDay)).toBeNull();
  });

  it('plans every exercise at 3 sets of 8–12, with its aim and its alternatives', () => {
    const exercises = threeDay.days.flatMap((day) => day.exercises);
    expect(exercises).toHaveLength(18);
    for (const exercise of exercises) {
      expect(exercise.sets).toBe(3);
      expect(exercise.reps).toEqual({ min: 8, max: 12 });
      expect(exercise.note).toBeTruthy();
      expect(exercise.alternatives?.length ?? 0).toBeGreaterThan(0);
      expect(new Set(slotOptions(exercise)).size).toBe(slotOptions(exercise).length);
    }
    expect(threeDay.days[0]!.exercises.map((e) => [e.slug, e.note, e.alternatives])).toEqual([
      [
        'mc-incline-chest-press',
        'Upper chest',
        ['sm-incline-bench-press', 'db-incline-bench-press'],
      ],
      ['mc-pec-deck', 'Mid chest', ['cb-fly-mid', 'mc-chest-press', 'db-bench-press']],
      [
        'pl-t-bar-row-upper',
        'Upper and mid back · elbows flared',
        ['mc-seated-row-wide', 'cb-seated-row-wide-bar'],
      ],
      [
        'cb-lat-pulldown-wide',
        'Lats',
        ['cb-lat-pulldown-neutral', 'mc-assisted-pull-up', 'pl-lat-pulldown'],
      ],
      [
        'cb-seated-row-v-handle',
        'Lats · elbows tucked',
        ['mc-seated-row-neutral', 'cb-seated-row-single-arm'],
      ],
      // Weighted Decline Crunch isn't in the library: left out, never stood in for.
      ['mc-ab-crunch', 'Abs', ['cb-crunch']],
    ]);
    expect(threeDay.days[1]!.exercises.map((e) => [e.slug, e.note])).toEqual([
      ['mc-shoulder-press', 'Front delts'],
      ['mc-lateral-raise', 'Side delts'],
      ['mc-reverse-pec-deck', 'Rear delts'],
      ['mc-preacher-curl', 'Biceps · supinated'],
      ['cb-curl-rope', 'Biceps · hammer grip'],
      ['cb-pushdown-straight-bar', 'Triceps'],
    ]);
    // Its Legs day is the Push / Pull / Legs' own.
    expect(threeDay.days[2]).toEqual(ppl.days[2]);
  });

  it('trains what each day says, and is written for men', () => {
    expect(threeDay.days.map((day) => day.muscleGroups)).toEqual([
      ['chest', 'back', 'abs'],
      ['shoulders', 'biceps', 'triceps'],
      ['hamstrings', 'quads', 'adductors', 'calves'],
    ]);
    expect(threeDay.audience).toBe('men');
    expect(sixDay.audience).toBe('men');
  });

  it("keeps a swap's aim in a split: an exercise of its own offers its place's choices", () => {
    expect(programOptionsFor('cb-crunch')).toEqual({
      options: ['mc-ab-crunch', 'cb-crunch', 'db-weighted-crunch'],
      note: 'Abs',
    });
  });
});

describe('who it is recommended to', () => {
  const man: ProgramPreferences = {
    ...NO_PREFERENCES,
    daysPerWeek: 6,
    goals: ['build_muscle'],
    equipment: 'full_gym',
    sex: 'male',
  };
  const recommended = (prefs: ProgramPreferences) =>
    recommendPrograms(WORKOUT_PROGRAMS, prefs).find((r) => r.program.id === 'arnold-split');

  it('a man who trains 3 or 6 days, on the variation for his days', () => {
    expect(recommended(man)?.variation.id).toBe('6-day');
    expect(recommended({ ...man, daysPerWeek: 3 })?.variation.id).toBe('3-day');
  });

  it('never a woman or someone who did not say -- they get the Arnold Split A / B', () => {
    expect(recommended({ ...man, sex: 'female' })?.variation.id).toBe('ab-6-day');
    expect(recommended({ ...man, sex: null })?.variation.id).toBe('ab-6-day');
    expect(recommended({ ...man, sex: 'female', daysPerWeek: 3 })).toBeUndefined();
  });

  it('after the Push / Pull / Legs in Find My Split, as Harbir matched them', () => {
    const programs = (daysPerWeek: number) =>
      findSplits({ ...man, daysPerWeek }).flatMap((s) =>
        s.kind === 'program' ? [s.recommendation.program.id] : [],
      );
    expect(programs(6).slice(0, 2)).toEqual(['push-pull-legs', 'arnold-split']);
    // On 3 days his match is Push / Pull / Legs, then Full Body.
    expect(programs(3).slice(0, 3)).toEqual(['push-pull-legs', 'full-body', 'arnold-split']);
  });
});
