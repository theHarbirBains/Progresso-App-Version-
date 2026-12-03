import { supabase } from '../lib/supabase';
import {
  addExerciseToWorkout,
  cancelWorkout,
  completedSetsOnly,
  completeWorkout,
  createCompletedSets,
  createLoggedWorkout,
  createSet,
  createWorkout,
  deleteSet,
  fetchActiveWorkout,
  fetchPreviousPerformance,
  fetchWorkoutDetail,
  fetchWorkoutHistory,
  fetchWorkoutsForDateRange,
  fetchWorkoutsForMonth,
  removeExerciseFromWorkout,
  reorderExercises,
  type SetRecord,
  updateSet,
  updateWorkout,
} from './workoutQueries';

jest.mock('../lib/supabase', () => ({ supabase: { from: jest.fn() } }));

const mockFrom = supabase.from as jest.Mock;

interface Result {
  data: unknown;
  error: { message: string; code?: string } | null;
}

// Every chainable filter method returns the same builder (so any call
// order/length works), and the builder is itself thenable -- matching real
// supabase-js PostgrestFilterBuilder, which resolves whenever awaited,
// regardless of which method was called last. .single()/.maybeSingle() are
// explicit terminal methods, matching real usage.
function createQueryBuilder(result: Result) {
  const calls: Record<string, unknown[][]> = {};
  const methods = [
    'select',
    'eq',
    'is',
    'not',
    'neq',
    'in',
    'gte',
    'lt',
    'order',
    'range',
    'limit',
    'insert',
    'update',
    'upsert',
  ] as const;
  const builder: Record<string, unknown> = {};
  for (const m of methods) {
    calls[m] = [];
    builder[m] = jest.fn((...args: unknown[]) => {
      calls[m].push(args);
      return builder;
    });
  }
  builder.single = jest.fn().mockResolvedValue(result);
  builder.maybeSingle = jest.fn().mockResolvedValue(result);
  builder.then = (resolve: (v: Result) => unknown, reject: (e: unknown) => unknown) =>
    Promise.resolve(result).then(resolve, reject);
  return { builder, calls };
}

/** Configures supabase.from(table) to return a fresh builder per table name. */
function mockTables(byTable: Record<string, Result>) {
  const buildersByTable: Record<string, ReturnType<typeof createQueryBuilder>> = {};
  // A workout's cardio is read with it: none, unless a test says otherwise.
  for (const [table, result] of Object.entries({
    workout_cardio: { data: [], error: null },
    ...byTable,
  })) {
    buildersByTable[table] = createQueryBuilder(result);
  }
  mockFrom.mockImplementation((table: string) => buildersByTable[table]?.builder);
  return buildersByTable;
}

beforeEach(() => {
  mockFrom.mockReset();
});

describe('fetchActiveWorkout', () => {
  it('returns the active workout when one exists', async () => {
    mockTables({
      workouts: {
        data: {
          id: 'w1',
          name: 'Push Day',
          performed_at: '2026-01-01T00:00:00Z',
          completed_at: null,
        },
        error: null,
      },
    });

    const result = await fetchActiveWorkout('user-1');

    expect(result).toEqual({
      id: 'w1',
      name: 'Push Day',
      performedAt: '2026-01-01T00:00:00Z',
      completedAt: null,
    });
  });

  it('returns null when there is no active workout', async () => {
    mockTables({ workouts: { data: null, error: null } });

    await expect(fetchActiveWorkout('user-1')).resolves.toBeNull();
  });

  it('throws on a query error', async () => {
    mockTables({ workouts: { data: null, error: { message: 'boom' } } });

    await expect(fetchActiveWorkout('user-1')).rejects.toThrow('boom');
  });
});

describe('fetchWorkoutHistory', () => {
  it('maps rows and computes hasMore from a full page', async () => {
    const rows = Array.from({ length: 20 }, (_, i) => ({
      id: `w${i}`,
      name: `Workout ${i}`,
      performed_at: '2026-01-01T00:00:00Z',
      completed_at: '2026-01-01T01:00:00Z',
    }));
    const { workouts } = mockTables({ workouts: { data: rows, error: null } });

    const result = await fetchWorkoutHistory('user-1', 0, 20);

    expect(result.rows).toHaveLength(20);
    expect(result.hasMore).toBe(true);
    expect(workouts.calls.eq).toEqual([['user_id', 'user-1']]);
    expect(workouts.calls.range).toEqual([[0, 19]]);
  });

  it('keeps only the workouts with an exercise of the muscle group asked for', async () => {
    const { workouts } = mockTables({ workouts: { data: [], error: null } });

    await fetchWorkoutHistory('user-1', 0, 20, 'chest');

    expect(workouts.calls.eq).toEqual([
      ['user_id', 'user-1'],
      ['workout_exercises.exercises.muscle_group', 'chest'],
    ]);
    expect(workouts.calls.is).toContainEqual(['workout_exercises.deleted_at', null]);
    expect(String(workouts.calls.select[0]![0])).toContain('workout_exercises!inner');
  });

  it('reports hasMore=false for a partial page', async () => {
    mockTables({
      workouts: {
        data: [
          {
            id: 'w1',
            name: 'X',
            performed_at: '2026-01-01T00:00:00Z',
            completed_at: '2026-01-01T01:00:00Z',
          },
        ],
        error: null,
      },
    });

    const result = await fetchWorkoutHistory('user-1', 0, 20);

    expect(result.hasMore).toBe(false);
  });
});

describe('fetchWorkoutsForMonth', () => {
  it('maps rows and carries through the tagged split day id', async () => {
    const { workouts } = mockTables({
      workouts: {
        data: [
          {
            id: 'w1',
            name: 'Push Day',
            performed_at: '2026-09-05T00:00:00Z',
            completed_at: '2026-09-05T01:00:00Z',
            workout_split_day_id: 'day-push',
          },
        ],
        error: null,
      },
    });

    const result = await fetchWorkoutsForMonth('user-1', 2026, 9);

    expect(result).toEqual([
      {
        id: 'w1',
        name: 'Push Day',
        performedAt: '2026-09-05T00:00:00Z',
        completedAt: '2026-09-05T01:00:00Z',
        workoutSplitDayId: 'day-push',
      },
    ]);
    expect(workouts.calls.eq).toEqual([['user_id', 'user-1']]);
  });

  it('filters to only completed, non-deleted workouts within the given local month', async () => {
    const { workouts } = mockTables({ workouts: { data: [], error: null } });

    await fetchWorkoutsForMonth('user-1', 2026, 9);

    expect(workouts.calls.not).toEqual([['completed_at', 'is', null]]);
    expect(workouts.calls.is).toEqual([['deleted_at', null]]);
    expect(workouts.calls.gte[0][0]).toBe('performed_at');
    expect(workouts.calls.lt[0][0]).toBe('performed_at');
    // The upper bound is the first instant of the following month.
    expect(new Date(workouts.calls.gte[0][1] as string).getMonth()).toBe(8); // September, 0-indexed
    expect(new Date(workouts.calls.lt[0][1] as string).getMonth()).toBe(9); // October
  });

  it('returns an empty array for a month with no workouts', async () => {
    mockTables({ workouts: { data: [], error: null } });

    await expect(fetchWorkoutsForMonth('user-1', 2026, 9)).resolves.toEqual([]);
  });
});

describe('fetchWorkoutsForDateRange', () => {
  it('maps rows and filters to only completed, non-deleted workouts in range', async () => {
    const { workouts } = mockTables({
      workouts: {
        data: [
          {
            id: 'w1',
            name: 'Push Day',
            performed_at: '2026-09-08T00:00:00Z',
            completed_at: '2026-09-08T01:00:00Z',
            workout_split_day_id: 'day-push',
          },
        ],
        error: null,
      },
    });

    const start = new Date('2026-09-07T00:00:00Z');
    const end = new Date('2026-09-14T00:00:00Z');
    const result = await fetchWorkoutsForDateRange('user-1', start, end);

    expect(result).toEqual([
      {
        id: 'w1',
        name: 'Push Day',
        performedAt: '2026-09-08T00:00:00Z',
        completedAt: '2026-09-08T01:00:00Z',
        workoutSplitDayId: 'day-push',
      },
    ]);
    expect(workouts.calls.eq).toEqual([['user_id', 'user-1']]);
    expect(workouts.calls.not).toEqual([['completed_at', 'is', null]]);
    expect(workouts.calls.is).toEqual([['deleted_at', null]]);
    expect(workouts.calls.gte).toEqual([['performed_at', start.toISOString()]]);
    expect(workouts.calls.lt).toEqual([['performed_at', end.toISOString()]]);
  });

  it('returns an empty array for a range with no workouts', async () => {
    mockTables({ workouts: { data: [], error: null } });

    await expect(
      fetchWorkoutsForDateRange('user-1', new Date('2026-09-07'), new Date('2026-09-14')),
    ).resolves.toEqual([]);
  });
});

describe('fetchWorkoutDetail', () => {
  it('assembles workout + exercises + sets into one detail object', async () => {
    mockTables({
      workouts: {
        data: {
          id: 'w1',
          name: 'Push Day',
          performed_at: '2026-01-01T00:00:00Z',
          completed_at: null,
        },
        error: null,
      },
      workout_exercises: {
        data: [
          {
            id: 'we1',
            exercise_id: 'ex1',
            order_index: 1,
            exercises: {
              name: 'Bench Press',
              muscle_group: 'chest',
              movement_type: 'bilateral',
              logging_style: null,
              photo_url: 'https://example.com/bench.jpg',
              gym: 'Fit4Less Downtown',
              grip: null,
              attachment: null,
            },
          },
        ],
        error: null,
      },
      sets: {
        data: [
          {
            id: 's1',
            workout_exercise_id: 'we1',
            set_index: 1,
            side: 'none',
            weight_kg: '100.00',
            reps: 5,
            completed_at: '2026-01-01T00:05:00Z',
          },
          {
            id: 's2',
            workout_exercise_id: 'we1',
            set_index: 2,
            side: 'none',
            weight_kg: null,
            reps: null,
            completed_at: null,
          },
        ],
        error: null,
      },
    });

    const result = await fetchWorkoutDetail('w1');

    expect(result).toEqual({
      id: 'w1',
      name: 'Push Day',
      cardio: [],
      strengthEndedAt: null,
      performedAt: '2026-01-01T00:00:00Z',
      completedAt: null,
      // Not part of a group workout.
      groupId: null,
      exercises: [
        {
          id: 'we1',
          exerciseId: 'ex1',
          exerciseName: 'Bench Press',
          photoUrl: 'https://example.com/bench.jpg',
          gym: 'Fit4Less Downtown',
          grip: null,
          attachment: null,
          loadType: null,
          equipment: null,
          pulleyPosition: null,
          pulley: null,
          muscleGroup: 'chest',
          movementType: 'bilateral',
          loggingStyle: null,
          measurementType: 'weight_reps',
          orderIndex: 1,
          sets: [
            {
              id: 's1',
              setIndex: 1,
              side: null,
              weightKg: 100,
              reps: 5,
              durationSeconds: null,
              completedAt: '2026-01-01T00:05:00Z',
            },
            {
              id: 's2',
              setIndex: 2,
              side: null,
              weightKg: null,
              reps: null,
              durationSeconds: null,
              completedAt: null,
            },
          ],
        },
      ],
    });
  });

  it('returns an empty exercises array without querying sets when there are no workout_exercises', async () => {
    const tables = mockTables({
      workouts: {
        data: {
          id: 'w1',
          name: 'Push Day',
          performed_at: '2026-01-01T00:00:00Z',
          completed_at: null,
        },
        error: null,
      },
      workout_exercises: { data: [], error: null },
      sets: { data: [], error: null },
    });

    const result = await fetchWorkoutDetail('w1');

    expect(result.exercises).toEqual([]);
    expect(tables.sets.builder.in).not.toHaveBeenCalled();
  });
});

describe('createWorkout', () => {
  it('returns a created result on success', async () => {
    mockTables({
      workouts: {
        data: {
          id: 'w1',
          name: 'Push Day',
          performed_at: '2026-01-01T00:00:00Z',
          completed_at: null,
        },
        error: null,
      },
    });

    const result = await createWorkout('user-1', 'Push Day');

    expect(result).toEqual({
      type: 'created',
      workout: {
        id: 'w1',
        name: 'Push Day',
        performedAt: '2026-01-01T00:00:00Z',
        completedAt: null,
      },
    });
  });

  it('includes workout_split_day_id in the insert when a split day is given', async () => {
    const tables = mockTables({
      workouts: {
        data: {
          id: 'w1',
          name: 'Push Day',
          performed_at: '2026-01-01T00:00:00Z',
          completed_at: null,
        },
        error: null,
      },
    });

    await createWorkout('user-1', 'Push Day', 'day-push');

    expect(tables.workouts.calls.insert[0][0]).toEqual({
      user_id: 'user-1',
      name: 'Push Day',
      workout_split_day_id: 'day-push',
    });
  });

  it('omits workout_split_day_id from the insert when no split day is given', async () => {
    const tables = mockTables({
      workouts: {
        data: {
          id: 'w1',
          name: 'Push Day',
          performed_at: '2026-01-01T00:00:00Z',
          completed_at: null,
        },
        error: null,
      },
    });

    await createWorkout('user-1', 'Push Day');

    expect(tables.workouts.calls.insert[0][0]).toEqual({ user_id: 'user-1', name: 'Push Day' });
  });

  it('returns a conflict result (not a throw) when the one-active-workout constraint is hit', async () => {
    let call = 0;
    mockFrom.mockImplementation(() => {
      call += 1;
      if (call === 1) {
        return createQueryBuilder({
          data: null,
          error: {
            message: 'duplicate key value violates unique constraint "workouts_one_live_per_user"',
            code: '23505',
          },
        }).builder;
      }
      return createQueryBuilder({
        data: {
          id: 'existing',
          name: 'Leg Day',
          performed_at: '2026-01-01T00:00:00Z',
          completed_at: null,
        },
        error: null,
      }).builder;
    });

    const result = await createWorkout('user-1', 'Push Day');

    expect(result).toEqual({
      type: 'conflict',
      existingWorkout: {
        id: 'existing',
        name: 'Leg Day',
        performedAt: '2026-01-01T00:00:00Z',
        completedAt: null,
      },
    });
  });

  it('throws for an unrelated database error', async () => {
    mockTables({ workouts: { data: null, error: { message: 'connection lost', code: '08000' } } });

    await expect(createWorkout('user-1', 'Push Day')).rejects.toThrow('connection lost');
  });
});

describe('createLoggedWorkout', () => {
  it('inserts with completed_at already set to the given performedAt -- never a draft', async () => {
    const tables = mockTables({
      workouts: {
        data: {
          id: 'w1',
          name: 'Leg Day',
          performed_at: '2026-01-01T12:00:00.000Z',
          completed_at: '2026-01-01T12:00:00.000Z',
          workout_split_day_id: null,
        },
        error: null,
      },
    });

    const result = await createLoggedWorkout('user-1', 'Leg Day', '2026-01-01T12:00:00.000Z');

    expect(tables.workouts.calls.insert[0][0]).toEqual({
      user_id: 'user-1',
      name: 'Leg Day',
      performed_at: '2026-01-01T12:00:00.000Z',
      completed_at: '2026-01-01T12:00:00.000Z',
    });
    expect(result).toEqual({
      id: 'w1',
      name: 'Leg Day',
      performedAt: '2026-01-01T12:00:00.000Z',
      completedAt: '2026-01-01T12:00:00.000Z',
      workoutSplitDayId: null,
    });
  });

  it('inserts with an explicit completedAt when a duration is given', async () => {
    const tables = mockTables({
      workouts: {
        data: {
          id: 'w1',
          name: 'Leg Day',
          performed_at: '2026-01-01T12:00:00.000Z',
          completed_at: '2026-01-01T13:00:00.000Z',
          workout_split_day_id: null,
        },
        error: null,
      },
    });

    await createLoggedWorkout(
      'user-1',
      'Leg Day',
      '2026-01-01T12:00:00.000Z',
      '2026-01-01T13:00:00.000Z',
    );

    expect(tables.workouts.calls.insert[0][0]).toEqual({
      user_id: 'user-1',
      name: 'Leg Day',
      performed_at: '2026-01-01T12:00:00.000Z',
      completed_at: '2026-01-01T13:00:00.000Z',
    });
  });

  it('throws on a database error', async () => {
    mockTables({
      workouts: { data: null, error: { message: 'connection lost' } },
    });

    await expect(
      createLoggedWorkout('user-1', 'Leg Day', '2026-01-01T12:00:00.000Z'),
    ).rejects.toThrow('connection lost');
  });
});

describe('updateWorkout', () => {
  it('sends only the fields given -- name, date and/or duration (completedAt) independently', async () => {
    const tables = mockTables({
      workouts: { data: null, error: null },
    });

    await updateWorkout('w1', { name: 'Renamed' });
    await updateWorkout('w1', { performedAt: '2026-01-05T12:00:00.000Z' });
    await updateWorkout('w1', { completedAt: '2026-01-05T13:00:00.000Z' });
    await updateWorkout('w1', {
      name: 'Renamed',
      performedAt: '2026-01-05T12:00:00.000Z',
      completedAt: '2026-01-05T13:00:00.000Z',
    });

    expect(tables.workouts.calls.update).toEqual([
      [{ name: 'Renamed' }],
      [{ performed_at: '2026-01-05T12:00:00.000Z' }],
      [{ completed_at: '2026-01-05T13:00:00.000Z' }],
      [
        {
          name: 'Renamed',
          performed_at: '2026-01-05T12:00:00.000Z',
          completed_at: '2026-01-05T13:00:00.000Z',
        },
      ],
    ]);
  });

  it('throws on a database error', async () => {
    mockTables({
      workouts: { data: null, error: { message: 'connection lost' } },
    });

    await expect(updateWorkout('w1', { name: 'Renamed' })).rejects.toThrow('connection lost');
  });
});

describe('completeWorkout', () => {
  it('updates completed_at', async () => {
    const { workouts } = mockTables({ workouts: { data: [{ id: 'w1' }], error: null } });

    await completeWorkout('w1');

    expect(workouts.builder.update).toHaveBeenCalledWith(
      expect.objectContaining({ completed_at: expect.any(String) }),
    );
    expect(workouts.calls.eq).toEqual([['id', 'w1']]);
  });

  it('only ever completes a workout that is still open and not cancelled', async () => {
    const { workouts } = mockTables({ workouts: { data: [{ id: 'w1' }], error: null } });

    await completeWorkout('w1');

    expect(workouts.calls.is).toEqual([
      ['completed_at', null],
      ['deleted_at', null],
    ]);
  });

  it('writes an explicit completedAt when recovery supplies the last set time', async () => {
    const { workouts } = mockTables({ workouts: { data: [{ id: 'w1' }], error: null } });

    await completeWorkout('w1', '2026-10-04T14:00:00.000Z');

    expect(workouts.builder.update).toHaveBeenCalledWith({
      completed_at: '2026-10-04T14:00:00.000Z',
    });
  });

  it('resolves true when it is the call that finished the workout', async () => {
    mockTables({ workouts: { data: [{ id: 'w1' }], error: null } });

    await expect(completeWorkout('w1')).resolves.toBe(true);
  });

  it('resolves false, and changes nothing, when the workout was already finished', async () => {
    mockTables({ workouts: { data: [], error: null } });

    await expect(completeWorkout('w1')).resolves.toBe(false);
  });

  it('throws the database error', async () => {
    mockTables({ workouts: { data: null, error: { message: 'connection lost' } } });

    await expect(completeWorkout('w1')).rejects.toThrow('connection lost');
  });
});

describe('cancelWorkout', () => {
  it('soft-deletes the workout via deleted_at, never completed_at', async () => {
    const { workouts } = mockTables({ workouts: { data: null, error: null } });

    await cancelWorkout('w1');

    expect(workouts.builder.update).toHaveBeenCalledWith(
      expect.objectContaining({ deleted_at: expect.any(String) }),
    );
    expect(workouts.builder.update).not.toHaveBeenCalledWith(
      expect.objectContaining({ completed_at: expect.anything() }),
    );
    expect(workouts.calls.eq).toEqual([['id', 'w1']]);
  });
});

describe('addExerciseToWorkout', () => {
  it('inserts and returns the new id', async () => {
    mockTables({ workout_exercises: { data: { id: 'we1' }, error: null } });

    const id = await addExerciseToWorkout('w1', 'ex1', 1);

    expect(id).toBe('we1');
  });
});

describe('removeExerciseFromWorkout', () => {
  it('soft-deletes via deleted_at', async () => {
    const { workout_exercises: workoutExercises } = mockTables({
      workout_exercises: { data: null, error: null },
    });

    await removeExerciseFromWorkout('we1');

    expect(workoutExercises.builder.update).toHaveBeenCalledWith(
      expect.objectContaining({ deleted_at: expect.any(String) }),
    );
  });
});

describe('reorderExercises', () => {
  it('sends a single bulk upsert covering every item', async () => {
    const { workout_exercises: workoutExercises } = mockTables({
      workout_exercises: { data: null, error: null },
    });

    await reorderExercises([
      { id: 'we1', workoutId: 'w1', exerciseId: 'ex1', orderIndex: 2 },
      { id: 'we2', workoutId: 'w1', exerciseId: 'ex2', orderIndex: 1 },
    ]);

    expect(workoutExercises.builder.upsert).toHaveBeenCalledTimes(1);
    expect(workoutExercises.builder.upsert).toHaveBeenCalledWith([
      { id: 'we1', workout_id: 'w1', exercise_id: 'ex1', order_index: 2 },
      { id: 'we2', workout_id: 'w1', exercise_id: 'ex2', order_index: 1 },
    ]);
  });
});

describe('createCompletedSets', () => {
  it("writes a past exercise's sets in one insert, each filled in and completed", async () => {
    const { sets } = mockTables({ sets: { data: null, error: null } });

    await createCompletedSets(
      'we1',
      [
        { setIndex: 1, side: 'left', weightKg: 20, reps: 10, durationSeconds: null },
        { setIndex: 1, side: 'right', weightKg: 20, reps: 9, durationSeconds: null },
        { setIndex: 2, side: null, weightKg: null, reps: null, durationSeconds: 90 },
        { setIndex: 3, side: null, weightKg: 10, reps: 12, durationSeconds: null, isWarmup: true },
        { setIndex: 4, side: null, weightKg: 75, reps: 9, durationSeconds: null, isDrop: true },
      ],
      '2026-10-05T12:00:00.000Z',
    );

    expect(sets.builder.insert).toHaveBeenCalledTimes(1);
    const row = {
      workout_exercise_id: 'we1',
      completed_at: '2026-10-05T12:00:00.000Z',
      is_warmup: false,
      is_drop: false,
    };
    expect(sets.builder.insert).toHaveBeenCalledWith([
      { ...row, set_index: 1, side: 'left', weight_kg: 20, reps: 10, duration_seconds: null },
      { ...row, set_index: 1, side: 'right', weight_kg: 20, reps: 9, duration_seconds: null },
      { ...row, set_index: 2, side: 'none', weight_kg: null, reps: null, duration_seconds: 90 },
      // A warm-up and a drop set keep their marks.
      {
        ...row,
        set_index: 3,
        side: 'none',
        weight_kg: 10,
        reps: 12,
        duration_seconds: null,
        is_warmup: true,
      },
      {
        ...row,
        set_index: 4,
        side: 'none',
        weight_kg: 75,
        reps: 9,
        duration_seconds: null,
        is_drop: true,
      },
    ]);
  });

  it('writes nothing for no sets, and says why a write failed', async () => {
    mockTables({ sets: { data: null, error: { message: 'denied' } } });

    await expect(createCompletedSets('we1', [], 'x')).resolves.toBeUndefined();
    expect(mockFrom).not.toHaveBeenCalled();
    await expect(
      createCompletedSets(
        'we1',
        [{ setIndex: 1, side: null, weightKg: 1, reps: 1, durationSeconds: null }],
        'x',
      ),
    ).rejects.toThrow('denied');
  });
});

describe('createSet/updateSet/deleteSet', () => {
  it('createSet inserts a blank set (no weight/reps/completed_at) and maps the result', async () => {
    const { sets } = mockTables({
      sets: {
        data: { id: 's1', set_index: 1, weight_kg: null, reps: null, completed_at: null },
        error: null,
      },
    });

    const result = await createSet('we1', 1);

    expect(result).toEqual({
      id: 's1',
      setIndex: 1,
      weightKg: null,
      reps: null,
      durationSeconds: null,
      completedAt: null,
    });
    expect(sets.builder.insert).toHaveBeenCalledWith({ workout_exercise_id: 'we1', set_index: 1 });
  });

  it('createSet with a side creates one row for that side, sharing the same set_index as its pair', async () => {
    const { sets } = mockTables({
      sets: {
        data: {
          id: 's-left',
          set_index: 1,
          side: 'left',
          weight_kg: null,
          reps: null,
          completed_at: null,
        },
        error: null,
      },
    });

    const result = await createSet('we1', 1, 'left');

    expect(result).toEqual({
      id: 's-left',
      setIndex: 1,
      side: 'left',
      weightKg: null,
      reps: null,
      durationSeconds: null,
      completedAt: null,
    });
    expect(sets.builder.insert).toHaveBeenCalledWith({
      workout_exercise_id: 'we1',
      set_index: 1,
      side: 'left',
    });
  });

  it('updateSet only sends the provided fields', async () => {
    const { sets } = mockTables({
      sets: {
        data: { id: 's1', set_index: 1, weight_kg: '105.00', reps: 5, completed_at: null },
        error: null,
      },
    });

    await updateSet('s1', { weightKg: 105 });

    expect(sets.builder.update).toHaveBeenCalledWith({ weight_kg: 105 });
  });

  it('updateSet can mark a set complete by setting completedAt', async () => {
    const { sets } = mockTables({
      sets: {
        data: {
          id: 's1',
          set_index: 1,
          weight_kg: '100.00',
          reps: 8,
          completed_at: '2026-01-01T00:05:00Z',
        },
        error: null,
      },
    });

    const result = await updateSet('s1', {
      weightKg: 100,
      reps: 8,
      completedAt: '2026-01-01T00:05:00Z',
    });

    expect(sets.builder.update).toHaveBeenCalledWith({
      weight_kg: 100,
      reps: 8,
      completed_at: '2026-01-01T00:05:00Z',
    });
    expect(result.completedAt).toBe('2026-01-01T00:05:00Z');
  });

  it('deleteSet soft-deletes via deleted_at', async () => {
    const { sets } = mockTables({ sets: { data: null, error: null } });

    await deleteSet('s1');

    expect(sets.builder.update).toHaveBeenCalledWith(
      expect.objectContaining({ deleted_at: expect.any(String) }),
    );
  });
});

describe('createLoggedWorkout as a split day', () => {
  it('saves the split day it was, so it counts as doing that day', async () => {
    const tables = mockTables({
      workouts: {
        data: {
          id: 'w1',
          name: 'Pull',
          performed_at: '2026-01-01T12:00:00.000Z',
          completed_at: '2026-01-01T12:00:00.000Z',
          workout_split_day_id: 'd-pull',
        },
        error: null,
      },
    });

    const result = await createLoggedWorkout(
      'user-1',
      'Pull',
      '2026-01-01T12:00:00.000Z',
      undefined,
      'd-pull',
    );

    expect(tables.workouts.calls.insert[0][0]).toEqual({
      user_id: 'user-1',
      name: 'Pull',
      performed_at: '2026-01-01T12:00:00.000Z',
      completed_at: '2026-01-01T12:00:00.000Z',
      workout_split_day_id: 'd-pull',
    });
    expect(result.workoutSplitDayId).toBe('d-pull');
  });
});

describe('fetchPreviousPerformance', () => {
  it("reads only sessions before a past workout's day, with no workout of its own to leave out", async () => {
    const tables = mockTables({
      workout_exercises: { data: [], error: null },
      sets: { data: [], error: null },
    });

    expect(
      await fetchPreviousPerformance('user-1', 'ex1', null, {
        before: '2026-01-05T05:00:00.000Z',
      }),
    ).toBeNull();

    expect(String(tables.workout_exercises.calls.select[0][0])).toMatch(/workouts!inner/);
    expect(tables.workout_exercises.calls.lt).toEqual([
      ['workouts.performed_at', '2026-01-05T05:00:00.000Z'],
    ]);
    expect(tables.workout_exercises.calls.neq).toEqual([]);
  });

  it('returns the most recent qualifying workout_exercise sets', async () => {
    mockTables({
      workout_exercises: {
        data: [
          {
            id: 'we-old',
            workout_id: 'w-old',
            workouts: { performed_at: '2026-01-01T00:00:00Z', deleted_at: null },
          },
          {
            id: 'we-new',
            workout_id: 'w-new',
            workouts: { performed_at: '2026-01-10T00:00:00Z', deleted_at: null },
          },
        ],
        error: null,
      },
      sets: {
        data: [
          {
            workout_exercise_id: 'we-new',
            id: 's1',
            set_index: 1,
            side: 'none',
            weight_kg: '135.00',
            reps: 10,
            completed_at: '2026-01-10T00:05:00Z',
          },
        ],
        error: null,
      },
    });

    const result = await fetchPreviousPerformance('user-1', 'ex1', 'w-current');

    expect(result).toEqual({
      performedAt: '2026-01-10T00:00:00Z',
      sets: [
        {
          id: 's1',
          setIndex: 1,
          side: null,
          weightKg: 135,
          reps: 10,
          durationSeconds: null,
          completedAt: '2026-01-10T00:05:00Z',
        },
      ],
    });
  });

  it("preserves left/right side independently for a unilateral exercise's previous performance", async () => {
    mockTables({
      workout_exercises: {
        data: [
          {
            id: 'we-bss',
            workout_id: 'w-old',
            workouts: { performed_at: '2026-01-05T00:00:00Z', deleted_at: null },
          },
        ],
        error: null,
      },
      sets: {
        data: [
          {
            workout_exercise_id: 'we-bss',
            id: 's-left',
            set_index: 1,
            side: 'left',
            weight_kg: '42.50',
            reps: 10,
            completed_at: '2026-01-05T00:05:00Z',
          },
          {
            workout_exercise_id: 'we-bss',
            id: 's-right',
            set_index: 1,
            side: 'right',
            weight_kg: '40.00',
            reps: 10,
            completed_at: '2026-01-05T00:06:00Z',
          },
        ],
        error: null,
      },
    });

    const result = await fetchPreviousPerformance('user-1', 'ex-bss', 'w-current');

    // Neither side's weight is ever summed with the other -- each row keeps
    // its own real weight and its own side tag.
    expect(result?.sets).toEqual([
      {
        id: 's-left',
        setIndex: 1,
        side: 'left',
        weightKg: 42.5,
        reps: 10,
        durationSeconds: null,
        completedAt: '2026-01-05T00:05:00Z',
      },
      {
        id: 's-right',
        setIndex: 1,
        side: 'right',
        weightKg: 40,
        reps: 10,
        durationSeconds: null,
        completedAt: '2026-01-05T00:06:00Z',
      },
    ]);
  });

  it('passes over a newer session where the exercise was skipped, to the last time it was done', async () => {
    mockTables({
      workout_exercises: {
        data: [
          {
            id: 'we-done',
            workout_id: 'w-done',
            workouts: { performed_at: '2026-01-01T00:00:00Z', deleted_at: null },
          },
          {
            id: 'we-skipped',
            workout_id: 'w-skipped',
            workouts: { performed_at: '2026-01-10T00:00:00Z', deleted_at: null },
          },
        ],
        error: null,
      },
      // Only the older session has a completed set.
      sets: {
        data: [
          {
            workout_exercise_id: 'we-done',
            id: 's1',
            set_index: 1,
            side: 'none',
            weight_kg: '100.00',
            reps: 8,
            completed_at: '2026-01-01T00:05:00Z',
          },
        ],
        error: null,
      },
    });

    const result = await fetchPreviousPerformance('user-1', 'ex1', 'w-current');

    expect(result?.performedAt).toBe('2026-01-01T00:00:00Z');
    expect(result?.sets.map((set) => set.id)).toEqual(['s1']);
  });

  it('returns null when no past session has a completed set', async () => {
    mockTables({
      workout_exercises: {
        data: [
          {
            id: 'we1',
            workout_id: 'w1',
            workouts: { performed_at: '2026-01-01T00:00:00Z', deleted_at: null },
          },
        ],
        error: null,
      },
      sets: { data: [], error: null },
    });

    expect(await fetchPreviousPerformance('user-1', 'ex1', 'w-current')).toBeNull();
  });

  it('only selects already-completed sets from the previous occurrence', async () => {
    const tables = mockTables({
      workout_exercises: {
        data: [
          {
            id: 'we1',
            workout_id: 'w1',
            workouts: { performed_at: '2026-01-01T00:00:00Z', deleted_at: null },
          },
        ],
        error: null,
      },
      sets: { data: [], error: null },
    });

    await fetchPreviousPerformance('user-1', 'ex1', 'w-current');

    expect(tables.sets.calls.not).toEqual([['completed_at', 'is', null]]);
  });

  it('ignores candidates whose workout is soft-deleted', async () => {
    mockTables({
      workout_exercises: {
        data: [
          {
            id: 'we1',
            workout_id: 'w1',
            workouts: { performed_at: '2026-01-01T00:00:00Z', deleted_at: '2026-01-02T00:00:00Z' },
          },
        ],
        error: null,
      },
      sets: { data: [], error: null },
    });

    const result = await fetchPreviousPerformance('user-1', 'ex1', 'w-current');

    expect(result).toBeNull();
  });

  it('returns null when there are no candidates at all', async () => {
    mockTables({ workout_exercises: { data: [], error: null } });

    const result = await fetchPreviousPerformance('user-1', 'ex1', 'w-current');

    expect(result).toBeNull();
  });
});

describe('completedSetsOnly', () => {
  function makeSet(overrides: Partial<SetRecord>): SetRecord {
    return {
      id: 's1',
      setIndex: 1,
      side: null,
      weightKg: 100,
      reps: 5,
      completedAt: '2026-01-01T00:00:00Z',
      ...overrides,
    };
  }

  it('keeps a set with weight, reps, and completedAt all set', () => {
    const result = completedSetsOnly([makeSet({})]);
    expect(result).toHaveLength(1);
  });

  it('excludes a set with completedAt null', () => {
    const result = completedSetsOnly([makeSet({ completedAt: null })]);
    expect(result).toHaveLength(0);
  });

  it('excludes a set with null weight or reps even if completedAt is set', () => {
    expect(completedSetsOnly([makeSet({ weightKg: null })])).toHaveLength(0);
    expect(completedSetsOnly([makeSet({ reps: null })])).toHaveLength(0);
  });
});

describe('idempotency keys (a past workout saved again)', () => {
  const duplicate = {
    data: null,
    error: {
      code: '23505',
      message: 'duplicate key value violates unique constraint "workouts_pkey"',
    },
  };
  const row = {
    id: 'key-1',
    name: 'Legs',
    performed_at: '2026-12-01T10:00:00Z',
    completed_at: '2026-12-01T11:00:00Z',
    workout_split_day_id: null,
  };

  it('reads back the workout an earlier send of the same key saved, never making a second', async () => {
    const { workouts } = mockTables({ workouts: { data: null, error: null } });
    (workouts!.builder.single as jest.Mock)
      .mockResolvedValueOnce(duplicate)
      .mockResolvedValueOnce({ data: row, error: null });

    const saved = await createLoggedWorkout(
      'user-1',
      'Legs',
      row.performed_at,
      row.completed_at,
      null,
      'key-1',
    );

    expect(saved.id).toBe('key-1');
    expect(workouts!.calls.insert[0]![0]).toMatchObject({ id: 'key-1', user_id: 'user-1' });
    expect(workouts!.calls.eq).toContainEqual(['id', 'key-1']);
  });

  it('still fails on any other error', async () => {
    const { workouts } = mockTables({ workouts: { data: null, error: null } });
    (workouts!.builder.single as jest.Mock).mockResolvedValueOnce({
      data: null,
      error: { code: '42501', message: 'permission denied' },
    });

    await expect(
      createLoggedWorkout('user-1', 'Legs', row.performed_at, row.completed_at, null, 'key-1'),
    ).rejects.toThrow('permission denied');
  });

  it("finds an exercise already added by its key -- it's there", async () => {
    const { workout_exercises } = mockTables({
      workout_exercises: {
        data: null,
        error: {
          code: '23505',
          message: 'duplicate key value violates unique constraint "workout_exercises_pkey"',
        },
      },
    });

    await expect(addExerciseToWorkout('w1', 'ex-1', 1, 'key-ex')).resolves.toBe('key-ex');
    expect(workout_exercises!.calls.insert[0]![0]).toMatchObject({ id: 'key-ex' });
  });
});
