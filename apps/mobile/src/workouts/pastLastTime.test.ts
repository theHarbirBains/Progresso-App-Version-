import { lastTimeValue, pairWithLastTime, startOfDayIso } from './pastLastTime';
import type { SetRecord } from './workoutQueries';

// The pure parts only: the read itself is the screens' to test.
jest.mock('./workoutQueries', () => ({ fetchPreviousPerformance: jest.fn() }));

const set = (values: Partial<SetRecord>): SetRecord =>
  ({
    id: 's',
    setIndex: 1,
    side: null,
    weightKg: null,
    reps: null,
    completedAt: 'x',
    ...values,
  }) as SetRecord;

describe('lastTimeValue', () => {
  it("reads and copies a set as its exercise records it, in the person's unit", () => {
    expect(lastTimeValue(set({ weightKg: 100, reps: 8 }), 'weight_reps', 'kg')).toEqual({
      display: '100×8',
      values: { weight: '100', reps: '8' },
    });
    expect(lastTimeValue(set({ weightKg: 45.36, reps: 5 }), 'weight_reps', 'lb')?.display).toBe(
      '100×5',
    );
    expect(lastTimeValue(set({ reps: 1 }), 'bodyweight', 'kg')).toEqual({
      display: '1 rep',
      values: { reps: '1' },
    });
    expect(lastTimeValue(set({ durationSeconds: 90 }), 'timed', 'kg')).toEqual({
      display: '1:30',
      values: { duration: '1:30' },
    });
  });

  it('shows nothing, never a 0, for a set missing what its exercise records', () => {
    expect(lastTimeValue(set({ reps: 8 }), 'weight_reps', 'kg')).toBeNull();
    expect(lastTimeValue(set({}), 'bodyweight', 'kg')).toBeNull();
    expect(lastTimeValue(set({}), 'timed', 'kg')).toBeNull();
  });
});

describe('pairWithLastTime', () => {
  it("pairs the k-th working set with last time's k-th -- never a warm-up or a drop", () => {
    expect(
      pairWithLastTime([{ isWarmup: true }, {}, { isDrop: true }, {}, {}], ['first', 'second']),
    ).toEqual([null, 'first', null, 'second', null]);
  });
});

describe('startOfDayIso', () => {
  it('is the start of the day, on the phone', () => {
    const day = new Date(2026, 10, 30, 12, 0, 0);
    expect(new Date(startOfDayIso(day)).getTime()).toBe(new Date(2026, 10, 30).getTime());
  });
});
