import { WORKOUT_PROGRAMS } from './programCatalog';
import { focusSummary, programById, splitNameFor, variationById } from './programs';
import { slotOptions } from './programSwaps';
import { NO_PREFERENCES, recommendPrograms, type ProgramPreferences } from './recommendations';
import { findSplits } from './splitFinder';

// Harbir's Glute Priority (Upper / Lower) (2026-12-04): the Upper / Lower program's variation of
// that name, four days a week, no direct chest.

const upperLower = programById('upper-lower')!;
const split = variationById(upperLower, 'glute-priority');
const plan = (index: number) => split.days[index]!.exercises.map((e) => [e.slug, e.note]);

describe('the Glute Priority (Upper / Lower)', () => {
  it('is written as the Upper / Lower, on 4 days a week, a glute day and a quad day', () => {
    expect(split.daysPerWeek).toBe(4);
    expect(split.days.map((d) => d.name)).toEqual([
      'Upper A',
      'Lower A – Glute Focus',
      'Upper B',
      'Lower B – Quad Focus',
    ]);
    expect(splitNameFor(upperLower, split)).toBe('Upper / Lower (Glute Priority)');
  });

  it('puts the glutes first and trains no chest, saying so', () => {
    expect(split.emphasis).toEqual(['glutes']);
    expect(split.excludes).toEqual(['chest']);
    expect(focusSummary(split)).toBe('Glutes & Hamstrings first · No Direct Chest');
    for (const day of split.days) expect(day.muscleGroups).not.toContain('chest');
    expect(split.description).toMatch(/no direct chest work/);
  });

  it('runs each day as written, every exercise 2 sets of 8–12 with alternatives', () => {
    expect(plan(0)).toEqual([
      ['pl-t-bar-row-upper', 'Upper back · elbows flared'],
      ['cb-lat-pulldown-wide', 'Lats'],
      ['cb-seated-row-v-handle', 'Mid back · elbows tucked'],
      ['mc-shoulder-press', 'Front delts'],
      ['mc-lateral-raise', 'Side delts'],
    ]);
    expect(plan(1)).toEqual([
      ['mc-hip-thrust', 'Glutes'],
      ['bb-romanian-deadlift', 'Hamstrings and glutes'],
      ['mc-seated-leg-curl', 'Hamstrings'],
      ['mc-hip-abduction', 'Glutes'],
      ['mc-leg-extension', 'Quads'],
      ['mc-standing-calf-raise', 'Calves'],
    ]);
    expect(plan(2)).toEqual([
      ['pl-t-bar-row-upper', 'Upper back · elbows flared'],
      ['cb-lat-pulldown-wide', 'Lats'],
      ['mc-preacher-curl', 'Biceps · supinated'],
      ['cb-curl-rope', 'Biceps · hammer grip'],
      ['cb-pushdown-straight-bar', 'Triceps'],
      ['mc-ab-crunch', 'Abs'],
    ]);
    expect(plan(3)).toEqual([
      ['pl-hack-squat', 'Quads'],
      ['mc-leg-extension', 'Quads'],
      ['bb-romanian-deadlift', 'Hamstrings and glutes'],
      ['mc-seated-leg-curl', 'Hamstrings'],
      ['mc-hip-adduction', 'Adductors'],
      ['mc-standing-calf-raise', 'Calves'],
    ]);
    for (const exercise of split.days.flatMap((d) => d.exercises)) {
      expect(exercise.sets).toBe(2);
      expect(exercise.reps).toEqual({ min: 8, max: 12 });
      expect(exercise.alternatives?.length ?? 0).toBeGreaterThan(0);
      expect(new Set(slotOptions(exercise)).size).toBe(slotOptions(exercise).length);
    }
    expect(split.days[1]!.exercises[0]!.alternatives).toEqual([
      'pl-glute-drive',
      'sm-hip-thrust',
      'bb-hip-thrust',
    ]);
    expect(split.days[1]!.exercises[3]!.alternatives).toEqual(['cb-hip-abduction']);
  });

  it('gives every exercise 2-3 alternatives, but where the library has only one', () => {
    const onlyOne = ['mc-leg-extension', 'mc-hip-adduction', 'mc-hip-abduction'];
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
  };
  const top = (prefs: ProgramPreferences) => {
    const first = findSplits(prefs)[0];
    return first?.kind === 'program'
      ? `${first.recommendation.program.id}/${first.recommendation.variation.id}`
      : first?.preset.id;
  };

  it('anyone training 4 days who puts the glutes first', () => {
    expect(top({ ...someone, priorities: ['glutes'] })).toBe('upper-lower/glute-priority');
    expect(top({ ...someone, sex: 'male', priorities: ['glutes', 'back'] })).toBe(
      'upper-lower/glute-priority',
    );
  });

  it('never as everyone’s 4-day split, nor to someone putting chest first', () => {
    expect(top(someone)).toBe('upper-lower');
    const recommended = recommendPrograms(WORKOUT_PROGRAMS, {
      ...someone,
      priorities: ['chest'],
    }).map((r) => r.variation.id);
    expect(recommended).not.toContain('glute-priority');
  });
});
