import { isTopSetPR, topSetPRFlags } from './topSetPRs';
import type { SetRecord } from './workoutQueries';

const set = (id: string, values: Partial<SetRecord>): SetRecord => ({
  id,
  setIndex: 1,
  weightKg: null,
  reps: null,
  completedAt: '2026-01-01T10:00:00Z',
  side: null,
  ...values,
});

describe('isTopSetPR', () => {
  const range = { min: 8, max: 12 };

  it('is heavier than the best earlier top set, or as heavy for more reps', () => {
    const earlier = [set('a', { weightKg: 100, reps: 8 }), set('b', { weightKg: 90, reps: 12 })];
    expect(isTopSetPR('weight_reps', set('t', { weightKg: 105, reps: 8 }), earlier, range)).toBe(
      true,
    );
    expect(isTopSetPR('weight_reps', set('t', { weightKg: 100, reps: 10 }), earlier, range)).toBe(
      true,
    );
    // A tie, or lighter.
    expect(isTopSetPR('weight_reps', set('t', { weightKg: 100, reps: 8 }), earlier, range)).toBe(
      false,
    );
    expect(isTopSetPR('weight_reps', set('t', { weightKg: 95, reps: 12 }), earlier, range)).toBe(
      false,
    );
  });

  it('is never a first time', () => {
    expect(isTopSetPR('weight_reps', set('t', { weightKg: 60, reps: 8 }), [], range)).toBe(false);
  });

  it('judges by the top-set rule: a heavier set out of the rep range never beats one in it', () => {
    const earlier = [set('a', { weightKg: 100, reps: 8 })];
    // 120 x 3 is out of 8-12: the best top set stays 100 x 8.
    expect(isTopSetPR('weight_reps', set('t', { weightKg: 120, reps: 3 }), earlier, range)).toBe(
      false,
    );
    // Without a range, the heaviest is the top set.
    expect(isTopSetPR('weight_reps', set('t', { weightKg: 120, reps: 3 }), earlier, null)).toBe(
      true,
    );
  });

  it('leaves out earlier warm-ups and drops', () => {
    const earlier = [
      set('a', { weightKg: 80, reps: 8 }),
      set('w', { weightKg: 140, reps: 8, isWarmup: true }),
      set('d', { weightKg: 140, reps: 8, isDrop: true }),
    ];
    expect(isTopSetPR('weight_reps', set('t', { weightKg: 90, reps: 8 }), earlier, range)).toBe(
      true,
    );
  });

  it('is more reps at bodyweight, and longer when timed', () => {
    expect(isTopSetPR('bodyweight', set('t', { reps: 16 }), [set('a', { reps: 15 })], null)).toBe(
      true,
    );
    expect(isTopSetPR('bodyweight', set('t', { reps: 15 }), [set('a', { reps: 15 })], null)).toBe(
      false,
    );
    expect(
      isTopSetPR(
        'timed',
        set('t', { durationSeconds: 95 }),
        [set('a', { durationSeconds: 90 })],
        null,
      ),
    ).toBe(true);
  });
});

describe('topSetPRFlags', () => {
  const range = { min: 8, max: 12 };
  const sets = (...values: [number, number][]) =>
    values.map(([weightKg, reps]) => ({ weightKg, reps }));

  it("marks each workout's top set that beat every one before it, as it was when set", () => {
    const history = [
      // The first time: nothing to beat.
      { topSet: { weightKg: 100, reps: 8 }, sets: sets([100, 8], [90, 10]) },
      // Heavier: a PR.
      { topSet: { weightKg: 105, reps: 8 }, sets: sets([105, 8]) },
      // A tie: not one.
      { topSet: { weightKg: 105, reps: 8 }, sets: sets([105, 8]) },
      // As heavy for more reps: a PR, and still one after the next beats it.
      { topSet: { weightKg: 105, reps: 10 }, sets: sets([105, 10]) },
      { topSet: { weightKg: 110, reps: 8 }, sets: sets([110, 8]) },
    ];
    expect(topSetPRFlags(history, 'weight_reps', range)).toEqual([false, true, false, true, true]);
  });

  it('counts every earlier working set, not only the top sets: a heavier set out of range never beats one in it', () => {
    const history = [
      { topSet: { weightKg: 100, reps: 8 }, sets: sets([100, 8], [130, 3]) },
      { topSet: { weightKg: 120, reps: 4 }, sets: sets([120, 4]) },
      { topSet: { weightKg: 102, reps: 8 }, sets: sets([102, 8]) },
    ];
    expect(topSetPRFlags(history, 'weight_reps', range)).toEqual([false, false, true]);
  });

  it('skips a workout with no top set', () => {
    const history = [
      { topSet: { weightKg: 60, reps: 8 }, sets: sets([60, 8]) },
      { topSet: null, sets: [] },
      { topSet: { weightKg: 65, reps: 8 }, sets: sets([65, 8]) },
    ];
    expect(topSetPRFlags(history, 'weight_reps', range)).toEqual([false, false, true]);
  });
});
