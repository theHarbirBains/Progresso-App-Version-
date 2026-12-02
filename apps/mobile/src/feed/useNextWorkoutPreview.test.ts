import { renderHook, waitFor } from '@testing-library/react-native';
import type { NextWorkoutPlan } from '../workouts/nextWorkout';
import { fetchDayPlan } from '../workouts/splitPlanQueries';
import { fetchPreviousPerformance } from '../workouts/workoutQueries';
import { useNextWorkoutPreview } from './useNextWorkoutPreview';

jest.mock('../workouts/splitPlanQueries', () => ({ fetchDayPlan: jest.fn() }));
jest.mock('../workouts/workoutQueries', () => ({ fetchPreviousPerformance: jest.fn() }));

const planned = (id: string, name: string, sets: number, extra: Record<string, unknown> = {}) => ({
  id,
  exerciseId: `ex-${id}`,
  exerciseName: name,
  muscleGroup: 'chest' as const,
  movementType: 'bilateral' as const,
  measurementType: 'weight_reps' as const,
  position: 1,
  targetSets: sets,
  ...extra,
});

const nextPlan = (dayId: string): NextWorkoutPlan =>
  ({
    splitId: 's1',
    splitName: 'PPL',
    day: { id: dayId, name: 'Push Day', orderIndex: 1, muscleGroups: ['chest'] },
    previousDayName: 'Pull Day',
  }) as NextWorkoutPlan;

const set = (setIndex: number, weightKg: number, reps: number) => ({
  id: `s${setIndex}`,
  setIndex,
  weightKg,
  reps,
  durationSeconds: null,
  side: null,
  completedAt: '2026-11-28T10:00:00Z',
});

beforeEach(() => {
  jest.mocked(fetchDayPlan).mockReset();
  jest.mocked(fetchPreviousPerformance).mockReset();
});

describe('useNextWorkoutPreview', () => {
  it("lists the first four planned exercises, a box per set with last time's k-th set, and how many more", async () => {
    jest
      .mocked(fetchDayPlan)
      .mockResolvedValue([
        planned('a', 'Bench Press', 4),
        planned('b', 'Incline Press', 3),
        planned('c', 'Cable Fly', 3),
        planned('d', 'Pushdown', 3),
        planned('e', 'Lateral Raise', 2),
      ]);
    jest
      .mocked(fetchPreviousPerformance)
      .mockImplementation(async (_user, exerciseId) =>
        exerciseId === 'ex-a'
          ? { performedAt: '2026-11-28T10:00:00Z', sets: [set(2, 100, 7), set(1, 100, 8)] }
          : null,
      );
    const plan = nextPlan('day-1');

    const { result } = renderHook(() => useNextWorkoutPreview('user-1', plan, 'kg'));

    await waitFor(() => expect(result.current?.rows[0].boxes[0]).toBe('100×8'));
    expect(result.current).toMatchObject({ exercises: 5, sets: 15, more: 1 });
    expect(result.current?.rows.map((row) => row.name)).toEqual([
      'Bench Press',
      'Incline Press',
      'Cable Fly',
      'Pushdown',
    ]);
    expect(result.current?.rows[0].boxes).toEqual(['100×8', '100×7', null, null]);
    expect(result.current?.rows[1].boxes).toEqual([null, null, null]);
    // Only the four listed are asked about.
    expect(fetchPreviousPerformance).toHaveBeenCalledTimes(4);
  });

  it('shows nothing for a day with no plan, or with no next workout at all', async () => {
    jest.mocked(fetchDayPlan).mockResolvedValue([]);
    const plan = nextPlan('day-2');
    const { result } = renderHook(() => useNextWorkoutPreview('user-1', plan, 'kg'));
    await waitFor(() => expect(fetchDayPlan).toHaveBeenCalledWith('day-2'));
    expect(result.current).toBeNull();

    const none = renderHook(() => useNextWorkoutPreview('user-1', null, 'kg'));
    expect(none.result.current).toBeNull();
  });

  it('shows nothing when the plan fails to read', async () => {
    jest.mocked(fetchDayPlan).mockRejectedValue(new Error('offline'));
    const plan = nextPlan('day-3');
    const { result } = renderHook(() => useNextWorkoutPreview('user-1', plan, 'kg'));
    await waitFor(() => expect(fetchDayPlan).toHaveBeenCalled());
    expect(result.current).toBeNull();
  });
});
