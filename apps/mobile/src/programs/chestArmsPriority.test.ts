import { WORKOUT_PROGRAMS } from './programCatalog';
import { focusSummary, programById, splitNameFor, variationById, weekText } from './programs';
import { slotOptions } from './programSwaps';
import { NO_PREFERENCES, recommendPrograms, type ProgramPreferences } from './recommendations';
import { findSplits } from './splitFinder';

// Harbir's Chest & Arms Priority (Upper / Lower) (2026-12-04): the Upper / Lower program's
// variation of that name, four days a week, written for men.

const upperLower = programById('upper-lower')!;
const split = variationById(upperLower, 'chest-arms-priority');
const plan = (index: number) =>
  split.days[index]!.exercises.map((e) => [e.slug, e.note, e.alternatives]);

describe('the Chest & Arms Priority (Upper / Lower)', () => {
  it('is written as the Upper / Lower, on 4 days a week, with his rest days said', () => {
    expect(split.daysPerWeek).toBe(4);
    expect(split.days.map((d) => d.name)).toEqual([
      'Upper A – Chest & Triceps',
      'Lower A – Quad Focus',
      'Upper B – Back & Biceps',
      'Lower B – Hamstring & Glute Focus',
    ]);
    expect(weekText(split)).toBeNull();
    expect(split.note).toBe(
      'Upper A, Lower A, a rest day, then Upper B, Lower B and another rest day.',
    );
    expect(splitNameFor(upperLower, split)).toBe('Upper / Lower (Chest & Arms Priority)');
  });

  it('puts chest and arms first, leaves nothing out, and is written for men', () => {
    expect(split.emphasis).toEqual(['chest', 'arms']);
    expect(split.excludes).toEqual([]);
    expect(split.audience).toBe('men');
    expect(focusSummary(split)).toBe('Chest, Arms first');
    expect(split.tagline).toBe('Because sleeve-stretching arms don’t build themselves 💪');
    expect(split.description).toMatch(/chest and arms/);
    // Never saying who it's for.
    expect(`${split.tagline} ${split.description}`).not.toMatch(/\b(men|women|guys|girls)\b/i);
  });

  it('runs each day as written: every exercise 2 sets of 8–12, with his alternatives', () => {
    for (const exercise of split.days.flatMap((d) => d.exercises)) {
      expect(exercise.sets).toBe(2);
      expect(exercise.reps).toEqual({ min: 8, max: 12 });
      expect(exercise.alternatives?.length ?? 0).toBeGreaterThan(0);
      expect(new Set(slotOptions(exercise)).size).toBe(slotOptions(exercise).length);
    }
    expect(plan(0)).toEqual([
      [
        'mc-incline-chest-press',
        'Upper chest',
        ['sm-incline-bench-press', 'db-incline-bench-press'],
      ],
      ['mc-pec-deck', 'Mid chest', ['cb-fly-mid', 'mc-chest-press', 'db-bench-press']],
      [
        'pl-t-bar-row-upper',
        'Upper back · elbows flared',
        ['mc-seated-row-wide', 'cb-seated-row-wide-bar'],
      ],
      ['cb-lat-pulldown-wide', 'Lats', ['cb-lat-pulldown-neutral', 'mc-assisted-pull-up']],
      ['mc-shoulder-press', 'Front delts', ['sm-shoulder-press', 'db-seated-shoulder-press']],
      ['mc-lateral-raise', 'Side delts', ['cb-lateral-raise', 'db-lateral-raise']],
      [
        'cb-pushdown-straight-bar',
        'Triceps',
        ['mc-triceps-extension', 'cb-overhead-extension-rope'],
      ],
    ]);
    expect(plan(1).map(([slug]) => slug)).toEqual([
      'pl-hack-squat',
      'mc-leg-extension',
      'mc-seated-leg-curl',
      'bb-romanian-deadlift',
      'mc-hip-adduction',
      'mc-standing-calf-raise',
    ]);
    expect(plan(2).map(([slug, note]) => [slug, note])).toEqual([
      ['mc-incline-chest-press', 'Upper chest'],
      ['pl-t-bar-row-upper', 'Upper back · elbows flared'],
      ['cb-lat-pulldown-wide', 'Lats'],
      ['cb-seated-row-v-handle', 'Mid back · elbows tucked'],
      ['mc-lateral-raise', 'Side delts'],
      ['mc-preacher-curl', 'Biceps · supinated'],
      ['cb-curl-rope', 'Biceps · hammer grip'],
    ]);
    expect(plan(3)).toEqual([
      ['mc-hip-thrust', 'Glutes', ['sm-hip-thrust', 'bb-hip-thrust']],
      [
        'bb-romanian-deadlift',
        'Hamstrings and glutes',
        ['sm-romanian-deadlift', 'db-romanian-deadlift'],
      ],
      ['mc-seated-leg-curl', 'Hamstrings', ['mc-lying-leg-curl', 'mc-standing-leg-curl']],
      ['pl-leg-press', 'Quads', ['pl-hack-squat', 'sm-squat']],
      ['mc-hip-abduction', 'Glutes', ['cb-hip-abduction']],
      ['mc-standing-calf-raise', 'Calves', ['sm-calf-raise']],
    ]);
  });
});

describe('who it is suggested to', () => {
  const man: ProgramPreferences = {
    ...NO_PREFERENCES,
    daysPerWeek: 4,
    goals: ['build_muscle'],
    equipment: 'full_gym',
    sex: 'male',
  };
  const top = (prefs: ProgramPreferences) => {
    const first = findSplits(prefs)[0];
    return first?.kind === 'program'
      ? `${first.recommendation.program.id}/${first.recommendation.variation.id}`
      : first?.preset.id;
  };

  it('a man training 4 days who puts his arms, or chest and arms, first', () => {
    expect(top({ ...man, priorities: ['arms'] })).toBe('upper-lower/chest-arms-priority');
    expect(top({ ...man, priorities: ['chest', 'arms'] })).toBe('upper-lower/chest-arms-priority');
  });

  it('never a woman, someone who did not say, or someone putting glutes first', () => {
    const offered = (prefs: ProgramPreferences) =>
      recommendPrograms(WORKOUT_PROGRAMS, prefs, 10).map((r) => r.variation.id);
    expect(offered({ ...man, priorities: ['arms'], sex: 'female' })).not.toContain(
      'chest-arms-priority',
    );
    expect(offered({ ...man, priorities: ['arms'], sex: null })).not.toContain(
      'chest-arms-priority',
    );
    expect(offered({ ...man, priorities: ['glutes', 'arms'] })).not.toContain(
      'chest-arms-priority',
    );
  });
});
