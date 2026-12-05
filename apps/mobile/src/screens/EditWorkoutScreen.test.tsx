import { chooseInNextMenu } from '../testUtils/itemMenu';
import type { PropsWithChildren } from 'react';
import { Alert } from 'react-native';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { useAuth } from '../auth/AuthProvider';
import { toLocalDateKey } from '../design/calendarGrid';
import { fetchAllExercises } from '../exercises/exerciseQueries';
import { ProfileProvider } from '../profile/ProfileProvider';
import { AllTimeStatsProvider } from '../progress/AllTimeStatsProvider';
import { fetchAllCompletedWorkouts } from '../progress/progressStatsQueries';
import { fetchAllExerciseHistory } from '../workouts/allExerciseHistoryQueries';
import { useDiscardDraftGuard } from '../workouts/useDiscardDraftGuard';
import { fetchAllOneRepMaxes, fetchAllRepPRs } from '../workouts/prSummaryQueries';
import {
  addExerciseToWorkout,
  createCompletedSets,
  deleteSet,
  deleteWorkout,
  fetchWorkoutDetail,
  moveSets,
  removeExerciseFromWorkout,
  updateSet,
  updateWorkout,
  fetchNextExerciseOrderIndex,
  fetchPreviousPerformance,
  reorderExercises,
} from '../workouts/workoutQueries';
import { addCardio, deleteCardio, updateCardio } from '../cardio/cardioQueries';
import { EditWorkoutScreen } from './EditWorkoutScreen';
import { fetchMyProfile } from '../profile/profileQueries';

// Derived from the real clock (same convention as LogPastWorkoutScreen.test.tsx
// and WorkoutHistoryScreen.test.tsx) so this never rots into a flaky
// date-dependent test as time passes. A week ago rather than "day 5 of this
// month" -- the latter can land AFTER today early in a month and trip the
// screen's own "pick a date that's already happened" guard.
const today = new Date();
const CURRENT_YEAR = today.getFullYear();
const CURRENT_MONTH = today.getMonth() + 1;
const aWeekAgo = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 7, 12, 0, 0);
const FIXTURE_PERFORMED_AT = aWeekAgo.toISOString();

function TestProviders({ children }: PropsWithChildren) {
  return (
    <ProfileProvider>
      <AllTimeStatsProvider>{children}</AllTimeStatsProvider>
    </ProfileProvider>
  );
}

jest.mock('../workouts/useDiscardDraftGuard', () => ({
  useDiscardDraftGuard: jest.fn(),
}));

jest.mock('../auth/AuthProvider', () => ({
  useAuth: jest.fn(),
}));

jest.mock('../lib/api', () => ({
  updateMyProfile: jest.fn(),
  createExercise: jest.fn(),
  updateExercise: jest.fn(),
  createEquipmentProfile: jest.fn(),
}));

jest.mock('../profile/profileQueries', () => ({
  fetchMyProfile: jest.fn(),
}));

jest.mock('../lib/equipmentPhotoUpload', () => ({
  uploadEquipmentPhoto: jest.fn(),
}));

jest.mock('../exercises/exerciseQueries', () => ({
  fetchAllExercises: jest.fn(),
  invalidateExerciseCache: jest.fn(),
  fetchExerciseSourceCounts: jest.fn().mockResolvedValue({ all: 0, builtin: 0, mine: 0 }),
}));

jest.mock('../progress/progressStatsQueries', () => ({
  fetchAllCompletedWorkouts: jest.fn(),
  // A workout with cardio's total time: none unless a test says.
  fetchWorkoutCardioTimes: jest.fn(async () => new Map()),
}));

jest.mock('../workouts/allExerciseHistoryQueries', () => ({
  fetchAllExerciseHistory: jest.fn(),
}));

jest.mock('../workouts/prSummaryQueries', () => ({
  fetchAllExerciseRecords: jest.fn().mockResolvedValue([]),
  fetchAllRepPRs: jest.fn(),
  fetchAllOneRepMaxes: jest.fn(),
}));

jest.mock('../cardio/cardioQueries', () => ({
  addCardio: jest.fn(),
  updateCardio: jest.fn(),
  deleteCardio: jest.fn(),
  fetchRecentCardio: jest.fn().mockResolvedValue([]),
}));

jest.mock('../workouts/workoutQueries', () => ({
  fetchWorkoutDetail: jest.fn(),
  fetchNextExerciseOrderIndex: jest.fn(),
  updateWorkout: jest.fn(),
  addExerciseToWorkout: jest.fn(),
  removeExerciseFromWorkout: jest.fn(),
  createCompletedSets: jest.fn(),
  updateSet: jest.fn(),
  deleteSet: jest.fn(),
  deleteWorkout: jest.fn(),
  moveSets: jest.fn(),
  reorderExercises: jest.fn(async () => undefined),
  fetchPreviousPerformance: jest.fn(async () => null),
}));

const mockUseAuth = useAuth as jest.Mock;
const mockFetchMyProfile = fetchMyProfile as jest.Mock;
const mockFetchExercises = fetchAllExercises as jest.Mock;
const mockFetchAllCompletedWorkouts = fetchAllCompletedWorkouts as jest.Mock;
const mockFetchAllExerciseHistory = fetchAllExerciseHistory as jest.Mock;
const mockFetchAllRepPRs = fetchAllRepPRs as jest.Mock;
const mockFetchAllOneRepMaxes = fetchAllOneRepMaxes as jest.Mock;
const mockFetchWorkoutDetail = fetchWorkoutDetail as jest.Mock;
const mockUpdateWorkout = updateWorkout as jest.Mock;

/** Whether the page asks before it's left, as of its last render (useDiscardDraftGuard). */
function asksBeforeLeaving(): boolean {
  return jest.mocked(useDiscardDraftGuard).mock.calls.at(-1)![1];
}

const mockAddExerciseToWorkout = addExerciseToWorkout as jest.Mock;
const mockFetchNextExerciseOrderIndex = fetchNextExerciseOrderIndex as jest.Mock;
const mockRemoveExerciseFromWorkout = removeExerciseFromWorkout as jest.Mock;
const mockCreateCompletedSets = createCompletedSets as jest.Mock;
const mockUpdateSet = updateSet as jest.Mock;
const mockDeleteSet = deleteSet as jest.Mock;
const mockMoveSets = moveSets as jest.Mock;
const mockFetchPrevious = fetchPreviousPerformance as jest.Mock;
const mockReorderExercises = reorderExercises as jest.Mock;

const mockGoBack = jest.fn();
const mockReplace = jest.fn();
const mockPop = jest.fn();
// Opened from the workout's own page, as it always is.
const mockGetState = jest.fn(() => ({
  routes: [{ name: 'WorkoutHistory' }, { name: 'WorkoutDetail' }, { name: 'EditWorkout' }],
}));
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const navigation: any = {
  goBack: mockGoBack,
  replace: mockReplace,
  pop: mockPop,
  getState: mockGetState,
};
const route = { params: { workoutId: 'w1' } } as never;

function renderScreen() {
  return render(<EditWorkoutScreen navigation={navigation} route={route} />, {
    wrapper: TestProviders,
  });
}

const baseWorkout = {
  id: 'w1',
  name: 'Leg Day',
  performedAt: FIXTURE_PERFORMED_AT,
  completedAt: FIXTURE_PERFORMED_AT,
  workoutSplitDayId: null,
  exercises: [
    {
      id: 'we1',
      exerciseId: 'ex-squat',
      exerciseName: 'Barbell Back Squat',
      muscleGroup: 'quadriceps' as const,
      movementType: 'bilateral' as const,
      loggingStyle: null,
      orderIndex: 1,
      sets: [{ id: 's1', setIndex: 1, weightKg: 100, reps: 5, completedAt: FIXTURE_PERFORMED_AT }],
    },
  ],
};

beforeEach(() => {
  mockUseAuth.mockReturnValue({
    user: { id: 'user-1' },
    session: { access_token: 'token-123' },
  });
  mockFetchMyProfile.mockReset().mockResolvedValue({
    id: 'user-1',
    email: 'a@example.com',
    role: 'user',
    displayName: null,
    username: null,
    weightUnit: 'kg',
    workoutAccentColor: null,
    nutritionAccentColor: null,
    activeWorkoutSplitId: null,
  });
  mockFetchExercises.mockReset().mockResolvedValue([]);
  mockFetchAllCompletedWorkouts.mockReset().mockResolvedValue([]);
  mockFetchAllExerciseHistory.mockReset().mockResolvedValue([]);
  mockFetchAllRepPRs.mockReset().mockResolvedValue([]);
  mockFetchAllOneRepMaxes.mockReset().mockResolvedValue([]);
  mockFetchWorkoutDetail.mockReset().mockResolvedValue(baseWorkout);
  mockUpdateWorkout.mockReset().mockResolvedValue(undefined);
  mockAddExerciseToWorkout.mockReset().mockResolvedValue('we2');
  mockFetchNextExerciseOrderIndex.mockReset().mockResolvedValue(2);
  mockRemoveExerciseFromWorkout.mockReset().mockResolvedValue(undefined);
  mockCreateCompletedSets.mockReset().mockResolvedValue(undefined);
  mockUpdateSet
    .mockReset()
    .mockImplementation(async (setId: string, updates: Record<string, unknown>) => ({
      id: setId,
      setIndex: 1,
      side: null,
      ...updates,
    }));
  mockDeleteSet.mockReset().mockResolvedValue(undefined);
  mockMoveSets.mockReset().mockResolvedValue(undefined);
  mockGoBack.mockClear();
  mockReplace.mockClear();
});

const EX = 'edit-workout-exercise-local-1';

describe('EditWorkoutScreen -- loading existing data', () => {
  it('asks before it is left only once something has been changed, and never while saving', async () => {
    renderScreen();
    await screen.findByTestId(EX);
    expect(asksBeforeLeaving()).toBe(false);

    fireEvent.changeText(screen.getByTestId(`${EX}-set-1-reps`), '6');
    expect(asksBeforeLeaving()).toBe(true);
    expect(jest.mocked(useDiscardDraftGuard).mock.calls.at(-1)![2]).toEqual({
      title: 'Discard your changes?',
      message: "Your edits to this workout haven't been saved.",
    });

    // Put back as it was, there's nothing to lose.
    fireEvent.changeText(screen.getByTestId(`${EX}-set-1-reps`), '5');
    expect(asksBeforeLeaving()).toBe(false);

    fireEvent.changeText(screen.getByTestId('edit-workout-name'), 'Leg Day 2');
    mockUpdateWorkout.mockReturnValue(new Promise(() => undefined));
    fireEvent.press(screen.getByTestId('edit-workout-save'));
    await waitFor(() => expect(mockUpdateWorkout).toHaveBeenCalled());
    expect(asksBeforeLeaving()).toBe(false);
  });

  it('seeds the name, date and existing sets from the real workout', async () => {
    renderScreen();

    expect(await screen.findByTestId('edit-workout-name')).toHaveProp('value', 'Leg Day');
    const block = await screen.findByTestId(EX);
    expect(within(block).getByText('Barbell Back Squat')).toBeTruthy();
    expect(screen.getByTestId(`${EX}-set-1-weight`)).toHaveProp('value', '100');
    expect(screen.getByTestId(`${EX}-set-1-reps`)).toHaveProp('value', '5');
  });

  it('shows a load error instead of the form when the fetch fails', async () => {
    mockFetchWorkoutDetail.mockReset().mockRejectedValue(new Error('network down'));
    renderScreen();

    expect(await screen.findByTestId('edit-workout-load-error')).toHaveTextContent('network down');
    expect(screen.queryByTestId('edit-workout-name')).toBeNull();
  });
});

describe('EditWorkoutScreen -- saving changes', () => {
  it('blocks saving with an empty name', async () => {
    renderScreen();
    await screen.findByTestId(EX);
    fireEvent.changeText(screen.getByTestId('edit-workout-name'), '');

    fireEvent.press(screen.getByTestId('edit-workout-save'));

    expect(await screen.findByTestId('edit-workout-error')).toHaveTextContent(
      'Enter a name for this workout',
    );
    expect(mockUpdateWorkout).not.toHaveBeenCalled();
  });

  it('rejects a future date instead of saving', async () => {
    // The calendar opens on the loaded workout's own month (aWeekAgo's month,
    // which can be last month early in a new month) -- press "next month"
    // however many times it takes to land one month past the REAL current
    // month, which is always in the future relative to the real clock.
    const monthsFromFixtureToOneLate =
      (CURRENT_YEAR - aWeekAgo.getFullYear()) * 12 +
      (CURRENT_MONTH - (aWeekAgo.getMonth() + 1)) +
      1;
    const futureDate = new Date(CURRENT_YEAR, CURRENT_MONTH, 15);
    renderScreen();
    await screen.findByTestId(EX);

    fireEvent.press(screen.getByTestId('edit-workout-date'));
    for (let i = 0; i < monthsFromFixtureToOneLate; i++) {
      fireEvent.press(await screen.findByTestId('calendar-next-month'));
    }
    fireEvent.press(await screen.findByTestId(`calendar-day-${toLocalDateKey(futureDate)}`));

    fireEvent.press(screen.getByTestId('edit-workout-save'));

    expect(await screen.findByTestId('edit-workout-error')).toHaveTextContent(
      "Pick a date that's already happened",
    );
    expect(mockUpdateWorkout).not.toHaveBeenCalled();
  });

  it("goes back to a client's workout as the client's, when their trainer saves it", async () => {
    render(
      <EditWorkoutScreen
        navigation={navigation}
        route={{ params: { workoutId: 'w1', clientId: 'jashan', clientName: 'Jashan' } } as never}
      />,
      { wrapper: TestProviders },
    );
    await screen.findByTestId(EX);

    fireEvent.press(screen.getByTestId('edit-workout-save'));

    await waitFor(() =>
      expect(mockReplace).toHaveBeenCalledWith('WorkoutDetail', {
        workoutId: 'w1',
        clientId: 'jashan',
        clientName: 'Jashan',
      }),
    );
  });

  it('does not touch the workout row at all when nothing changed', async () => {
    renderScreen();
    await screen.findByTestId(EX);

    fireEvent.press(screen.getByTestId('edit-workout-save'));

    await waitFor(() =>
      expect(mockReplace).toHaveBeenCalledWith('WorkoutDetail', { workoutId: 'w1' }),
    );
    expect(mockUpdateWorkout).not.toHaveBeenCalled();
    expect(mockUpdateSet).not.toHaveBeenCalled();
  });

  it('completes a set that was left un-ticked in the live workout when it is saved here', async () => {
    mockFetchWorkoutDetail.mockResolvedValue({
      ...baseWorkout,
      exercises: [
        {
          ...baseWorkout.exercises[0],
          sets: [{ id: 's1', setIndex: 1, weightKg: 100, reps: 5, completedAt: null }],
        },
      ],
    });
    renderScreen();
    await screen.findByTestId(EX);

    fireEvent.press(screen.getByTestId('edit-workout-save'));

    await waitFor(() =>
      expect(mockUpdateSet).toHaveBeenCalledWith('s1', {
        weightKg: 100,
        reps: 5,
        durationSeconds: null,
        isWarmup: false,
        completedAt: baseWorkout.performedAt,
      }),
    );
  });

  it('renames the workout and saves a changed existing set by its real id', async () => {
    renderScreen();
    await screen.findByTestId(EX);

    fireEvent.changeText(screen.getByTestId('edit-workout-name'), 'Leg Day (Heavy)');
    fireEvent.changeText(screen.getByTestId(`${EX}-set-1-weight`), '105');

    fireEvent.press(screen.getByTestId('edit-workout-save'));

    await waitFor(() =>
      expect(mockUpdateWorkout).toHaveBeenCalledWith('w1', {
        name: 'Leg Day (Heavy)',
        performedAt: baseWorkout.performedAt,
        // No duration was ever recorded, so completedAt stays equal to performedAt.
        completedAt: baseWorkout.performedAt,
      }),
    );
    expect(mockUpdateSet).toHaveBeenCalledWith('s1', {
      weightKg: 105,
      reps: 5,
      durationSeconds: null,
      isWarmup: false,
    });
    expect(mockCreateCompletedSets).not.toHaveBeenCalled();
    await waitFor(() =>
      expect(mockReplace).toHaveBeenCalledWith('WorkoutDetail', { workoutId: 'w1' }),
    );
  });

  it('seeds the duration from the workout, and saves an edited duration as completedAt = performedAt + duration', async () => {
    mockFetchWorkoutDetail.mockResolvedValue({
      ...baseWorkout,
      completedAt: new Date(new Date(FIXTURE_PERFORMED_AT).getTime() + 60 * 60000).toISOString(),
    });
    renderScreen();
    await screen.findByTestId(EX);

    expect(screen.getByTestId('edit-workout-duration-hours').props.value).toBe('1');
    expect(screen.getByTestId('edit-workout-duration-minutes').props.value).toBe('0');

    fireEvent.changeText(screen.getByTestId('edit-workout-duration-minutes'), '45');
    fireEvent.press(screen.getByTestId('edit-workout-save'));

    await waitFor(() =>
      expect(mockUpdateWorkout).toHaveBeenCalledWith('w1', {
        name: 'Leg Day',
        performedAt: baseWorkout.performedAt,
        completedAt: new Date(new Date(FIXTURE_PERFORMED_AT).getTime() + 105 * 60000).toISOString(),
      }),
    );
  });

  it('keeps an existing duration when only the date moves, rather than leaving completedAt behind', async () => {
    mockFetchWorkoutDetail.mockResolvedValue({
      ...baseWorkout,
      completedAt: new Date(new Date(FIXTURE_PERFORMED_AT).getTime() + 60 * 60000).toISOString(),
    });
    renderScreen();
    await screen.findByTestId(EX);

    // The 1st of the workout's own displayed month is always in the past and always
    // visible, so this moves the date without navigating the calendar -- unless the
    // workout itself is already dated the 1st, in which case the 2nd is used instead,
    // so the picked day always actually differs from the original.
    const targetDay = aWeekAgo.getDate() === 1 ? 2 : 1;
    const firstOfMonth = new Date(aWeekAgo.getFullYear(), aWeekAgo.getMonth(), targetDay);
    fireEvent.press(screen.getByTestId('edit-workout-date'));
    fireEvent.press(await screen.findByTestId(`calendar-day-${toLocalDateKey(firstOfMonth)}`));
    fireEvent.press(screen.getByTestId('edit-workout-save'));

    await waitFor(() => expect(mockUpdateWorkout).toHaveBeenCalled());
    const [, args] = mockUpdateWorkout.mock.calls[0];
    expect(args.completedAt).toBe(
      new Date(new Date(args.performedAt).getTime() + 60 * 60000).toISOString(),
    );
  });

  it('adds a new set to an existing exercise as a real created set', async () => {
    renderScreen();
    await screen.findByTestId(EX);

    fireEvent.press(screen.getByTestId(`${EX}-add-set`));
    await screen.findByTestId(`${EX}-set-2-weight`);
    fireEvent.changeText(screen.getByTestId(`${EX}-set-2-weight`), '110');
    fireEvent.changeText(screen.getByTestId(`${EX}-set-2-reps`), '3');

    fireEvent.press(screen.getByTestId('edit-workout-save'));

    await waitFor(() =>
      expect(mockCreateCompletedSets).toHaveBeenCalledWith(
        'we1',
        [
          {
            setIndex: 2,
            side: null,
            weightKg: 110,
            reps: 3,
            durationSeconds: null,
            isWarmup: false,
            isDrop: false,
          },
        ],
        expect.any(String),
      ),
    );
    // The pre-existing set was never touched.
    expect(mockUpdateSet).not.toHaveBeenCalledWith('s1', expect.anything());
  });

  it('slots a drop set in under a saved set, moving the one after it down', async () => {
    mockFetchWorkoutDetail.mockResolvedValue({
      ...baseWorkout,
      exercises: [
        {
          ...baseWorkout.exercises[0],
          sets: [
            { id: 's1', setIndex: 1, weightKg: 100, reps: 8, completedAt: FIXTURE_PERFORMED_AT },
            { id: 's2', setIndex: 2, weightKg: 100, reps: 6, completedAt: FIXTURE_PERFORMED_AT },
          ],
        },
      ],
    });
    renderScreen();
    await screen.findByTestId(EX);

    // Set 2 is the last filled in: the drop goes under it. Move the drop under set 1 by
    // emptying set 2 first, then fill it in again.
    fireEvent.changeText(screen.getByTestId(`${EX}-set-2-weight`), '');
    fireEvent.press(screen.getByTestId(`${EX}-add-drop-set`));
    // Set 2 moved down to 3; the drop is set index 2, under set 1, with no number of its own.
    expect(screen.getByTestId(`${EX}-set-2-drop`)).toBeTruthy();
    fireEvent.changeText(screen.getByTestId(`${EX}-set-2-weight`), '75');
    fireEvent.changeText(screen.getByTestId(`${EX}-set-2-reps`), '9');
    fireEvent.changeText(screen.getByTestId(`${EX}-set-3-weight`), '100');

    fireEvent.press(screen.getByTestId('edit-workout-save'));

    await waitFor(() =>
      expect(mockCreateCompletedSets).toHaveBeenCalledWith(
        'we1',
        [
          {
            setIndex: 2,
            side: null,
            weightKg: 75,
            reps: 9,
            durationSeconds: null,
            isWarmup: false,
            isDrop: true,
          },
        ],
        expect.any(String),
      ),
    );
    expect(mockMoveSets).toHaveBeenCalledWith([{ id: 's2', setIndex: 3 }]);
    // Moved before the drop takes its place.
    expect(mockMoveSets.mock.invocationCallOrder[0]).toBeLessThan(
      mockCreateCompletedSets.mock.invocationCallOrder[0],
    );
    // Set 2 only moved: its figures are as they were.
    expect(mockUpdateSet).not.toHaveBeenCalled();
  });

  it('slots a drop set in under a saved unilateral set -- both sides, the set after it moving down', async () => {
    const saved = (id: string, side: 'left' | 'right', setIndex: number) => ({
      id,
      setIndex,
      side,
      weightKg: 30,
      reps: 10,
      completedAt: FIXTURE_PERFORMED_AT,
    });
    mockFetchWorkoutDetail.mockResolvedValue({
      ...baseWorkout,
      exercises: [
        {
          ...baseWorkout.exercises[0],
          exerciseId: 'own-row',
          exerciseName: 'Single-Arm Cable Row',
          muscleGroup: 'back' as const,
          movementType: 'unilateral' as const,
          sets: [
            saved('s1-left', 'left', 1),
            saved('s1-right', 'right', 1),
            saved('s2-left', 'left', 2),
            saved('s2-right', 'right', 2),
          ],
        },
      ],
    });
    renderScreen();
    await screen.findByTestId(EX);

    // Empty set 2 for a moment, so the drop goes under set 1; then fill it in again.
    fireEvent.changeText(screen.getByTestId(`${EX}-set-2-left-weight`), '');
    fireEvent.press(screen.getByTestId(`${EX}-add-drop-set`));
    expect(screen.getByTestId(`${EX}-set-2-drop`)).toHaveProp(
      'accessibilityLabel',
      'Drop set, set 1',
    );
    fireEvent.changeText(screen.getByTestId(`${EX}-set-2-left-weight`), '20');
    fireEvent.changeText(screen.getByTestId(`${EX}-set-2-left-reps`), '12');
    fireEvent.changeText(screen.getByTestId(`${EX}-set-2-right-weight`), '20');
    fireEvent.changeText(screen.getByTestId(`${EX}-set-2-right-reps`), '12');
    fireEvent.changeText(screen.getByTestId(`${EX}-set-3-left-weight`), '30');

    fireEvent.press(screen.getByTestId('edit-workout-save'));

    await waitFor(() =>
      expect(mockCreateCompletedSets).toHaveBeenCalledWith(
        'we1',
        [
          expect.objectContaining({
            setIndex: 2,
            side: 'left',
            weightKg: 20,
            reps: 12,
            isDrop: true,
          }),
          expect.objectContaining({
            setIndex: 2,
            side: 'right',
            weightKg: 20,
            reps: 12,
            isDrop: true,
          }),
        ],
        expect.any(String),
      ),
    );
    expect(mockMoveSets).toHaveBeenCalledWith([
      { id: 's2-left', setIndex: 3 },
      { id: 's2-right', setIndex: 3 },
    ]);
    expect(mockMoveSets.mock.invocationCallOrder[0]).toBeLessThan(
      mockCreateCompletedSets.mock.invocationCallOrder[0],
    );
    // Set 2 only moved: its figures are as they were.
    expect(mockUpdateSet).not.toHaveBeenCalled();
  });

  it('shows each set beside the session before this workout, and copies one in', async () => {
    mockFetchPrevious.mockResolvedValue({
      performedAt: '2026-01-01T12:00:00.000Z',
      sets: [{ id: 'p1', setIndex: 1, side: null, weightKg: 95, reps: 6, completedAt: 'x' }],
    });
    renderScreen();
    await screen.findByTestId(EX);

    expect(await screen.findByTestId(`${EX}-set-1-last`)).toHaveTextContent('95×6');
    // Before this workout, never the workout itself.
    expect(mockFetchPrevious).toHaveBeenCalledWith('user-1', 'ex-squat', 'w1', {
      before: FIXTURE_PERFORMED_AT,
    });

    fireEvent.press(screen.getByTestId(`${EX}-set-1-last`));
    expect(screen.getByTestId(`${EX}-set-1-weight`)).toHaveProp('value', '95');
    expect(screen.getByTestId(`${EX}-set-1-reps`)).toHaveProp('value', '6');
    mockFetchPrevious.mockReset().mockResolvedValue(null);
  });

  it('saves the exercises in the order they were moved to, a new one among them', async () => {
    mockReorderExercises.mockClear();
    mockFetchExercises.mockResolvedValue([
      { id: 'ex-curl', name: 'Barbell Curl', muscleGroup: 'biceps' },
    ]);
    jest.mocked(fetchNextExerciseOrderIndex).mockResolvedValue(5);
    jest.mocked(addExerciseToWorkout).mockResolvedValue('we-new');
    renderScreen();
    await screen.findByTestId(EX);

    fireEvent.press(screen.getByTestId('edit-workout-add-exercise'));
    fireEvent.press(await screen.findByTestId('exercise-item-ex-curl'));
    const added = 'edit-workout-exercise-local-3';
    fireEvent.changeText(await screen.findByTestId(`${added}-set-1-weight`), '30');
    fireEvent.changeText(screen.getByTestId(`${added}-set-1-reps`), '10');
    // The curl moved above the squat.
    fireEvent(screen.getByTestId(`${added}-grip`), 'accessibilityAction', {
      nativeEvent: { actionName: 'moveUp' },
    });

    fireEvent.press(screen.getByTestId('edit-workout-save'));

    // Added at the next free index (5), then the two swap the indices they hold (1 and 5).
    await waitFor(() =>
      expect(mockReorderExercises).toHaveBeenCalledWith([
        { id: 'we-new', workoutId: 'w1', exerciseId: 'ex-curl', orderIndex: 1 },
        { id: 'we1', workoutId: 'w1', exerciseId: 'ex-squat', orderIndex: 5 },
      ]),
    );
  });

  it('writes no order when nothing moved', async () => {
    mockReorderExercises.mockClear();
    renderScreen();
    await screen.findByTestId(EX);
    fireEvent.changeText(screen.getByTestId('edit-workout-name'), 'Leg Day 2');

    fireEvent.press(screen.getByTestId('edit-workout-save'));

    await waitFor(() => expect(mockUpdateWorkout).toHaveBeenCalled());
    expect(mockReorderExercises).not.toHaveBeenCalled();
  });

  it("saves its cardio's changes: one changed, one removed, one added", async () => {
    const entry = (id: string, activity: string, minutes: number) => ({
      id,
      workoutId: 'w1',
      activity,
      name: null,
      durationSeconds: minutes * 60,
      distanceM: null,
      speedKmh: null,
      speedSetting: null,
      inclinePercent: null,
      resistanceLevel: null,
      floors: null,
      steps: null,
      strokeRate: null,
      poolLengthM: null,
      laps: null,
      notes: null,
      afterStrength: false,
      createdAt: FIXTURE_PERFORMED_AT,
    });
    mockFetchWorkoutDetail.mockResolvedValue({
      ...baseWorkout,
      cardio: [entry('c1', 'walking', 30), entry('c2', 'cycling', 10)],
    });
    (updateCardio as jest.Mock).mockReset().mockResolvedValue(undefined);
    (deleteCardio as jest.Mock).mockReset().mockResolvedValue(undefined);
    (addCardio as jest.Mock).mockReset().mockResolvedValue(undefined);
    renderScreen();
    await screen.findByTestId(EX);

    fireEvent.press(screen.getByTestId('edit-workout-cardio-entry-local-3'));
    fireEvent.changeText(screen.getByTestId('edit-workout-cardio-sheet-duration'), '35');
    fireEvent.press(screen.getByTestId('edit-workout-cardio-sheet-save'));
    fireEvent.press(await screen.findByTestId('edit-workout-cardio-entry-local-4'));
    fireEvent.press(screen.getByTestId('edit-workout-cardio-sheet-remove'));
    fireEvent.press(await screen.findByTestId('edit-workout-cardio-add'));
    fireEvent.press(screen.getByTestId('edit-workout-cardio-sheet-activity-rowing'));
    fireEvent.changeText(screen.getByTestId('edit-workout-cardio-sheet-duration'), '10');
    fireEvent.press(screen.getByTestId('edit-workout-cardio-sheet-save'));

    fireEvent.press(await screen.findByTestId('edit-workout-save'));

    await waitFor(() =>
      expect(addCardio).toHaveBeenCalledWith(
        'w1',
        expect.objectContaining({ activity: 'rowing', durationSeconds: 600 }),
        { afterStrength: false },
      ),
    );
    expect(updateCardio).toHaveBeenCalledWith(
      'c1',
      expect.objectContaining({ activity: 'walking', durationSeconds: 2100 }),
    );
    expect(deleteCardio).toHaveBeenCalledWith('c2');
  });

  it('deletes your own workout after asking, and goes back past its page', async () => {
    (deleteWorkout as jest.Mock).mockReset().mockResolvedValue(undefined);
    mockPop.mockClear();
    const alert = jest.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons) => {
      buttons?.find((button) => button.text === 'Delete')?.onPress?.();
    });
    renderScreen();
    await screen.findByTestId(EX);

    fireEvent.press(screen.getByTestId('edit-workout-delete'));

    expect(alert).toHaveBeenCalledWith(
      'Delete this workout?',
      'It will be removed from your history. This cannot be undone.',
      expect.any(Array),
    );
    await waitFor(() => expect(deleteWorkout).toHaveBeenCalledWith('w1'));
    await waitFor(() => expect(mockPop).toHaveBeenCalledWith(2));
    expect(mockReplace).not.toHaveBeenCalled();
    alert.mockRestore();
  });

  it('keeps the workout when you choose Keep it', async () => {
    (deleteWorkout as jest.Mock).mockReset().mockResolvedValue(undefined);
    const alert = jest.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons) => {
      buttons?.find((button) => button.text === 'Keep it')?.onPress?.();
    });
    renderScreen();
    await screen.findByTestId(EX);

    fireEvent.press(screen.getByTestId('edit-workout-delete'));

    expect(alert).toHaveBeenCalled();
    expect(deleteWorkout).not.toHaveBeenCalled();
    alert.mockRestore();
  });

  it('saves a set marked a warm-up with a tap on its number', async () => {
    renderScreen();
    await screen.findByTestId(EX);

    chooseInNextMenu('Mark as Warm-up');
    fireEvent.press(screen.getByTestId(`${EX}-set-1-number`));
    fireEvent.press(screen.getByTestId('edit-workout-save'));

    await waitFor(() =>
      expect(mockUpdateSet).toHaveBeenCalledWith('s1', {
        weightKg: 100,
        reps: 5,
        durationSeconds: null,
        isWarmup: true,
      }),
    );
  });

  it('soft-deletes a removed existing set', async () => {
    renderScreen();
    await screen.findByTestId(EX);

    fireEvent(screen.getByTestId(`${EX}-set-1-lights`), 'accessibilityAction', {
      nativeEvent: { actionName: 'remove' },
    });

    fireEvent.press(screen.getByTestId('edit-workout-save'));

    // Removing the exercise's only set drops the exercise entirely (same
    // "no empty exercises" rule LogPastWorkoutScreen applies), so this
    // removes the workout_exercise rather than deleting the set directly.
    await waitFor(() => expect(mockRemoveExerciseFromWorkout).toHaveBeenCalledWith('we1'));
    expect(mockDeleteSet).not.toHaveBeenCalled();
  });

  it('soft-deletes one set but keeps the exercise when another set remains', async () => {
    mockFetchWorkoutDetail.mockResolvedValue({
      ...baseWorkout,
      exercises: [
        {
          ...baseWorkout.exercises[0],
          sets: [
            ...baseWorkout.exercises[0].sets,
            {
              id: 's2',
              setIndex: 2,
              weightKg: 100,
              reps: 5,
              completedAt: FIXTURE_PERFORMED_AT,
            },
          ],
        },
      ],
    });
    renderScreen();
    await screen.findByTestId(`${EX}-set-2-weight`);

    fireEvent(screen.getByTestId(`${EX}-set-2-lights`), 'accessibilityAction', {
      nativeEvent: { actionName: 'remove' },
    });
    fireEvent.press(screen.getByTestId('edit-workout-save'));

    await waitFor(() => expect(mockDeleteSet).toHaveBeenCalledWith('s2'));
    expect(mockRemoveExerciseFromWorkout).not.toHaveBeenCalled();
  });

  it('removing an exercise block removes the whole workout_exercise', async () => {
    renderScreen();
    await screen.findByTestId(EX);

    fireEvent.press(screen.getByTestId(`${EX}-remove`));
    fireEvent.press(screen.getByTestId('edit-workout-save'));

    await waitFor(() => expect(mockRemoveExerciseFromWorkout).toHaveBeenCalledWith('we1'));
  });

  it('adds a brand new exercise as a real workout_exercise with its sets', async () => {
    mockFetchExercises.mockResolvedValue([
      { id: 'ex-bench', name: 'Bench Press', muscleGroup: 'chest' },
    ]);
    renderScreen();
    await screen.findByTestId(EX);

    fireEvent.press(screen.getByTestId('edit-workout-add-exercise'));
    fireEvent.press(await screen.findByTestId('exercise-item-ex-bench'));
    // local-1 (the loaded exercise) and local-2 (its one loaded set) are
    // already consumed by the initial seed, so the newly added exercise is local-3.
    const newBlock = await screen.findByTestId('edit-workout-exercise-local-3');
    fireEvent.changeText(within(newBlock).getByTestId(/-set-1-weight$/), '60');
    fireEvent.changeText(within(newBlock).getByTestId(/-set-1-reps$/), '10');

    fireEvent.press(screen.getByTestId('edit-workout-save'));

    await waitFor(() => expect(mockAddExerciseToWorkout).toHaveBeenCalledWith('w1', 'ex-bench', 2));
  });
});
