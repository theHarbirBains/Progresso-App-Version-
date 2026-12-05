import type { ExerciseLog, SetRecord } from '../../workouts/workoutQueries';
import { exerciseRecords, logEntries } from './exerciseLogs';

const RANGE = { min: 8, max: 12 };

let ids = 0;
function set(
  setIndex: number,
  weightKg: number | null,
  reps: number | null,
  extra: Partial<SetRecord> = {},
): SetRecord {
  ids += 1;
  return {
    id: `set-${ids}`,
    setIndex,
    side: null,
    weightKg,
    reps,
    durationSeconds: null,
    completedAt: '2026-11-01T10:00:00Z',
    ...extra,
  };
}

function log(
  n: number,
  performedAt: string,
  sets: SetRecord[],
  measurementType: ExerciseLog['measurementType'] = 'weight_reps',
): ExerciseLog {
  return { workoutId: `w${n}`, workoutExerciseId: `we${n}`, performedAt, measurementType, sets };
}

// The Exercise Guide's PRs and Logs: the app's own top-set and PR rules over every time it was done.
describe('the Exercise Guide logs', () => {
  const first = log(1, '2026-11-01T10:00:00Z', [
    set(0, 50, 10),
    set(1, 55, 8),
    // A drop belongs to the set before it: never a set of its own.
    set(2, 40, 6, { isDrop: true }),
  ]);
  const second = log(2, '2026-11-08T10:00:00Z', [
    // A warm-up counts toward nothing.
    set(0, 20, 10, { isWarmup: true }),
    set(1, 55, 10),
  ]);
  const third = log(3, '2026-11-15T10:00:00Z', [set(0, 50, 12)]);

  it('lists each time it was done, newest first, with its top set, its sets and its PRs', () => {
    const entries = logEntries([first, second, third], 'weight_reps', RANGE);
    expect(
      entries.map((entry) => [
        entry.workoutId,
        entry.sets,
        entry.topSet && [entry.topSet.weightKg, entry.topSet.reps],
        entry.pr,
      ]),
    ).toEqual([
      ['w3', 1, [50, 12], false],
      // As heavy as the best before it, for more reps: a PR.
      ['w2', 1, [55, 10], true],
      // A first time is never a PR.
      ['w1', 2, [55, 8], false],
    ]);
  });

  it("counts a unilateral set's two sides as one set", () => {
    const sides = log(4, '2026-11-20T10:00:00Z', [
      set(0, 12, 10, { side: 'left' }),
      set(0, 12, 10, { side: 'right' }),
    ]);
    expect(logEntries([sides], 'weight_reps', RANGE)[0]!.sets).toBe(1);
  });

  it('leaves out a time with nothing that counts', () => {
    const warmupOnly = log(5, '2026-11-21T10:00:00Z', [set(0, 20, 10, { isWarmup: true })]);
    expect(logEntries([warmupOnly], 'weight_reps', RANGE)).toEqual([]);
  });

  it('has its PR -- the best top set ever -- and a true 1 Rep Max, each with its day', () => {
    const single = log(6, '2026-11-22T10:00:00Z', [set(0, 80, 1)]);
    const records = exerciseRecords([first, second, third, single], 'weight_reps', RANGE);
    // In the rep range first: 55 x 10, not the heavier single.
    expect(records.pr?.set).toMatchObject({ weightKg: 55, reps: 10 });
    expect(records.pr?.performedAt).toBe('2026-11-08T10:00:00Z');
    expect(records.oneRepMax?.set.weightKg).toBe(80);
    expect(records.oneRepMax?.performedAt).toBe('2026-11-22T10:00:00Z');
  });

  it('never estimates a 1 Rep Max', () => {
    expect(exerciseRecords([first, second], 'weight_reps', RANGE).oneRepMax).toBeNull();
  });

  it('has the longest time for a timed exercise, and the most reps at bodyweight', () => {
    const rows = [
      log(7, '2026-11-01T10:00:00Z', [set(0, null, null, { durationSeconds: 600 })], 'timed'),
      log(8, '2026-11-05T10:00:00Z', [set(0, null, null, { durationSeconds: 900 })], 'timed'),
    ];
    expect(exerciseRecords(rows, 'timed', null).pr?.set.durationSeconds).toBe(900);
    expect(exerciseRecords(rows, 'timed', null).oneRepMax).toBeNull();
    expect(logEntries(rows, 'timed', null).map((entry) => entry.pr)).toEqual([true, false]);

    const reps = [
      log(9, '2026-11-01T10:00:00Z', [set(0, null, 12), set(1, null, 15)], 'bodyweight'),
    ];
    expect(exerciseRecords(reps, 'bodyweight', null).pr?.set.reps).toBe(15);
  });

  it('has nothing with nothing logged', () => {
    expect(exerciseRecords([], 'weight_reps', RANGE)).toEqual({ pr: null, oneRepMax: null });
    expect(logEntries([], 'weight_reps', RANGE)).toEqual([]);
  });
});
