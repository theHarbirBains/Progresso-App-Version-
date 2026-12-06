import { NO_RANGES, rangeForBook, topLoggedSet } from './topSetRule';
import type { SetRecord } from './workoutQueries';

function set(id: string, weightKg: number, reps: number): SetRecord {
  return {
    id,
    setIndex: 1,
    side: null,
    weightKg,
    reps,
    completedAt: '2026-01-01T12:00:00Z',
  } as SetRecord;
}

describe('topLoggedSet', () => {
  const sets = [set('a', 100, 10), set('b', 120, 8), set('c', 140, 3)];

  it('is the heaviest set with its reps in the range', () => {
    expect(topLoggedSet(sets, 'weight_reps', { min: 8, max: 12 })?.id).toBe('b');
  });

  it('counts a set past the top of the range -- more reps is never worse (Harbir, 2026-12-05)', () => {
    const range = { min: 8, max: 12 };
    // His friend's Seated Row: 200 x 13 before 200 x 10.
    expect(topLoggedSet([set('s2', 200, 13), set('s3', 200, 10)], 'weight_reps', range)?.id).toBe(
      's2',
    );
    // As heavy, more reps wins whichever came first.
    expect(topLoggedSet([set('s2', 180, 9), set('s3', 180, 13)], 'weight_reps', range)?.id).toBe(
      's3',
    );
    // Heavier past the top beats lighter inside it; short of the bottom still doesn't.
    expect(
      topLoggedSet(
        [set('in', 200, 10), set('past', 210, 14), set('short', 250, 3)],
        'weight_reps',
        range,
      )?.id,
    ).toBe('past');
  });

  it('falls back to the heaviest set when none is in the range', () => {
    expect(topLoggedSet(sets, 'weight_reps', { min: 15, max: 20 })?.id).toBe('c');
  });

  it('is the heaviest set where the range is unknown', () => {
    expect(topLoggedSet(sets, 'weight_reps', null)?.id).toBe('c');
  });

  it('counts a range of one number, its ends included', () => {
    expect(topLoggedSet(sets, 'weight_reps', { min: 10, max: 10 })?.id).toBe('a');
  });

  it("leaves a bodyweight exercise's top set the most reps, whatever the range", () => {
    const reps = [set('x', 0, 20), set('y', 0, 9)];
    expect(topLoggedSet(reps, 'bodyweight', { min: 8, max: 12 })?.id).toBe('x');
  });
});

describe('rangeForBook', () => {
  it("is an exercise's exception, else the person's own range", () => {
    const rangeFor = rangeForBook({
      personal: { min: 8, max: 12 },
      exceptions: new Map([['squat', { min: 3, max: 5 }]]),
    });
    expect(rangeFor('squat')).toEqual({ min: 3, max: 5 });
    expect(rangeFor('bench')).toEqual({ min: 8, max: 12 });
  });

  it('knows no range without a book', () => {
    expect(rangeForBook(null)('bench')).toBeNull();
    expect(NO_RANGES('bench')).toBeNull();
  });
});
