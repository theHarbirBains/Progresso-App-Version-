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
