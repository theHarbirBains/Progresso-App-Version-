import type { HistoricalSet } from './exerciseHistoryQueries';
import { summarizeProgress, topSetProgressionDetailed } from './exerciseProgress';

function hs(
  weightKg: number,
  reps: number,
  performedAt: string,
  workoutExerciseId: string,
): HistoricalSet {
  return {
    setId: `${workoutExerciseId}-${weightKg}x${reps}`,
    weightKg,
    reps,
    performedAt,
    workoutExerciseId,
  };
}

describe('topSetProgressionDetailed', () => {
  it("takes each workout's heaviest set, chronologically, with its reps, workoutExerciseId and the set's own id", () => {
    const sets = [
      hs(100, 10, '2026-01-01T00:00:00Z', 'we1'),
      hs(110, 8, '2026-01-01T00:00:00Z', 'we1'),
      hs(120, 5, '2025-12-01T00:00:00Z', 'we0'),
    ];

    const result = topSetProgressionDetailed(sets);

    expect(result).toEqual([
      {
        performedAt: '2025-12-01T00:00:00Z',
        weightKg: 120,
        reps: 5,
        workoutExerciseId: 'we0',
        setId: 'we0-120x5',
      },
      // The heavier of we1's two sets -- the one an edit of that workout's top set changes.
      {
        performedAt: '2026-01-01T00:00:00Z',
        weightKg: 110,
        reps: 8,
        workoutExerciseId: 'we1',
        setId: 'we1-110x8',
      },
    ]);
  });

  it('returns an empty array for no sets', () => {
    expect(topSetProgressionDetailed([])).toEqual([]);
  });
});

describe('summarizeProgress', () => {
  it('computes start, current, delta, and percent change', () => {
    const result = summarizeProgress([{ weightKg: 100 }, { weightKg: 120 }, { weightKg: 140 }]);

    expect(result).toEqual({ startKg: 100, currentKg: 140, deltaKg: 40, percent: 40 });
  });

  it('returns null with fewer than 2 points', () => {
    expect(summarizeProgress([{ weightKg: 100 }])).toBeNull();
    expect(summarizeProgress([])).toBeNull();
  });

  it('handles a regression (negative delta) truthfully rather than hiding it', () => {
    const result = summarizeProgress([{ weightKg: 100 }, { weightKg: 90 }]);

    expect(result).toEqual({ startKg: 100, currentKg: 90, deltaKg: -10, percent: -10 });
  });
});
