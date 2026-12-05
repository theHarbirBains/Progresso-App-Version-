import type { HistoricalSetWithExercise } from '../workouts/exerciseHistoryGrouping';
import {
  mostTrainedSince,
  recentPRs,
  thisWeekAgainstLast,
  weeklyAverage,
  weeklyWorkouts,
} from './clientInsights';

// Thursday 3 December 2026; that week's Monday is 30 November.
const NOW = new Date(2026, 11, 3, 15, 0);
const at = (month: number, day: number) => new Date(2026, month, day, 9).toISOString();

function set(
  workout: string,
  performedAt: string,
  weightKg: number,
  reps: number,
  extra: Partial<HistoricalSetWithExercise> = {},
): HistoricalSetWithExercise {
  return {
    setId: `${workout}-${weightKg}-${reps}`,
    weightKg,
    reps,
    performedAt,
    workoutExerciseId: workout,
    exerciseId: 'squat',
    exerciseName: 'Squat',
    muscleGroup: 'quadriceps',
    movementType: 'bilateral',
    ...extra,
  } as HistoricalSetWithExercise;
}

describe('a client overview', () => {
  it('counts the last eight weeks and averages the full ones', () => {
    const weeks = weeklyWorkouts(
      [{ performedAt: at(11, 1) }, { performedAt: at(10, 24) }, { performedAt: at(10, 25) }],
      8,
      NOW,
    );
    expect(weeks.map((w) => w.value)).toEqual([0, 0, 0, 0, 0, 0, 2, 1]);
    // This week isn't over: the seven before it, 2 workouts in all.
    expect(weeklyAverage(weeks)).toBe(0.3);
  });

  it('puts this week beside last', () => {
    const { thisWeek, lastWeek } = thisWeekAgainstLast(
      [{ performedAt: at(11, 1) }, { performedAt: at(10, 24) }],
      [set('a', at(11, 1), 100, 5), set('b', at(10, 24), 90, 5), set('b', at(10, 24), 90, 5)],
      NOW,
    );
    expect(thisWeek).toEqual({ workouts: 1, sets: 1, volumeKg: 500 });
    expect(lastWeek).toEqual({ workouts: 1, sets: 2, volumeKg: 900 });
  });

  it('lists the PRs set in the window by the top-set rule -- never a first time', () => {
    const history = [
      set('w1', at(9, 1), 100, 5), // the first time: nothing to beat
      set('w2', at(10, 20), 105, 5), // a PR
      set('w3', at(10, 27), 100, 8), // lighter: not one
      set('w4', at(11, 2), 105, 6), // as heavy for more reps: a PR
    ];
    const prs = recentPRs(history, () => null, new Date(2026, 10, 1), 5);
    expect(prs.map((pr) => [pr.weightKg, pr.reps])).toEqual([
      [105, 6],
      [105, 5],
    ]);
    // Only the window asked for.
    expect(recentPRs(history, () => null, new Date(2026, 11, 1))).toHaveLength(1);
  });

  it('weighs a top set by their rep range: in range beats a heavier one out of it', () => {
    const range = { min: 8, max: 12 };
    const history = [
      set('w1', at(10, 1), 100, 8),
      set('w2', at(10, 20), 110, 3), // heavier, out of range: its top set is the heaviest, no PR
      set('w3', at(10, 27), 102.5, 8), // in range, heavier than the in-range best: a PR
    ];
    const prs = recentPRs(history, () => range, new Date(2026, 9, 1));
    expect(prs.map((pr) => pr.weightKg)).toEqual([102.5]);
  });

  it('ranks the muscles trained most in the window, by working sets', () => {
    const rows = mostTrainedSince(
      [
        set('a', at(11, 1), 100, 5),
        set('a', at(11, 1), 100, 5),
        set('b', at(11, 2), 40, 10, { muscleGroup: 'chest', exerciseId: 'bench' }),
        set('c', at(8, 1), 40, 10, { muscleGroup: 'back', exerciseId: 'row' }),
      ],
      new Date(2026, 10, 4),
    );
    expect(rows).toEqual([
      { group: 'quadriceps', sets: 2 },
      { group: 'chest', sets: 1 },
    ]);
  });
});
