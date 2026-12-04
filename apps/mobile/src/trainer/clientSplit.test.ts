import { resolveClientExercise } from '../lib/api';
import { supabase } from '../lib/supabase';
import { fetchActiveSplitId } from '../profile/profileQueries';
import { addPlannedExercises, fetchDayPlan, fetchPlansForDays } from '../workouts/splitPlanQueries';
import { WORKOUT_SPLIT_PRESETS } from '../workouts/workoutSplitPresets';
import {
  createWorkoutSplit,
  createWorkoutSplitDay,
  fetchLastWorkoutSplitDayId,
  fetchWorkoutSplitDetail,
  materializeWorkoutSplitPreset,
  setWorkoutSplitDayMuscleGroups,
} from '../workouts/workoutSplitQueries';
import {
  copySplitToClient,
  fetchClientsNextDays,
  fetchClientSplit,
  presetSplitForClient,
  setClientActiveSplit,
} from './clientSplit';

jest.mock('../lib/supabase', () => ({ supabase: { rpc: jest.fn(), from: jest.fn() } }));
jest.mock('../lib/api', () => ({ resolveClientExercise: jest.fn() }));
jest.mock('../profile/profileQueries', () => ({ fetchActiveSplitId: jest.fn() }));
jest.mock('../workouts/splitPlanQueries', () => ({
  addPlannedExercises: jest.fn(),
  fetchDayPlan: jest.fn(),
  fetchPlansForDays: jest.fn(),
}));
jest.mock('../workouts/workoutSplitQueries', () => ({
  createWorkoutSplit: jest.fn(),
  createWorkoutSplitDay: jest.fn(),
  fetchLastWorkoutSplitDayId: jest.fn(),
  fetchWorkoutSplitDetail: jest.fn(),
  materializeWorkoutSplitPreset: jest.fn(),
  setWorkoutSplitDayMuscleGroups: jest.fn(),
}));

const split = {
  id: 'split-1',
  name: 'Coach PPL',
  days: [
    { id: 'push', name: 'Push', orderIndex: 1, muscleGroups: ['chest' as const] },
    { id: 'pull', name: 'Pull', orderIndex: 2, muscleGroups: ['back' as const] },
  ],
};

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(supabase.rpc).mockResolvedValue({ error: null } as never);
});

describe("a client's split, for their trainer", () => {
  it('is their active split, its plans and their next day -- the one after the last they did', async () => {
    jest.mocked(fetchActiveSplitId).mockResolvedValue('split-1');
    jest.mocked(fetchWorkoutSplitDetail).mockResolvedValue(split);
    jest.mocked(fetchLastWorkoutSplitDayId).mockResolvedValue('push');
    jest.mocked(fetchPlansForDays).mockResolvedValue(new Map());

    const found = await fetchClientSplit('client-1');
    expect(fetchLastWorkoutSplitDayId).toHaveBeenCalledWith('client-1');
    expect(found?.next?.day.name).toBe('Pull');
    expect(found?.next?.previousDayName).toBe('Push');
  });

  it('is nothing when they have no active split', async () => {
    jest.mocked(fetchActiveSplitId).mockResolvedValue(null);
    expect(await fetchClientSplit('client-1')).toBeNull();
    expect(fetchWorkoutSplitDetail).not.toHaveBeenCalled();
  });

  it('is made active through the database, as the trainer', async () => {
    await setClientActiveSplit('client-1', 'split-1');
    expect(supabase.rpc).toHaveBeenCalledWith('set_client_active_split', {
      p_client_id: 'client-1',
      p_split_id: 'split-1',
    });
    jest
      .mocked(supabase.rpc)
      .mockResolvedValueOnce({ error: { message: 'not your client' } } as never);
    await expect(setClientActiveSplit('client-1', null)).rejects.toThrow('not your client');
  });

  it("copies one of the trainer's splits to the client -- days, muscles and plans, each exercise theirs -- and makes it active", async () => {
    jest.mocked(fetchWorkoutSplitDetail).mockResolvedValue(split);
    jest.mocked(createWorkoutSplit).mockResolvedValue({ id: 'copy-1', name: 'Coach PPL' });
    jest.mocked(createWorkoutSplitDay).mockImplementation(async (_split, name, orderIndex) => ({
      id: `new-${name}`,
      name,
      orderIndex,
      muscleGroups: [],
    }));
    jest.mocked(fetchDayPlan).mockImplementation(async (dayId) =>
      dayId === 'push'
        ? ([
            { exerciseId: 'coach-machine', targetSets: 4 },
            { exerciseId: 'built-in', targetSets: 3 },
          ] as never)
        : ([{ exerciseId: 'coach-machine', targetSets: 2 }] as never),
    );
    jest.mocked(resolveClientExercise).mockImplementation(async (_token, _client, id) => ({
      exerciseId: id === 'coach-machine' ? 'client-copy' : id,
    }));

    await copySplitToClient('token', 'client-1', 'split-1');

    expect(createWorkoutSplit).toHaveBeenCalledWith('client-1', 'Coach PPL');
    expect(setWorkoutSplitDayMuscleGroups).toHaveBeenCalledWith('new-Push', ['chest']);
    expect(addPlannedExercises).toHaveBeenCalledWith('new-Push', [
      { exerciseId: 'client-copy', targetSets: 4 },
      { exerciseId: 'built-in', targetSets: 3 },
    ]);
    expect(addPlannedExercises).toHaveBeenCalledWith('new-Pull', [
      { exerciseId: 'client-copy', targetSets: 2 },
    ]);
    // Each exercise resolved once.
    expect(resolveClientExercise).toHaveBeenCalledTimes(2);
    expect(supabase.rpc).toHaveBeenCalledWith('set_client_active_split', {
      p_client_id: 'client-1',
      p_split_id: 'copy-1',
    });
  });

  it("makes a preset the client's own split, and active", async () => {
    const preset = WORKOUT_SPLIT_PRESETS[0]!;
    jest.mocked(materializeWorkoutSplitPreset).mockResolvedValue({ id: 'p-1', name: preset.name });
    await presetSplitForClient('client-1', preset);
    expect(materializeWorkoutSplitPreset).toHaveBeenCalledWith('client-1', preset);
    expect(supabase.rpc).toHaveBeenCalledWith('set_client_active_split', {
      p_client_id: 'client-1',
      p_split_id: 'p-1',
    });
  });

  it("reads each client's next day for the Clients list -- none without a split", async () => {
    const inMock = jest.fn().mockResolvedValue({
      data: [
        { id: 'client-1', active_workout_split_id: 'split-1' },
        { id: 'client-2', active_workout_split_id: null },
      ],
      error: null,
    });
    jest.mocked(supabase.from).mockReturnValue({
      select: () => ({ in: inMock }),
    } as never);
    jest.mocked(fetchWorkoutSplitDetail).mockResolvedValue(split);
    jest.mocked(fetchLastWorkoutSplitDayId).mockResolvedValue(null);

    const next = await fetchClientsNextDays(['client-1', 'client-2']);
    expect(next.get('client-1')?.day.name).toBe('Push');
    expect(next.get('client-2')).toBeNull();
  });
});
