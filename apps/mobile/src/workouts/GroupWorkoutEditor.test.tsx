import { Alert, StyleSheet } from 'react-native';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import {
  addExerciseToWorkout,
  createSet,
  deleteSet,
  fetchNextExerciseOrderIndex,
  fetchPreviousPerformance,
  fetchWorkoutDetail,
  moveSets,
  removeExerciseFromWorkout,
  updateSet,
  type SetRecord,
  type WorkoutDetail,
} from './workoutQueries';
import { GroupWorkoutEditor, type LiveWorkoutFinish } from './GroupWorkoutEditor';
import { clearLiveWorkoutDraft } from './liveWorkoutDraft';
import { colors } from '../design/theme';

jest.mock('./workoutQueries', () => ({
  addExerciseToWorkout: jest.fn(),
  createSet: jest.fn(),
  deleteSet: jest.fn(async () => undefined),
  fetchNextExerciseOrderIndex: jest.fn(),
  fetchPreviousPerformance: jest.fn(async () => null),
  fetchWorkoutDetail: jest.fn(),
  moveSets: jest.fn(async () => undefined),
  removeExerciseFromWorkout: jest.fn(async () => undefined),
  updateSet: jest.fn(),
}));

jest.mock('./ExercisePickerModal', () => ({
  ExercisePickerModal: jest.fn(() => null),
}));

jest.mock('../screens/ExerciseFormScreen', () => ({
  ExerciseFormScreen: () => null,
}));

// The signed-in person's own records and settings, for their own tab.
jest.mock('../progress/AllTimeStatsProvider', () => ({
  useAllTimeStats: () => ({
    repPRs: [
      {
        exerciseId: 'squat',
        reps: 5,
        bestWeightKg: 120,
        achievedAt: '2026-09-02T12:00:00.000Z',
        sourceSetId: 'pr-1',
      },
    ],
    exerciseRecords: [],
    refetch: jest.fn(),
  }),
}));

jest.mock('../profile/ProfileProvider', () => ({
  useProfile: () => ({
    profile: {
      repRangeMin: 3,
      repRangeMax: 6,
      progressionCuesEnabled: true,
      trainingComfort: null,
    },
    updateProfile: jest.fn(),
  }),
}));

jest.mock('./exerciseSettingsQueries', () => ({
  fetchExerciseSettings: jest.fn(async () => new Map()),
  saveExerciseSetting: jest.fn(),
}));

jest.mock('../exercises/exerciseQueries', () => ({
  fetchAllExercises: jest.fn(async () => []),
}));

jest.mock('../progress/useProgressTheme', () => ({
  useProgressTheme: () => ({ weightUnit: 'kg', theme: { accent: '#3DDC97', onAccent: '#000000' } }),
}));

const mockFetch = fetchWorkoutDetail as jest.Mock;
const mockRemove = removeExerciseFromWorkout as jest.Mock;
const mockAdd = addExerciseToWorkout as jest.Mock;
const mockNextOrderIndex = fetchNextExerciseOrderIndex as jest.Mock;
const mockCreateSet = createSet as jest.Mock;
const mockFetchPrevious = fetchPreviousPerformance as jest.Mock;

// Exercises and sets a test adds through the editor, returned by the next load of their workout.
let addedExercises: Record<string, WorkoutDetail['exercises']> = {};
let addedSets: Record<string, SetRecord[]> = {};

function loadWorkout(workoutId: string): WorkoutDetail {
  const base = workoutId === 'w-me' ? workoutFor('w-me', 100, 5) : workoutFor('w-sam', 60, 8);
  const exercises = [...base.exercises, ...(addedExercises[workoutId] ?? [])].map((exercise) => ({
    ...exercise,
    sets: [...exercise.sets, ...(addedSets[exercise.id] ?? [])],
  }));
  return { ...base, exercises };
}

/** One person's workout: the shared squat, with their own weight and reps on its set. */
function workoutFor(workoutId: string, weightKg: number, reps: number): WorkoutDetail {
  return {
    id: workoutId,
    name: 'Leg Day',
    performedAt: '2026-10-06T09:00:00.000Z',
    completedAt: null,
    exercises: [
      {
        id: `${workoutId}-we-1`,
        exerciseId: 'squat',
        exerciseName: 'Back Squat',
        photoUrl: null,
        muscleGroup: 'legs',
        movementType: 'bilateral',
        loggingStyle: 'weight_reps',
        orderIndex: 1,
        sets: [
          {
            id: `${workoutId}-set-1`,
            workoutExerciseId: `${workoutId}-we-1`,
            setIndex: 1,
            side: 'none',
            weightKg,
            reps,
            completedAt: null,
          },
        ],
      },
    ],
  } as unknown as WorkoutDetail;
}

const members = [
  { userId: 'me', displayName: 'Harbir Bains', workoutId: 'w-me' },
  { userId: 'sam', displayName: 'Sam Lifts', workoutId: 'w-sam' },
];

beforeEach(async () => {
  // What a test typed is kept on the device for each workout; each test starts clean.
  await Promise.all(members.map((member) => clearLiveWorkoutDraft(member.workoutId)));
  addedExercises = {};
  addedSets = {};
  mockFetch.mockReset().mockImplementation(async (workoutId: string) => loadWorkout(workoutId));
  mockRemove.mockClear();
  mockAdd.mockReset().mockResolvedValue('we-new');
  mockNextOrderIndex.mockReset().mockResolvedValue(7);
  mockCreateSet
    .mockReset()
    .mockImplementation(
      async (
        workoutExerciseId: string,
        setIndex: number,
        side?: 'left' | 'right',
        options?: { isDrop?: boolean },
      ) => {
        const set: SetRecord = {
          id: `${workoutExerciseId}-set-${setIndex}${side ? `-${side}` : ''}`,
          setIndex,
          side: side ?? null,
          weightKg: null,
          reps: null,
          completedAt: null,
          ...(options?.isDrop ? { isDrop: true } : {}),
        };
        addedSets[workoutExerciseId] = [...(addedSets[workoutExerciseId] ?? []), set];
        return set;
      },
    );
  mockFetchPrevious.mockReset().mockResolvedValue(null);
});

function renderEditor(options: { warmupsAndDrops?: boolean } = {}) {
  return render(
    <GroupWorkoutEditor
      members={members}
      startedAt="2026-10-06T09:00:00.000Z"
      userId="me"
      accentColor="#3DDC97"
      onAccentColor="#000000"
      warmupsAndDrops={options.warmupsAndDrops}
      testID="group-workout"
    />,
  );
}

describe('GroupWorkoutEditor', () => {
  it("shows your own range and all-time best on your tab only -- never someone else's", async () => {
    mockFetchPrevious.mockImplementation(async (userId: string) => ({
      performedAt: '2026-10-01T09:00:00.000Z',
      sets: [
        {
          id: `prev-${userId}`,
          setIndex: 1,
          side: null,
          weightKg: userId === 'me' ? 100 : 60,
          reps: 5,
          completedAt: '2026-10-01T09:30:00.000Z',
        },
      ],
    }));
    renderEditor();

    expect(await screen.findByTestId('group-workout-rep-range')).toHaveTextContent(
      /Your rep range 3–6/,
    );
    expect(screen.getByTestId('group-workout-exercise-squat-best')).toHaveTextContent(
      /All-time best.*120 kg × 5/,
    );
    // 5 reps is short of 6: no message on last time.
    await screen.findByTestId('group-workout-exercise-squat-previous-session');
    expect(screen.queryByTestId('group-workout-exercise-squat-progression-cue')).toBeNull();
    fireEvent.press(screen.getByTestId('group-workout-exercise-squat-menu'));
    expect(screen.getByTestId('group-workout-exercise-squat-range')).toBeTruthy();

    fireEvent.press(screen.getByText('Sam'));

    // Sam's own last time still shows; nothing from your records or settings does.
    await screen.findByTestId('group-workout-exercise-squat-previous-session');
    expect(await screen.findByText('60×5')).toBeTruthy();
    expect(screen.queryByTestId('group-workout-rep-range')).toBeNull();
    expect(screen.queryByTestId('group-workout-exercise-squat-best')).toBeNull();
    expect(screen.queryByTestId('group-workout-exercise-squat-range')).toBeNull();
  });

  it('shows a tab for each person, with you first', async () => {
    renderEditor();

    expect(await screen.findByText('You')).toBeTruthy();
    expect(screen.getByText('Sam')).toBeTruthy();
  });

  it('shows the group exercise on every tab, but each tab shows its own sets', async () => {
    renderEditor();

    expect(await screen.findByDisplayValue('100')).toBeTruthy();
    expect(screen.queryByDisplayValue('60')).toBeNull();

    fireEvent.press(screen.getByText('Sam'));

    expect(await screen.findByDisplayValue('60')).toBeTruthy();
    expect(screen.queryByDisplayValue('100')).toBeNull();
    expect(screen.getByTestId('group-workout-exercise-squat')).toBeTruthy();
  });

  it("removing an exercise removes it from every person's workout", async () => {
    renderEditor();

    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    fireEvent.press(await screen.findByTestId('group-workout-exercise-squat-menu'));
    fireEvent.press(screen.getByTestId('group-workout-exercise-squat-remove'));
    // Confirm the removal in the alert: the second button is "Remove".
    const buttons = alertSpy.mock.calls[0][2] ?? [];
    buttons[1].onPress?.();
    alertSpy.mockRestore();

    await waitFor(() => expect(mockRemove).toHaveBeenCalledTimes(2));
    expect(mockRemove).toHaveBeenCalledWith('w-me-we-1');
    expect(mockRemove).toHaveBeenCalledWith('w-sam-we-1');
  });

  it('lets anyone create a custom exercise, from the editor', async () => {
    renderEditor();

    expect(await screen.findByTestId('group-workout-create-custom')).toBeTruthy();
  });

  it("fills the Create Custom Exercise modal with the warm background -- it's a native Modal, so Screen's own transparent root has nothing behind it otherwise", async () => {
    renderEditor();

    fireEvent.press(await screen.findByTestId('group-workout-create-custom'));

    const modal = StyleSheet.flatten(
      screen.getByTestId('group-workout-create-custom-modal').props.style,
    );
    expect(modal.backgroundColor).toBe(colors.background);
  });

  it("adds a picked exercise to every person's workout, at the order index the workout has never used", async () => {
    // A removed exercise still holds its order index, so the right next one can be far
    // ahead of what the currently visible exercises alone would suggest.
    mockNextOrderIndex.mockResolvedValue(7);
    renderEditor();
    await screen.findByTestId('group-workout-exercise-squat');

    const { ExercisePickerModal } = jest.requireMock('./ExercisePickerModal') as {
      ExercisePickerModal: jest.Mock;
    };
    const onSelect = ExercisePickerModal.mock.calls.at(-1)?.[0].onSelect as (
      exercise: unknown,
    ) => void;
    await act(async () => {
      onSelect({
        id: 'ex-lat-pulldown',
        name: 'Lat Pulldown',
        muscleGroup: 'back',
        movementType: 'bilateral',
        photoUrl: null,
        isActive: true,
        createdBy: null,
      });
    });

    await waitFor(() => expect(mockAdd).toHaveBeenCalledWith('w-me', 'ex-lat-pulldown', 7));
    expect(mockAdd).toHaveBeenCalledWith('w-sam', 'ex-lat-pulldown', 7);
  });

  it('starts a new set empty, never from the set before it', async () => {
    renderEditor();
    await screen.findByDisplayValue('100');

    fireEvent.press(screen.getByTestId('group-workout-exercise-squat-add-set'));

    const weight = await screen.findByTestId(
      'group-workout-exercise-squat-set-w-me-we-1-set-2-weight',
    );
    expect(weight.props.value).toBe('');
    expect(
      screen.getByTestId('group-workout-exercise-squat-set-w-me-we-1-set-2-reps').props.value,
    ).toBe('');
  });

  it("starts each person's first set of a new exercise empty, whatever their last session", async () => {
    mockAdd.mockImplementation(
      async (workoutId: string, exerciseId: string, orderIndex: number) => {
        const id = `${workoutId}-we-lat`;
        addedExercises[workoutId] = [
          {
            id,
            exerciseId,
            exerciseName: 'Lat Pulldown',
            photoUrl: null,
            muscleGroup: 'back',
            movementType: 'bilateral',
            loggingStyle: null,
            orderIndex,
            sets: [],
          },
        ];
        return id;
      },
    );
    mockFetchPrevious.mockImplementation(async (userId: string, exerciseId: string) =>
      exerciseId === 'ex-lat-pulldown'
        ? {
            performedAt: '2026-10-01T09:00:00.000Z',
            sets: [
              {
                id: `${userId}-last-1`,
                setIndex: 1,
                side: null,
                weightKg: userId === 'me' ? 50 : 40,
                reps: userId === 'me' ? 10 : 12,
                completedAt: '2026-10-01T09:30:00.000Z',
              },
            ],
          }
        : null,
    );
    renderEditor();
    await screen.findByTestId('group-workout-exercise-squat');

    const { ExercisePickerModal } = jest.requireMock('./ExercisePickerModal') as {
      ExercisePickerModal: jest.Mock;
    };
    const onSelect = ExercisePickerModal.mock.calls.at(-1)?.[0].onSelect as (
      exercise: unknown,
    ) => void;
    await act(async () => {
      onSelect({
        id: 'ex-lat-pulldown',
        name: 'Lat Pulldown',
        muscleGroup: 'back',
        movementType: 'bilateral',
        photoUrl: null,
        isActive: true,
        createdBy: null,
      });
    });

    const mine = await screen.findByTestId(
      'group-workout-exercise-ex-lat-pulldown-set-w-me-we-lat-set-1-weight',
    );
    expect(mine.props.value).toBe('');
    expect(
      screen.getByTestId('group-workout-exercise-ex-lat-pulldown-set-w-me-we-lat-set-1-reps').props
        .value,
    ).toBe('');

    fireEvent.press(screen.getByText('Sam'));

    const sams = await screen.findByTestId(
      'group-workout-exercise-ex-lat-pulldown-set-w-sam-we-lat-set-1-weight',
    );
    expect(sams.props.value).toBe('');
    expect(
      screen.getByTestId('group-workout-exercise-ex-lat-pulldown-set-w-sam-we-lat-set-1-reps').props
        .value,
    ).toBe('');
  });
});

describe('GroupWorkoutEditor -- sets save as they are typed', () => {
  it("saves a person's set as it is typed, with no check to tap", async () => {
    jest
      .mocked(updateSet)
      .mockReset()
      .mockImplementation(async (setId, updates) => ({
        id: setId,
        setIndex: 1,
        side: null,
        weightKg: null,
        reps: null,
        completedAt: null,
        ...updates,
      }));
    renderEditor();
    const weight = await screen.findByDisplayValue('100');

    expect(screen.queryByTestId(/-complete$/)).toBeNull();
    fireEvent.changeText(weight, '105');

    await waitFor(() =>
      expect(updateSet).toHaveBeenCalledWith(
        'w-me-set-1',
        expect.objectContaining({ weightKg: 105, completedAt: expect.any(String) }),
      ),
    );
  });

  it("asks about sets left empty before the screen's Finish goes on", async () => {
    const finish: { current: LiveWorkoutFinish | null } = { current: null };
    const alert = jest.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons) => {
      buttons?.find((button) => button.text === 'Fill In')?.onPress?.();
    });
    render(
      <GroupWorkoutEditor
        members={members}
        finishRef={finish}
        startedAt="2026-10-06T09:00:00.000Z"
        userId="me"
        accentColor="#3DDC97"
        onAccentColor="#000000"
        testID="group-workout"
      />,
    );
    await screen.findByDisplayValue('100');
    const weight = screen.getByDisplayValue('100');
    fireEvent.changeText(weight, '');

    let ready: boolean | undefined;
    await act(async () => {
      ready = await finish.current!.readyToFinish();
    });

    expect(alert).toHaveBeenCalledWith(
      'A set is missing a value',
      expect.any(String),
      expect.any(Array),
      expect.anything(),
    );
    expect(ready).toBe(false);
    alert.mockRestore();
  });
});

describe('GroupWorkoutEditor -- removing a set, and muscle tabs', () => {
  it("removes one of the shown person's sets, asking first when it holds anything", async () => {
    renderEditor();
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);

    fireEvent.press(
      await screen.findByTestId('group-workout-exercise-squat-set-w-me-set-1-remove'),
    );
    expect(alertSpy).toHaveBeenCalledWith(
      'Remove set 1?',
      expect.stringMatching(/only set of Back Squat/),
      expect.any(Array),
    );
    const buttons = alertSpy.mock.calls[0][2] ?? [];
    await act(async () => {
      buttons.find((button) => button.text === 'Remove Set')?.onPress?.();
    });
    alertSpy.mockRestore();

    expect(deleteSet).toHaveBeenCalledWith('w-me-set-1');
    await waitFor(() =>
      expect(screen.queryByTestId('group-workout-exercise-squat-set-w-me-set-1')).toBeNull(),
    );
    // Only the shown person's: Sam's set is still there.
    expect(deleteSet).toHaveBeenCalledTimes(1);
  });

  it('removes an empty set straight away', async () => {
    renderEditor();
    await screen.findByTestId('group-workout-exercise-squat');
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);

    await act(async () => {
      fireEvent.press(screen.getByTestId('group-workout-exercise-squat-add-set'));
    });
    fireEvent.press(
      await screen.findByTestId('group-workout-exercise-squat-set-w-me-we-1-set-2-remove'),
    );

    await waitFor(() => expect(deleteSet).toHaveBeenCalledWith('w-me-we-1-set-2'));
    expect(alertSpy).not.toHaveBeenCalled();
    alertSpy.mockRestore();
  });

  it('filters the exercises by the muscle groups the group has trained so far', async () => {
    const curl = (workoutId: string) => ({
      id: `${workoutId}-we-curl`,
      exerciseId: 'curl',
      exerciseName: 'Dumbbell Curl',
      photoUrl: null,
      muscleGroup: 'biceps',
      movementType: 'bilateral',
      loggingStyle: 'weight_reps',
      orderIndex: 2,
      sets: [],
    });
    addedExercises = {
      'w-me': [curl('w-me')] as unknown as WorkoutDetail['exercises'],
      'w-sam': [curl('w-sam')] as unknown as WorkoutDetail['exercises'],
    };
    renderEditor();

    fireEvent.press(await screen.findByTestId('group-workout-muscle-tabs-biceps'));

    expect(screen.getByTestId('group-workout-exercise-curl')).toBeTruthy();
    expect(screen.queryByTestId('group-workout-exercise-squat')).toBeNull();
    fireEvent.press(screen.getByTestId('group-workout-muscle-tabs-all'));
    expect(screen.getByTestId('group-workout-exercise-squat')).toBeTruthy();
  });
});

describe('GroupWorkoutEditor -- warm-ups and drop sets', () => {
  beforeEach(() => {
    jest
      .mocked(updateSet)
      .mockReset()
      .mockImplementation(async (setId, updates) => ({
        id: setId,
        setIndex: 1,
        side: null,
        weightKg: 100,
        reps: 5,
        completedAt: null,
        ...updates,
      }));
    jest.mocked(moveSets).mockClear();
    jest.mocked(deleteSet).mockClear();
  });

  it("marks a set a warm-up from its number -- on anyone's tab, for that person's set", async () => {
    renderEditor({ warmupsAndDrops: true });

    fireEvent.press(
      await screen.findByTestId('group-workout-exercise-squat-set-w-me-set-1-number'),
    );
    expect(updateSet).toHaveBeenCalledWith('w-me-set-1', { isWarmup: true });
    expect(
      screen.getByTestId('group-workout-exercise-squat-set-w-me-set-1-number'),
    ).toHaveTextContent('W');

    // Sam's tab: Sam's own set.
    fireEvent.press(screen.getByTestId('group-workout-tabs-sam'));
    fireEvent.press(
      await screen.findByTestId('group-workout-exercise-squat-set-w-sam-set-1-number'),
    );
    expect(updateSet).toHaveBeenCalledWith('w-sam-set-1', { isWarmup: true });
  });

  it('puts the mark back when it does not save', async () => {
    jest.mocked(updateSet).mockRejectedValueOnce(new Error('No connection'));
    renderEditor({ warmupsAndDrops: true });

    fireEvent.press(
      await screen.findByTestId('group-workout-exercise-squat-set-w-me-set-1-number'),
    );

    expect(await screen.findByTestId('group-workout-error')).toHaveTextContent('No connection');
    expect(
      screen.getByTestId('group-workout-exercise-squat-set-w-me-set-1-number'),
    ).not.toHaveTextContent('W');
  });

  it('adds a drop set under the set filled in, for the person shown', async () => {
    renderEditor({ warmupsAndDrops: true });

    const dropSet = await screen.findByTestId('group-workout-exercise-squat-add-drop-set');
    await act(async () => {
      fireEvent.press(dropSet);
    });

    // Nothing waits below set 1, so nothing moves; the drop goes in at 2.
    expect(moveSets).toHaveBeenCalledWith([]);
    expect(mockCreateSet).toHaveBeenCalledWith('w-me-we-1', 2, undefined, { isDrop: true });
    expect(mockCreateSet).toHaveBeenCalledTimes(1);
    expect(
      await screen.findByTestId('group-workout-exercise-squat-set-w-me-we-1-set-2-drop'),
    ).toBeTruthy();
  });

  it('removes a working set with its drop sets, asking first', async () => {
    addedSets = {
      'w-me-we-1': [
        {
          id: 'w-me-drop',
          setIndex: 2,
          side: null,
          weightKg: 80,
          reps: 4,
          completedAt: '2026-10-06T09:10:00.000Z',
          isDrop: true,
        } as SetRecord,
      ],
    };
    renderEditor({ warmupsAndDrops: true });
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);

    fireEvent.press(
      await screen.findByTestId('group-workout-exercise-squat-set-w-me-set-1-remove'),
    );
    expect(alertSpy).toHaveBeenCalledWith(
      'Remove set 1 and its drop sets?',
      expect.stringMatching(/only set of Back Squat/),
      expect.any(Array),
    );
    const buttons = alertSpy.mock.calls[0][2] ?? [];
    await act(async () => {
      buttons.find((button) => button.text === 'Remove Set')?.onPress?.();
    });
    alertSpy.mockRestore();

    expect(deleteSet).toHaveBeenCalledWith('w-me-set-1');
    expect(deleteSet).toHaveBeenCalledWith('w-me-drop');
  });

  it("adds a drop set on someone else's tab -- to their workout, not yours", async () => {
    renderEditor({ warmupsAndDrops: true });
    await screen.findByTestId('group-workout-exercise-squat');

    fireEvent.press(screen.getByTestId('group-workout-tabs-sam'));
    const dropSet = await screen.findByTestId('group-workout-exercise-squat-add-drop-set');
    await act(async () => {
      fireEvent.press(dropSet);
    });

    expect(mockCreateSet).toHaveBeenCalledWith('w-sam-we-1', 2, undefined, { isDrop: true });
    expect(mockCreateSet).not.toHaveBeenCalledWith(
      'w-me-we-1',
      expect.anything(),
      expect.anything(),
      expect.anything(),
    );
    expect(
      await screen.findByTestId('group-workout-exercise-squat-set-w-sam-we-1-set-2-drop'),
    ).toHaveProp('accessibilityLabel', 'Drop set, set 1');
  });

  it('offers no Drop Set once the only set filled in is a warm-up', async () => {
    renderEditor({ warmupsAndDrops: true });
    expect(await screen.findByTestId('group-workout-exercise-squat-add-drop-set')).toBeTruthy();

    fireEvent.press(screen.getByTestId('group-workout-exercise-squat-set-w-me-set-1-number'));

    expect(screen.queryByTestId('group-workout-exercise-squat-add-drop-set')).toBeNull();
  });

  describe("a person's own unilateral exercise in the group", () => {
    // Everyone's workout has their own single-arm row: set 1 done on both sides, set 2 waiting.
    const singleArmRow = (workoutId: string, weightKg: number) =>
      ({
        id: `${workoutId}-we-row`,
        exerciseId: 'own-row',
        exerciseName: 'Single-Arm Cable Row',
        photoUrl: null,
        gym: 'Downtown',
        muscleGroup: 'back',
        movementType: 'unilateral',
        loggingStyle: 'alternating',
        measurementType: 'weight_reps',
        orderIndex: 2,
        sets: (['left', 'right'] as const).flatMap((side) => [
          {
            id: `${workoutId}-row-1-${side}`,
            setIndex: 1,
            side,
            weightKg,
            reps: 10,
            completedAt: '2026-10-06T09:05:00.000Z',
          },
          {
            id: `${workoutId}-row-2-${side}`,
            setIndex: 2,
            side,
            weightKg: null,
            reps: null,
            completedAt: null,
          },
        ]),
      }) as unknown as WorkoutDetail['exercises'][number];

    beforeEach(() => {
      addedExercises = {
        'w-me': [singleArmRow('w-me', 30)],
        'w-sam': [singleArmRow('w-sam', 20)],
      };
      jest.mocked(updateSet).mockClear();
      // Moving sets moves them in the workouts the next read returns.
      jest.mocked(moveSets).mockImplementation(async (moves) => {
        const sets = Object.values(addedExercises).flatMap((exercises) =>
          exercises.flatMap((exercise) => exercise.sets),
        );
        for (const move of moves) {
          const set = sets.find((candidate) => candidate.id === move.id);
          if (set) set.setIndex = move.setIndex;
        }
      });
    });

    afterEach(() => {
      jest.mocked(moveSets).mockReset().mockResolvedValue(undefined);
    });

    it("marks a set a warm-up on someone else's tab -- both of its sides", async () => {
      renderEditor({ warmupsAndDrops: true });
      await screen.findByTestId('group-workout-exercise-own-row');

      fireEvent.press(screen.getByTestId('group-workout-tabs-sam'));
      fireEvent.press(await screen.findByTestId('group-workout-exercise-own-row-set-1-number'));

      expect(updateSet).toHaveBeenCalledWith('w-sam-row-1-left', { isWarmup: true });
      expect(updateSet).toHaveBeenCalledWith('w-sam-row-1-right', { isWarmup: true });
      expect(updateSet).not.toHaveBeenCalledWith('w-me-row-1-left', expect.anything());
      expect(screen.getByTestId('group-workout-exercise-own-row-set-1-number')).toHaveTextContent(
        'W',
      );
    });

    it("adds a drop on someone else's tab -- both sides, their waiting set moving down first", async () => {
      renderEditor({ warmupsAndDrops: true });
      await screen.findByTestId('group-workout-exercise-own-row');

      fireEvent.press(screen.getByTestId('group-workout-tabs-sam'));
      const dropSet = await screen.findByTestId('group-workout-exercise-own-row-add-drop-set');
      await act(async () => {
        fireEvent.press(dropSet);
      });

      expect(moveSets).toHaveBeenCalledWith([
        { id: 'w-sam-row-2-left', setIndex: 3 },
        { id: 'w-sam-row-2-right', setIndex: 3 },
      ]);
      expect(mockCreateSet).toHaveBeenCalledWith('w-sam-we-row', 2, 'left', { isDrop: true });
      expect(mockCreateSet).toHaveBeenCalledWith('w-sam-we-row', 2, 'right', { isDrop: true });
      expect(mockCreateSet).toHaveBeenCalledTimes(2);
      expect(jest.mocked(moveSets).mock.invocationCallOrder[0]).toBeLessThan(
        mockCreateSet.mock.invocationCallOrder[0],
      );
      // Under Sam's set 1 with no number of its own; Sam's waiting set is still set 2.
      expect(await screen.findByTestId('group-workout-exercise-own-row-set-2-drop')).toHaveProp(
        'accessibilityLabel',
        'Drop set, set 1',
      );
      expect(screen.getByTestId('group-workout-exercise-own-row-set-3-number')).toHaveTextContent(
        '2',
      );
    });
  });

  it("offers neither without warmupsAndDrops -- a trainer's live session", async () => {
    renderEditor();
    await screen.findByTestId('group-workout-exercise-squat');

    expect(screen.queryByTestId('group-workout-exercise-squat-add-drop-set')).toBeNull();
    // The set's number is only a number: nothing to tap.
    expect(screen.queryByTestId('group-workout-exercise-squat-set-w-me-set-1-number')).toBeNull();
    expect(screen.getByTestId('group-workout-exercise-squat-set-w-me-set-1')).toHaveTextContent(
      /^1/,
    );
  });
});
