import { WORKOUT_PROGRAMS } from './programCatalog';
import { focusSummary, programById, splitNameFor, variationById } from './programs';
import { slotOptions } from './programSwaps';
import { NO_PREFERENCES, recommendPrograms, type ProgramPreferences } from './recommendations';
import { findSplits } from './splitFinder';

// Harbir's Back & Glute Priority (Upper / Lower) (2026-12-04): the Upper / Lower program's
// variation of that name, four days a week, written for women.

const upperLower = programById('upper-lower')!;
const split = variationById(upperLower, 'back-glute-priority');
const slugs = (day: number) => split.days[day]!.exercises.map((e) => e.slug);

describe('the Back & Glute Priority (Upper / Lower)', () => {
  it('runs four days with his rest days, back and glutes first, no chest', () => {
    expect(split.id).toBe('back-glute-priority');
    expect(split.daysPerWeek).toBe(4);
    expect(split.days.map((d) => d.name)).toEqual([
      'Upper A – Back Width & Shoulders',
      'Lower A – Glute & Hamstring Focus',
      'Upper B – Back Thickness & Arms',
      'Lower B – Quad & Glute Focus',
    ]);
    expect(split.note).toBe(
      'Upper A, Lower A, a rest day, then Upper B, Lower B and another rest day.',
    );
    expect(split.emphasis).toEqual(['back', 'glutes']);
    expect(split.excludes).toEqual(['chest']);
    expect(split.audience).toBe('women');
    expect(focusSummary(split)).toBe('Back, Glutes & Hamstrings first · No Direct Chest');
    expect(splitNameFor(upperLower, split)).toBe('Upper / Lower (Back & Glute Priority)');
    for (const day of split.days) expect(day.muscleGroups).not.toContain('chest');
  });

  it('runs each day as he wrote it', () => {
    expect(slugs(0)).toEqual([
      'cb-lat-pulldown-neutral',
      'pl-t-bar-row-upper',
      'cb-seated-row-v-handle',
      'mc-lateral-raise',
      'mc-reverse-pec-deck',
    ]);
    expect(slugs(1)).toEqual([
      'mc-hip-thrust',
      'bb-romanian-deadlift',
      'mc-seated-leg-curl',
      'mc-hip-abduction',
      'mc-leg-extension',
      'mc-standing-calf-raise',
    ]);
    expect(slugs(2)).toEqual([
      'pl-t-bar-row-upper',
      'cb-lat-pulldown-wide',
      'cb-seated-row-v-handle',
      'mc-preacher-curl',
      'cb-pushdown-straight-bar',
      'mc-lateral-raise',
    ]);
    expect(slugs(3)).toEqual([
      'pl-hack-squat',
      'mc-hip-thrust',
      'mc-leg-extension',
      'mc-seated-leg-curl',
      'mc-hip-abduction',
      'mc-hip-adduction',
      'mc-standing-calf-raise',
    ]);
  });

  it('plans 2 sets of 8–12, each with 2-3 alternatives where the library has them', () => {
    const onlyOne = ['mc-leg-extension', 'mc-hip-adduction', 'mc-hip-abduction'];
    for (const exercise of split.days.flatMap((d) => d.exercises)) {
      expect(exercise.sets).toBe(2);
      expect(exercise.reps).toEqual({ min: 8, max: 12 });
      const count = exercise.alternatives?.length ?? 0;
      if (onlyOne.includes(exercise.slug)) expect(count).toBe(1);
      else expect([2, 3]).toContain(count);
      expect(new Set(slotOptions(exercise)).size).toBe(slotOptions(exercise).length);
    }
  });

  it('has a one-liner and a description, never saying who it is for', () => {
    expect(split.tagline).toMatch(/Back days and booty days/);
    expect(split.description).toMatch(/wider back and stronger glutes/);
    expect(`${split.tagline} ${split.description}`).not.toMatch(
      /\b(men|women|guys|girls|girlies)\b/i,
    );
  });
});

describe('who it is suggested to', () => {
  const woman: ProgramPreferences = {
    ...NO_PREFERENCES,
    daysPerWeek: 4,
    goals: ['build_muscle'],
    equipment: 'full_gym',
    sex: 'female',
    priorities: ['back', 'glutes'],
  };
  const top = (prefs: ProgramPreferences) => {
    const first = findSplits(prefs)[0];
    return first?.kind === 'program' ? first.recommendation.variation.id : first?.preset.id;
  };

  it('a woman training 4 days who puts her back and glutes first', () => {
    expect(top(woman)).toBe('back-glute-priority');
    // Glutes alone: the Glute Priority leads.
    expect(top({ ...woman, priorities: ['glutes'] })).toBe('glute-priority');
  });

  it('never a man, someone who did not say, or someone putting chest first', () => {
    const offered = (prefs: ProgramPreferences) =>
      recommendPrograms(WORKOUT_PROGRAMS, prefs, 20).map((r) => r.variation.id);
    expect(offered({ ...woman, sex: 'male' })).not.toContain('back-glute-priority');
    expect(offered({ ...woman, sex: null })).not.toContain('back-glute-priority');
    expect(offered({ ...woman, priorities: ['chest', 'glutes'] })).not.toContain(
      'back-glute-priority',
    );
  });
});
