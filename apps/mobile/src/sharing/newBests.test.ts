import type { SetRecord } from '../workouts/workoutQueries';
import { isNewBest } from './newBests';

const set = (id: string, values: Partial<SetRecord>): SetRecord => ({
  id,
  setIndex: 1,
  weightKg: null,
  reps: null,
  completedAt: '2026-01-01T10:00:00Z',
  side: null,
  ...values,
});

describe('isNewBest', () => {
  const range = { min: 8, max: 12 };

  it('is heavier than the best earlier top set, or as heavy for more reps', () => {
    const earlier = [set('a', { weightKg: 100, reps: 8 }), set('b', { weightKg: 90, reps: 12 })];
    expect(isNewBest('weight_reps', set('t', { weightKg: 105, reps: 8 }), earlier, range)).toBe(
      true,
    );
    expect(isNewBest('weight_reps', set('t', { weightKg: 100, reps: 10 }), earlier, range)).toBe(
      true,
    );
    // A tie, or lighter.
    expect(isNewBest('weight_reps', set('t', { weightKg: 100, reps: 8 }), earlier, range)).toBe(
      false,
    );
    expect(isNewBest('weight_reps', set('t', { weightKg: 95, reps: 12 }), earlier, range)).toBe(
      false,
    );
  });

  it('is never a first time', () => {
    expect(isNewBest('weight_reps', set('t', { weightKg: 60, reps: 8 }), [], range)).toBe(false);
  });

  it('judges by the top-set rule: a heavier set out of the rep range never beats one in it', () => {
    const earlier = [set('a', { weightKg: 100, reps: 8 })];
    // 120 x 3 is out of 8-12: the best top set stays 100 x 8.
    expect(isNewBest('weight_reps', set('t', { weightKg: 120, reps: 3 }), earlier, range)).toBe(
      false,
    );
    // Without a range, the heaviest is the top set.
    expect(isNewBest('weight_reps', set('t', { weightKg: 120, reps: 3 }), earlier, null)).toBe(
      true,
    );
  });

  it('leaves out earlier warm-ups and drops', () => {
    const earlier = [
      set('a', { weightKg: 80, reps: 8 }),
      set('w', { weightKg: 140, reps: 8, isWarmup: true }),
      set('d', { weightKg: 140, reps: 8, isDrop: true }),
    ];
    expect(isNewBest('weight_reps', set('t', { weightKg: 90, reps: 8 }), earlier, range)).toBe(
      true,
    );
  });

  it('is more reps at bodyweight, and longer when timed', () => {
    expect(isNewBest('bodyweight', set('t', { reps: 16 }), [set('a', { reps: 15 })], null)).toBe(
      true,
    );
    expect(isNewBest('bodyweight', set('t', { reps: 15 }), [set('a', { reps: 15 })], null)).toBe(
      false,
    );
    expect(
      isNewBest(
        'timed',
        set('t', { durationSeconds: 95 }),
        [set('a', { durationSeconds: 90 })],
        null,
      ),
    ).toBe(true);
  });
});
