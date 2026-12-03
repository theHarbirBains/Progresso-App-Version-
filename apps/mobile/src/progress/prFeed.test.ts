import { mergeAndSortPRs, recordValueText } from './prFeed';
import type {
  ExerciseRecordWithExercise,
  OneRepMaxWithExercise,
} from '../workouts/prSummaryQueries';

function oneRepMax(overrides: Partial<OneRepMaxWithExercise> = {}): OneRepMaxWithExercise {
  return {
    exerciseId: 'ex-2',
    exerciseName: 'Squat',
    weightKg: 140,
    achievedAt: '2026-02-01T00:00:00Z',
    sourceSetId: 'set-2',
    ...overrides,
  };
}

describe('mergeAndSortPRs', () => {
  it('returns an empty list for no records', () => {
    expect(mergeAndSortPRs([], [])).toEqual([]);
  });

  it("lists each weighted exercise's PR as its true 1RM, with no rep count", () => {
    const rows = mergeAndSortPRs([oneRepMax()]);

    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ recordType: '1RM', reps: null, weightKg: 140 });
  });

  it('sorts most recent first', () => {
    const older = oneRepMax({ exerciseId: 'ex-old', achievedAt: '2026-01-01T00:00:00Z' });
    const newer = oneRepMax({ exerciseId: 'ex-new', achievedAt: '2026-03-01T00:00:00Z' });

    const rows = mergeAndSortPRs([older, newer]);

    expect(rows.map((r) => r.exerciseId)).toEqual(['ex-new', 'ex-old']);
  });
});

function exerciseRecord(
  overrides: Partial<ExerciseRecordWithExercise> = {},
): ExerciseRecordWithExercise {
  return {
    measurementType: 'bodyweight',
    value: 25,
    exerciseId: 'ex-pushup',
    exerciseName: 'Push-Up',
    achievedAt: '2026-03-01T00:00:00Z',
    sourceSetId: 'set-3',
    ...overrides,
  };
}

describe('mergeAndSortPRs with bodyweight and timed records', () => {
  it('adds most reps and longest time, in date order with the 1RMs', () => {
    const rows = mergeAndSortPRs(
      [oneRepMax({ achievedAt: '2026-01-01T00:00:00Z' })],
      [
        exerciseRecord({ achievedAt: '2026-03-01T00:00:00Z' }),
        exerciseRecord({
          measurementType: 'timed',
          value: 90,
          exerciseId: 'ex-plank',
          exerciseName: 'Plank',
          achievedAt: '2026-02-01T00:00:00Z',
        }),
      ],
    );

    expect(rows.map((r) => r.recordType)).toEqual(['Most Reps', 'Longest', '1RM']);
    expect(rows[0]).toMatchObject({ reps: 25, weightKg: null, durationSeconds: null });
    expect(rows[1]).toMatchObject({ reps: null, weightKg: null, durationSeconds: 90 });
  });

  it('shows a record by what it measures, and leaves a weight to PRRow', () => {
    const [bodyweight, timed, weighted] = mergeAndSortPRs(
      [oneRepMax({ achievedAt: '2026-01-01T00:00:00Z' })],
      [
        exerciseRecord({ achievedAt: '2026-03-01T00:00:00Z' }),
        exerciseRecord({
          measurementType: 'timed',
          value: 90,
          exerciseId: 'ex-plank',
          achievedAt: '2026-02-01T00:00:00Z',
        }),
      ],
    );

    expect(recordValueText(bodyweight, 'lb')).toBe('25 reps');
    expect(recordValueText(timed, 'lb')).toBe('1:30');
    expect(recordValueText(weighted, 'lb')).toBeUndefined();
  });
});
