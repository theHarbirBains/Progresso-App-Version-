import type { WorkoutExerciseWithSets } from './workoutQueries';
import { computeWorkoutTopSets, countCompletedExercises } from './recentWorkoutTopSets';

function set(id: string, weightKg: number | null, reps: number | null, completed = true) {
  return {
    id,
    setIndex: 1,
    side: null,
    weightKg,
    reps,
    completedAt: completed ? '2026-01-01T12:00:00Z' : null,
  };
}

function exercise(
  id: string,
  exerciseName: string,
  sets: ReturnType<typeof set>[],
): WorkoutExerciseWithSets {
  return {
    id: `we-${id}`,
    exerciseId: id,
    exerciseName,
    photoUrl: null,
    muscleGroup: 'chest',
    movementType: 'bilateral',
    loggingStyle: null,
    orderIndex: 1,
    sets,
  } as WorkoutExerciseWithSets;
}

describe('computeWorkoutTopSets', () => {
  it("takes each exercise's heaviest completed set, in the workout's own order", () => {
    const topSets = computeWorkoutTopSets([
      {
        ...exercise('bench', 'Bench Press', [set('a', 200, 5), set('b', 225, 8), set('c', 215, 6)]),
        gym: 'Fit4Less Downtown',
        grip: null,
        attachment: 'Wide grip bar',
      },
      exercise('pulldown', 'Lat Pulldown', [set('d', 150, 10), set('e', 160, 10)]),
    ]);

    expect(topSets).toEqual([
      {
        exerciseId: 'bench',
        exerciseName: 'Bench Press',
        // Which machine it was, for the card to say.
        photoUrl: null,
        gym: 'Fit4Less Downtown',
        grip: null,
        attachment: 'Wide grip bar',
        measurementType: 'weight_reps',
        weightKg: 225,
        reps: 8,
        durationSeconds: null,
      },
      {
        exerciseId: 'pulldown',
        exerciseName: 'Lat Pulldown',
        photoUrl: null,
        gym: null,
        grip: null,
        attachment: null,
        measurementType: 'weight_reps',
        weightKg: 160,
        reps: 10,
        durationSeconds: null,
      },
    ]);
  });

  it('ignores incomplete sets when picking the top set', () => {
    const topSets = computeWorkoutTopSets([
      exercise('bench', 'Bench Press', [set('a', 100, 5), set('b', 300, 1, false)]),
    ]);

    expect(topSets).toEqual([
      {
        exerciseId: 'bench',
        exerciseName: 'Bench Press',
        photoUrl: null,
        gym: null,
        grip: null,
        attachment: null,
        measurementType: 'weight_reps',
        weightKg: 100,
        reps: 5,
        durationSeconds: null,
      },
    ]);
  });

  it('omits an exercise with no completed set entirely -- never a placeholder row', () => {
    const topSets = computeWorkoutTopSets([
      exercise('bench', 'Bench Press', [set('a', null, null, false)]),
      exercise('row', 'Barbell Row', [set('b', 135, 8)]),
    ]);

    expect(topSets.map((t) => t.exerciseName)).toEqual(['Barbell Row']);
  });

  it('returns nothing for a workout with no completed sets at all', () => {
    expect(computeWorkoutTopSets([exercise('bench', 'Bench Press', [])])).toEqual([]);
  });
});

describe('countCompletedExercises', () => {
  it('counts only exercises that have at least one completed set', () => {
    expect(
      countCompletedExercises([
        exercise('bench', 'Bench Press', [set('a', 200, 5)]),
        exercise('row', 'Barbell Row', [set('b', null, null, false)]),
        exercise('curl', 'Curl', [set('c', 30, 10), set('d', 32.5, 8)]),
      ]),
    ).toBe(2);
  });
});

describe("computeWorkoutTopSets in the owner's rep range", () => {
  it('gives each exercise its heaviest set within the range, else its heaviest', () => {
    const [bench, squat] = computeWorkoutTopSets(
      [
        exercise('bench', 'Bench Press', [set('b1', 100, 10), set('b2', 130, 4)]),
        exercise('squat', 'Squat', [set('s1', 180, 3)]),
      ],
      () => ({ min: 8, max: 12 }),
    );
    expect(bench).toMatchObject({ weightKg: 100, reps: 10 });
    expect(squat).toMatchObject({ weightKg: 180, reps: 3 });
  });
});
