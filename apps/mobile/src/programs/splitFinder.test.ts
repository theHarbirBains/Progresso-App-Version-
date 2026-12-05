import { findSplits, readyMadeFor, type SplitSuggestion } from './splitFinder';
import { NO_PREFERENCES, type ProgramPreferences } from './recommendations';

// Find My Split's suggestions (Harbir's matches, 2026-12-04), against the programs written so far
// and the real ready-made splits.

const someone: ProgramPreferences = {
  ...NO_PREFERENCES,
  daysPerWeek: 3,
  level: 'intermediate',
  goals: ['build_muscle'],
  equipment: 'full_gym',
  sex: 'female',
};

/** Each suggestion as "program:<id>/<variation>" or "preset:<id>", best first. */
function names(suggestions: SplitSuggestion[]): string[] {
  return suggestions.map((s) =>
    s.kind === 'program'
      ? `program:${s.recommendation.program.id}/${s.recommendation.variation.id}`
      : `preset:${s.preset.id}`,
  );
}

describe("the ready-made split for each number of days (Harbir's matches)", () => {
  it.each([
    [1, false, 'full-body', 'upper-lower'],
    [2, false, 'full-body', 'upper-lower'],
    [3, false, 'ppl', 'full-body'],
    [3, true, 'full-body', 'ppl'],
    [4, false, 'upper-lower', 'full-body'],
    [5, false, 'ppl-upper-lower', 'bro-split'],
    [6, false, 'ppl', 'arnold'],
    [7, false, 'ppl', 'arnold'],
  ])('%i days (beginner: %s): %s, also %s', (days, beginner, top, also) => {
    expect(readyMadeFor(days, beginner)).toEqual({ top, also });
  });
});

describe('Find My Split', () => {
  it('suggests the ready-made splits for their days when no written program fits', () => {
    expect(names(findSplits({ ...someone, daysPerWeek: 4 }))).toEqual([
      'preset:upper-lower',
      'preset:full-body',
    ]);
  });

  it('on 5 days, his Push / Pull / Legs / Upper / Lower in place of the ready-made one', () => {
    expect(names(findSplits({ ...someone, daysPerWeek: 5 }))).toEqual([
      'program:push-pull-legs-upper-lower/5-day',
      'program:bodybuilding-specialization/5-day',
      'preset:bro-split',
    ]);
  });

  it('puts Full Body first for a beginner on 3 days', () => {
    expect(names(findSplits({ ...someone, level: 'beginner', sex: 'male' }))).toEqual([
      'program:full-body/abc-3-day',
      'program:push-pull-legs/3-day',
      'program:arnold-split/3-day',
      'program:push-pull-swap/3-day',
      'preset:full-body',
    ]);
  });

  it('follows his matches between written programs that fit as well: Full Body first on 1-2 days', () => {
    for (const daysPerWeek of [1, 2]) {
      expect(names(findSplits({ ...someone, daysPerWeek }))).toEqual([
        'program:full-body/ab-2-day',
        'program:upper-lower/2-day',
        'program:push-pull/2-day',
        'preset:full-body',
      ]);
    }
    // A woman on 3 days: the Full Body A / B / C (his Push / Pull / Legs is recommended to men).
    expect(names(findSplits(someone))[0]).toBe('program:full-body/abc-3-day');
  });

  it('says why: their days a week, 1-2 as asked', () => {
    const preset = findSplits({ ...someone, daysPerWeek: 1 }).find((s) => s.kind === 'preset');
    expect(preset).toMatchObject({ reason: 'Fits your 1-2 days a week' });
    expect(findSplits({ ...someone, daysPerWeek: 4 })[0]).toMatchObject({
      reason: 'Fits your 4 days a week',
    });
  });

  it("puts a written program first on exactly their days, leaving out the ready-made split it's the same as", () => {
    const man = { ...someone, sex: 'male' as const };
    // His match for 3 days: Push / Pull / Legs, then Full Body; the Arnold Split after them.
    expect(names(findSplits(man))).toEqual([
      'program:push-pull-legs/3-day',
      'program:full-body/abc-3-day',
      'program:arnold-split/3-day',
      'program:push-pull-swap/3-day',
      'preset:full-body',
    ]);
    // His Arnold Split written too: the ready-made one is left out.
    expect(names(findSplits({ ...man, daysPerWeek: 6 }))).toEqual([
      'program:push-pull-legs/6-day',
      'program:arnold-split/6-day',
      'program:push-pull-swap/6-day',
      'program:body-part-specialization/6-day',
    ]);
    // Anyone else on 6 days: his Push / Pull / Legs A / B.
    expect(names(findSplits({ ...someone, daysPerWeek: 6 }))[0]).toBe(
      'program:push-pull-legs/ab-6-day',
    );
    // 7 days a week has the 6-Day program, as the ready-made match runs 6-7 together.
    expect(names(findSplits({ ...man, daysPerWeek: 7 }))[0]).toBe('program:push-pull-legs/6-day');
  });

  it('never suggests a program on fewer days than they train (4 days is Upper / Lower)', () => {
    const man = { ...someone, sex: 'male' as const, daysPerWeek: 4 };
    expect(names(findSplits(man))).toEqual(['preset:upper-lower', 'preset:full-body']);
  });

  it('suggests nothing without their days a week', () => {
    expect(findSplits({ ...someone, daysPerWeek: null })).toEqual([]);
  });
});
