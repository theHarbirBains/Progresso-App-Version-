import { act, renderHook } from '@testing-library/react-native';
import type { ExerciseRow } from '../exercises/exerciseQueries';
import {
  completedAtFor,
  dateKeyToLocalDate,
  detailsProblem,
  setsToSave,
  untouched,
  usePastWorkoutDate,
  usePastWorkoutDraft,
  type PastDraftExercise,
  type PastDraftSet,
} from './pastWorkoutDraft';

function draftSet(setIndex: number, extra: Partial<PastDraftSet> = {}): PastDraftSet {
  return {
    localId: `s-${setIndex}-${extra.side ?? 'none'}`,
    id: null,
    setIndex,
    side: null,
    weight: '',
    reps: '',
    duration: '',
    ...extra,
  };
}

function exercise(extra: Partial<PastDraftExercise>): PastDraftExercise {
  return {
    localId: 'ex-1',
    id: null,
    exerciseId: 'bench',
    exerciseName: 'Bench Press',
    muscleGroup: 'chest',
    movementType: 'bilateral',
    measurementType: 'weight_reps',
    sets: [],
    ...extra,
  };
}

const bench = {
  id: 'bench',
  name: 'Bench Press',
  muscleGroup: 'chest',
  movementType: 'bilateral',
  measurementType: 'weight_reps',
} as unknown as ExerciseRow;

describe('setsToSave', () => {
  it('keeps only the sets filled in', () => {
    const done = draftSet(1, { weight: '100', reps: '8' });
    const blank = draftSet(2);

    expect(setsToSave(exercise({ sets: [done, blank] }))).toEqual([done]);
  });

  it("keeps a unilateral exercise's set only where both sides are filled in", () => {
    const left = draftSet(1, { side: 'left', weight: '20', reps: '10' });
    const right = draftSet(1, { side: 'right', weight: '20', reps: '10' });
    const leftOnly = draftSet(2, { side: 'left', weight: '20', reps: '10' });
    const blankRight = draftSet(2, { side: 'right' });

    expect(
      setsToSave(
        exercise({ movementType: 'unilateral', sets: [left, right, leftOnly, blankRight] }),
      ),
    ).toEqual([left, right]);
  });
});

describe('dateKeyToLocalDate', () => {
  it('is noon that day, local time', () => {
    const date = dateKeyToLocalDate('2026-10-05');

    expect([date.getFullYear(), date.getMonth(), date.getDate(), date.getHours()]).toEqual([
      2026, 9, 5, 12,
    ]);
  });
});

describe('detailsProblem', () => {
  it('needs a name and a day that has already happened', () => {
    const today = new Date();
    const tomorrow = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1, 12);

    expect(detailsProblem('  ', today)).toBe('Enter a name for this workout');
    expect(detailsProblem('Push', tomorrow)).toBe("Pick a date that's already happened");
    expect(detailsProblem('Push', today)).toBeNull();
  });
});

describe('completedAtFor', () => {
  it('is the start plus the duration typed, and nothing with none', () => {
    const start = new Date('2026-10-05T12:00:00.000Z');

    expect(completedAtFor(start, '1', '30')).toBe('2026-10-05T13:30:00.000Z');
    expect(completedAtFor(start, '', '45')).toBe('2026-10-05T12:45:00.000Z');
    expect(completedAtFor(start, '', '')).toBeUndefined();
    expect(completedAtFor(start, '0', '0')).toBeUndefined();
  });
});

describe('usePastWorkoutDraft', () => {
  it('adds an exercise with one blank set, adds and removes sets, and changes what they say', () => {
    const { result } = renderHook(() => usePastWorkoutDraft());

    act(() => result.current.addExercise(bench));
    const [added] = result.current.exercises;
    expect(added).toMatchObject({ localId: 'local-1', id: null, exerciseId: 'bench' });
    expect(added.sets).toEqual([draftSet(1, { localId: 'local-2' })]);

    act(() => result.current.addSet(added));
    expect(result.current.exercises[0].sets.map((s) => s.setIndex)).toEqual([1, 2]);

    act(() => result.current.changeSet('local-1', 'local-2', 'weight', '100'));
    expect(result.current.exercises[0].sets[0].weight).toBe('100');

    act(() => result.current.removeSet(result.current.exercises[0], 'local-2'));
    expect(result.current.exercises[0].sets.map((s) => s.setIndex)).toEqual([2]);

    act(() => result.current.removeExercise('local-1'));
    expect(result.current.exercises).toEqual([]);
  });

  it("fills in a split day's plan, each exercise with its planned sets, and swaps it for another day's", () => {
    const planned = (exerciseId: string, targetSets: number) => ({
      id: `plan-${exerciseId}`,
      exerciseId,
      exerciseName: exerciseId,
      muscleGroup: 'back' as const,
      movementType: 'bilateral' as const,
      measurementType: 'weight_reps' as const,
      position: 1,
      targetSets,
    });
    const { result } = renderHook(() => usePastWorkoutDraft());

    act(() => result.current.addExercise(bench));
    act(() => result.current.applyDayPlan('pull', [planned('row', 3), planned('bench', 2)]));
    // Bench was on the page already; the row comes in with three blank sets.
    expect(result.current.exercises.map((ex) => [ex.exerciseId, ex.fromDayId])).toEqual([
      ['bench', undefined],
      ['row', 'pull'],
    ]);
    expect(result.current.exercises[1].sets.map((s) => s.setIndex)).toEqual([1, 2, 3]);

    // A typed-in exercise of the day stays when another day is picked; an untouched one goes.
    act(() => result.current.applyDayPlan('legs', [planned('squat', 0)]));
    expect(result.current.exercises.map((ex) => ex.exerciseId)).toEqual(['bench', 'squat']);
    // At least one set, whatever the plan says.
    expect(result.current.exercises[1].sets).toHaveLength(1);
    const squat = result.current.exercises[1];
    act(() =>
      result.current.fillSet(squat.localId, squat.sets[0].localId, { weight: '100', reps: '5' }),
    );
    expect(result.current.exercises[1].sets[0]).toMatchObject({ weight: '100', reps: '5' });
    act(() => result.current.applyDayPlan(null, []));
    expect(result.current.exercises.map((ex) => ex.exerciseId)).toEqual(['bench', 'squat']);
  });

  it('treats an exercise as untouched only while nothing is typed or marked', () => {
    const exercise = (sets: PastDraftSet[]): PastDraftExercise => ({
      localId: 'e',
      id: null,
      exerciseId: 'x',
      exerciseName: 'X',
      muscleGroup: 'back',
      movementType: 'bilateral',
      measurementType: 'weight_reps',
      sets,
    });
    expect(untouched(exercise([draftSet(1), draftSet(2)]))).toBe(true);
    expect(untouched(exercise([draftSet(1, { reps: '8' })]))).toBe(false);
    expect(untouched(exercise([draftSet(1, { isWarmup: true })]))).toBe(false);
  });

  it('gives a unilateral exercise a left and a right side per set, removed together', () => {
    const { result } = renderHook(() => usePastWorkoutDraft());

    act(() => result.current.addExercise({ ...bench, movementType: 'unilateral' }));
    expect(result.current.exercises[0].sets.map((s) => s.side)).toEqual(['left', 'right']);

    act(() => result.current.removeUnilateralSet(result.current.exercises[0], 1));
    expect(result.current.exercises[0].sets).toEqual([]);
  });

  it('marks a set a warm-up and back with a tap, both sides of a unilateral set together', () => {
    const { result } = renderHook(() => usePastWorkoutDraft());
    act(() => result.current.addExercise({ ...bench, movementType: 'unilateral' }));

    act(() => result.current.toggleWarmup('local-1', 1));
    expect(result.current.exercises[0].sets.map((s) => s.isWarmup)).toEqual([true, true]);
    act(() => result.current.toggleWarmup('local-1', 1));
    expect(result.current.exercises[0].sets.map((s) => s.isWarmup)).toEqual([false, false]);
  });

  it('adds drop sets under the last set filled in, before a set waiting empty, and removes them with their set', () => {
    const { result } = renderHook(() => usePastWorkoutDraft());
    act(() => result.current.addExercise(bench));
    act(() => result.current.addSet(result.current.exercises[0]));
    const shape = () =>
      result.current.exercises[0].sets.map((s) => `${s.setIndex}${s.isDrop ? 'D' : ''}`);

    // Nothing filled in yet: there's no set to drop from.
    act(() => result.current.addDropSet(result.current.exercises[0]));
    expect(shape()).toEqual(['1', '2']);

    act(() => result.current.changeSet('local-1', 'local-2', 'weight', '100'));
    act(() => result.current.changeSet('local-1', 'local-2', 'reps', '8'));
    act(() => result.current.addDropSet(result.current.exercises[0]));
    // Under set 1, the empty set 2 moved down one.
    expect(shape()).toEqual(['1', '2D', '3']);
    // And again: drops stack, each under the last.
    act(() => result.current.addDropSet(result.current.exercises[0]));
    expect(shape()).toEqual(['1', '2D', '3D', '4']);

    act(() => result.current.removeSet(result.current.exercises[0], 'local-2'));
    expect(shape()).toEqual(['4']);
  });
});

describe('usePastWorkoutDate', () => {
  it("shows a saved workout's day and month, moves the month, and closes on a day picked", () => {
    const { result } = renderHook(() => usePastWorkoutDate());

    act(() => result.current.show(new Date(2026, 0, 15, 9)));
    expect([result.current.calendarYear, result.current.calendarMonth]).toEqual([2026, 1]);

    act(() => result.current.moveMonth(-1));
    expect([result.current.calendarYear, result.current.calendarMonth]).toEqual([2025, 12]);

    act(() => result.current.openPicker());
    expect(result.current.pickerOpen).toBe(true);
    act(() => result.current.pick('2025-12-24'));
    expect(result.current.pickerOpen).toBe(false);
    expect(result.current.date.getDate()).toBe(24);
    expect(result.current.date.getHours()).toBe(12);
  });
});
