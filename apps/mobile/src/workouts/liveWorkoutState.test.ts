import type { CardioEntry } from '../cardio/cardioQueries';
import type { ExerciseRow } from '../exercises/exerciseQueries';
import {
  withAddedExercise,
  withCardio,
  withDropSet,
  withoutCardio,
  withoutExercise,
  withoutExerciseSets,
  withoutSets,
  withOrder,
  withSavedSet,
  withSetsAdded,
  withWarmup,
} from './liveWorkoutState';
import type { SetRecord, WorkoutDetail, WorkoutExerciseWithSets } from './workoutQueries';

const set = (id: string, setIndex: number, extra: Partial<SetRecord> = {}) =>
  ({ id, setIndex, side: null, completedAt: null, isWarmup: false, ...extra }) as SetRecord;

const exercise = (id: string, orderIndex: number, sets: SetRecord[]) =>
  ({ id, exerciseId: `ex-${id}`, orderIndex, sets }) as WorkoutExerciseWithSets;

const cardio = (id: string) => ({ id }) as CardioEntry;

function workout(): WorkoutDetail {
  return {
    id: 'w1',
    exercises: [exercise('a', 0, [set('a1', 1), set('a2', 2)]), exercise('b', 1, [set('b1', 1)])],
    cardio: [cardio('c1')],
  } as WorkoutDetail;
}

const setIds = (detail: WorkoutDetail, exerciseId: string) =>
  detail.exercises.find((ex) => ex.id === exerciseId)!.sets.map((s) => s.id);

describe('liveWorkoutState', () => {
  it('puts a saved set in place, leaving the other exercises as they were', () => {
    const before = workout();
    const saved = set('a2', 2, { completedAt: '2026-12-03T10:00:00Z' });
    const after = withSavedSet(before, saved);
    expect(after.exercises[0].sets[1]).toBe(saved);
    expect(after.exercises[1]).toBe(before.exercises[1]);
    expect(before.exercises[0].sets[1].completedAt).toBeNull();
  });

  it('adds sets to one exercise, and removes them from one or wherever they are', () => {
    expect(setIds(withSetsAdded(workout(), 'b', [set('b2', 2)]), 'b')).toEqual(['b1', 'b2']);
    expect(setIds(withoutExerciseSets(workout(), 'a', ['a1']), 'a')).toEqual(['a2']);
    const gone = withoutSets(workout(), ['a2', 'b1']);
    expect(setIds(gone, 'a')).toEqual(['a1']);
    expect(setIds(gone, 'b')).toEqual([]);
  });

  it('puts a drop set in its place, moving the sets after it down one', () => {
    const before = workout();
    const after = withDropSet(before, 'a', [{ id: 'a2', setIndex: 3 }], [set('drop', 2)]);
    expect(after.exercises[0].sets.map((s) => [s.id, s.setIndex])).toEqual([
      ['a1', 1],
      ['drop', 2],
      ['a2', 3],
    ]);
  });

  it('marks sets warm-ups and back', () => {
    const marked = withWarmup(workout(), 'a', new Set(['a1']), true);
    expect(marked.exercises[0].sets.map((s) => s.isWarmup)).toEqual([true, false]);
    expect(withWarmup(marked, 'a', new Set(['a1']), false).exercises[0].sets[0].isWarmup).toBe(
      false,
    );
  });

  it('adds an exercise from the library at the end, and removes one', () => {
    const row = {
      id: 'lib-1',
      name: 'Dumbbell Curl',
      muscleGroup: 'biceps',
      movementType: 'bilateral',
      loggingStyle: null,
      measurementType: 'weight_reps',
      photoUrl: null,
      isActive: true,
      createdBy: null,
    } as ExerciseRow;
    const added = withAddedExercise(workout(), row, {
      id: 'c',
      orderIndex: 2,
      sets: [set('c1', 1)],
    });
    expect(added.exercises[2]).toMatchObject({
      id: 'c',
      exerciseId: 'lib-1',
      exerciseName: 'Dumbbell Curl',
      gym: null,
      grip: null,
      attachment: null,
      orderIndex: 2,
    });
    expect(withoutExercise(added, 'a').exercises.map((ex) => ex.id)).toEqual(['b', 'c']);
  });

  it('gives exercises new places, in order', () => {
    const reordered = withOrder(
      workout(),
      new Map([
        ['a', 1],
        ['b', 0],
      ]),
    );
    expect(reordered.exercises.map((ex) => [ex.id, ex.orderIndex])).toEqual([
      ['b', 0],
      ['a', 1],
    ]);
  });

  it('adds, changes and removes cardio', () => {
    const changed = { id: 'c1', durationSeconds: 600 } as CardioEntry;
    expect(withCardio(workout(), changed, true).cardio).toEqual([changed]);
    expect(withCardio(workout(), cardio('c2'), false).cardio?.map((c) => c.id)).toEqual([
      'c1',
      'c2',
    ]);
    expect(withoutCardio(workout(), 'c1').cardio).toEqual([]);
    expect(withCardio({ ...workout(), cardio: undefined }, cardio('c2'), false).cardio).toEqual([
      cardio('c2'),
    ]);
  });
});
