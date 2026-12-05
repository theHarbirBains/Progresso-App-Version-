import { chooseInNextMenu } from '../testUtils/itemMenu';
import type React from 'react';
import type { PropsWithChildren } from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { useAuth } from '../auth/AuthProvider';
import { toLocalDateKey } from '../design/calendarGrid';
import { fetchAllExercises } from '../exercises/exerciseQueries';
import { logWorkoutForClient } from '../lib/api';
import { ProfileProvider } from '../profile/ProfileProvider';
import { AllTimeStatsProvider } from '../progress/AllTimeStatsProvider';
import { fetchAllCompletedWorkouts } from '../progress/progressStatsQueries';
import { expectNoBareText } from '../testUtils/expectNoBareText';
import { fetchAllExerciseHistory } from '../workouts/allExerciseHistoryQueries';
import { useDiscardDraftGuard } from '../workouts/useDiscardDraftGuard';
import { fetchAllOneRepMaxes, fetchAllRepPRs } from '../workouts/prSummaryQueries';
import {
  deleteWorkout,
  addExerciseToWorkout,
  createLoggedWorkout,
  createCompletedSets,
  fetchPreviousPerformance,
} from '../workouts/workoutQueries';
import {
  fetchLastWorkoutSplitDayId,
  fetchWorkoutSplitDetail,
} from '../workouts/workoutSplitQueries';
import { fetchDayPlan } from '../workouts/splitPlanQueries';
import { refreshNextWorkout } from '../widgets/nextWorkoutRefresh';
import { addCardio } from '../cardio/cardioQueries';
import { LogPastWorkoutScreen } from './LogPastWorkoutScreen';
import { fetchMyProfile } from '../profile/profileQueries';

// Same fixture-date convention as WorkoutHistoryScreen.test.tsx: derived from
// the real clock so this never rots into a flaky date-dependent test, but
// always comfortably inside the currently-displayed month.
const today = new Date();
const CURRENT_YEAR = today.getFullYear();
const CURRENT_MONTH = today.getMonth() + 1;
// A day that's neither today nor yesterday: the 5th of this month, or the 15th of last month
// early in a month -- and whether the calendar has to go back a month for it.
const PAST_DAY_IN_LAST_MONTH = today.getDate() < 8;
const pastDay = PAST_DAY_IN_LAST_MONTH
  ? new Date(CURRENT_YEAR, CURRENT_MONTH - 2, 15)
  : new Date(CURRENT_YEAR, CURRENT_MONTH - 1, 5);
const yesterday = new Date(CURRENT_YEAR, CURRENT_MONTH - 1, today.getDate() - 1);
const startOfDay = (day: Date) =>
  new Date(day.getFullYear(), day.getMonth(), day.getDate()).toISOString();

function TestProviders({ children }: PropsWithChildren) {
  return (
    <ProfileProvider>
      <AllTimeStatsProvider>{children}</AllTimeStatsProvider>
    </ProfileProvider>
  );
}

// Nothing shared with this person: their own library only (see useSharedExercises' own tests).
jest.mock('../workouts/useDiscardDraftGuard', () => ({
  useDiscardDraftGuard: jest.fn(),
}));

jest.mock('../exercises/useSharedExercises', () => {
  const none = { rows: [], error: null, reload: () => {}, makeOwn: async (e: unknown) => e };
  return { useSharedExercises: () => none };
});

jest.mock('../auth/AuthProvider', () => ({
  useAuth: jest.fn(),
}));

jest.mock('../lib/api', () => ({
  updateMyProfile: jest.fn(),
  createExercise: jest.fn(),
  updateExercise: jest.fn(),
  createEquipmentProfile: jest.fn(),
  logWorkoutForClient: jest.fn(),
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
  fetchRecentCardio: jest.fn().mockResolvedValue([]),
}));

jest.mock('../workouts/workoutQueries', () => ({
  createLoggedWorkout: jest.fn(),
  addExerciseToWorkout: jest.fn(),
  createCompletedSets: jest.fn(),
  deleteWorkout: jest.fn(async () => undefined),
  fetchPreviousPerformance: jest.fn(async () => null),
}));

// The active split and its plans, for Which Workout?.
jest.mock('../workouts/workoutSplitQueries', () => ({
  fetchWorkoutSplitDetail: jest.fn(),
  fetchLastWorkoutSplitDayId: jest.fn(async () => null),
}));
jest.mock('../workouts/splitPlanQueries', () => ({
  fetchDayPlan: jest.fn(async () => []),
}));
jest.mock('../widgets/nextWorkoutRefresh', () => ({
  refreshNextWorkout: jest.fn(async () => undefined),
}));

const mockUseAuth = useAuth as jest.Mock;
const mockFetchMyProfile = fetchMyProfile as jest.Mock;
const mockFetchExercises = fetchAllExercises as jest.Mock;
const mockFetchAllCompletedWorkouts = fetchAllCompletedWorkouts as jest.Mock;
const mockFetchAllExerciseHistory = fetchAllExerciseHistory as jest.Mock;
const mockFetchAllRepPRs = fetchAllRepPRs as jest.Mock;
const mockFetchAllOneRepMaxes = fetchAllOneRepMaxes as jest.Mock;
const mockCreateLoggedWorkout = createLoggedWorkout as jest.Mock;
const mockDeleteWorkout = deleteWorkout as jest.Mock;

/** Whether the page asks before it's left, as of its last render (useDiscardDraftGuard). */
function asksBeforeLeaving(): boolean {
  return jest.mocked(useDiscardDraftGuard).mock.calls.at(-1)![1];
}

const mockAddExerciseToWorkout = addExerciseToWorkout as jest.Mock;
const mockCreateCompletedSets = createCompletedSets as jest.Mock;
const mockFetchPrevious = fetchPreviousPerformance as jest.Mock;
const mockFetchSplit = fetchWorkoutSplitDetail as jest.Mock;
const mockFetchLastDay = fetchLastWorkoutSplitDayId as jest.Mock;
const mockFetchDayPlan = fetchDayPlan as jest.Mock;
const mockRefreshNextWorkout = refreshNextWorkout as jest.Mock;

const mockGoBack = jest.fn();
const mockReplace = jest.fn();
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const navigation: any = { goBack: mockGoBack, replace: mockReplace };
const route = {} as never;

function renderScreen() {
  return render(<LogPastWorkoutScreen navigation={navigation} route={route} />, {
    wrapper: TestProviders,
  });
}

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
  mockCreateLoggedWorkout.mockReset().mockResolvedValue({
    id: 'w1',
    name: 'Leg Day',
    performedAt: '2026-01-05T12:00:00.000Z',
    completedAt: '2026-01-05T12:00:00.000Z',
    workoutSplitDayId: null,
  });
  mockAddExerciseToWorkout.mockReset().mockResolvedValue('we1');
  mockCreateCompletedSets.mockReset().mockResolvedValue(undefined);
  mockFetchPrevious.mockReset().mockResolvedValue(null);
  mockFetchSplit.mockReset();
  mockFetchLastDay.mockReset().mockResolvedValue(null);
  mockFetchDayPlan.mockReset().mockResolvedValue([]);
  mockRefreshNextWorkout.mockClear();
  mockGoBack.mockClear();
  mockReplace.mockClear();
});

const squat = { id: 'ex-squat', name: 'Barbell Back Squat', muscleGroup: 'quadriceps' as const };
const splitSquat = {
  id: 'ex-split-squat',
  name: 'Bulgarian Split Squat',
  muscleGroup: 'quadriceps' as const,
  movementType: 'unilateral' as const,
};

// The very first exercise added to a freshly-rendered screen is always
// "local-1" -- LogPastWorkoutScreen's local-id counter starts at 0 and is
// only ever advanced by user actions, so this is deterministic per test
// (each test renders its own fresh screen instance).
const EX = 'log-past-workout-exercise-local-1';

async function addExerciseViaPicker(exercise: { id: string; name: string }) {
  fireEvent.press(screen.getByTestId('log-past-workout-add-exercise'));
  fireEvent.press(await screen.findByTestId(`exercise-item-${exercise.id}`));
}

describe('LogPastWorkoutScreen -- date picker', () => {
  it('opens on Today, and Pick a Date opens the calendar -- the day picked showing in its place', async () => {
    renderScreen();
    await screen.findByTestId('log-past-workout-when');
    expect(
      screen.getByTestId('log-past-workout-when-today').props.accessibilityState,
    ).toMatchObject({ selected: true });

    fireEvent.press(screen.getByTestId('log-past-workout-when-other'));
    if (PAST_DAY_IN_LAST_MONTH) fireEvent.press(await screen.findByTestId('calendar-prev-month'));
    fireEvent.press(await screen.findByTestId(`calendar-day-${toLocalDateKey(pastDay)}`));

    const expected = pastDay.toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
    await waitFor(() =>
      expect(screen.getByTestId('log-past-workout-when-other')).toHaveTextContent(expected),
    );
    expect(
      screen.getByTestId('log-past-workout-when-other').props.accessibilityState,
    ).toMatchObject({ selected: true });
    expect(screen.queryByTestId('log-past-workout-calendar')).toBeNull();
  });

  it('asks before it is left once something is typed in, and never while saving', async () => {
    mockFetchExercises.mockResolvedValue([squat]);
    renderScreen();
    await screen.findByTestId('log-past-workout-when');
    expect(asksBeforeLeaving()).toBe(false);

    fireEvent.changeText(screen.getByTestId('log-past-workout-name'), 'Leg Day');
    expect(asksBeforeLeaving()).toBe(true);
    expect(jest.mocked(useDiscardDraftGuard).mock.calls.at(-1)![2]).toEqual({
      title: 'Discard this workout?',
      message: "What you've entered here hasn't been saved.",
    });

    await addExerciseViaPicker(squat);
    fireEvent.changeText(screen.getByTestId(`${EX}-set-1-weight`), '100');
    fireEvent.changeText(screen.getByTestId(`${EX}-set-1-reps`), '5');
    mockCreateLoggedWorkout.mockReturnValue(new Promise(() => undefined));
    fireEvent.press(screen.getByTestId('log-past-workout-save'));

    await waitFor(() => expect(mockCreateLoggedWorkout).toHaveBeenCalled());
    expect(asksBeforeLeaving()).toBe(false);
  });

  it('logs it on yesterday with one tap', async () => {
    mockFetchExercises.mockResolvedValue([squat]);
    renderScreen();
    await screen.findByTestId('log-past-workout-when');
    fireEvent.press(screen.getByTestId('log-past-workout-when-yesterday'));
    fireEvent.changeText(screen.getByTestId('log-past-workout-name'), 'Leg Day');
    await addExerciseViaPicker(squat);
    fireEvent.changeText(screen.getByTestId(`${EX}-set-1-weight`), '100');
    fireEvent.changeText(screen.getByTestId(`${EX}-set-1-reps`), '5');

    fireEvent.press(screen.getByTestId('log-past-workout-save'));

    await waitFor(() => expect(mockCreateLoggedWorkout).toHaveBeenCalled());
    const performedAt = new Date(mockCreateLoggedWorkout.mock.calls[0][2]);
    expect(toLocalDateKey(performedAt)).toBe(toLocalDateKey(yesterday));
  });
});

describe('LogPastWorkoutScreen -- exercises and sets', () => {
  it('adding an exercise starts it with exactly one blank bilateral set', async () => {
    mockFetchExercises.mockResolvedValue([squat]);
    renderScreen();
    await screen.findByTestId('log-past-workout-when');

    await addExerciseViaPicker(squat);

    const block = await screen.findByTestId(EX);
    expect(within(block).getByText('Barbell Back Squat')).toBeTruthy();
    expect(screen.getByTestId(`${EX}-set-1-weight`)).toBeTruthy();
    expect(screen.getByTestId(`${EX}-set-1-reps`)).toBeTruthy();
    expect(screen.queryByTestId(`${EX}-set-2-weight`)).toBeNull();
    // The exercise and its sets sit in the workout's 24pt gutter, never against the screen's sides.
    expect(StyleSheet.flatten(block.props.style)).toMatchObject({ paddingHorizontal: 24 });
  });

  it('Add Set appends another row; removing it (a swipe, or the VoiceOver action) takes it back out', async () => {
    mockFetchExercises.mockResolvedValue([squat]);
    renderScreen();
    await screen.findByTestId('log-past-workout-when');
    await addExerciseViaPicker(squat);

    fireEvent.press(screen.getByTestId(`${EX}-add-set`));

    expect(await screen.findByTestId(`${EX}-set-2-weight`)).toBeTruthy();

    fireEvent(screen.getByTestId(`${EX}-set-2-lights`), 'accessibilityAction', {
      nativeEvent: { actionName: 'remove' },
    });

    await waitFor(() => expect(screen.queryByTestId(`${EX}-set-2-weight`)).toBeNull());
    expect(screen.getByTestId(`${EX}-set-1-weight`)).toBeTruthy();
  });

  it('removing an exercise removes its whole block', async () => {
    mockFetchExercises.mockResolvedValue([squat]);
    renderScreen();
    await screen.findByTestId('log-past-workout-when');
    await addExerciseViaPicker(squat);
    await screen.findByTestId(EX);

    fireEvent.press(screen.getByTestId(`${EX}-remove`));

    expect(screen.queryByText('Barbell Back Squat')).toBeNull();
    expect(screen.queryByTestId(EX)).toBeNull();
  });

  it('adds a unilateral exercise with a Left and Right row for its first set', async () => {
    mockFetchExercises.mockResolvedValue([splitSquat]);
    renderScreen();
    await screen.findByTestId('log-past-workout-when');

    await addExerciseViaPicker(splitSquat);

    expect(await screen.findByTestId(`${EX}-set-1-left-weight`)).toBeTruthy();
    expect(screen.getByTestId(`${EX}-set-1-right-weight`)).toBeTruthy();
    expect(screen.getByText('Weight is per side')).toBeTruthy();

    fireEvent(screen.getByTestId(`${EX}-set-1-lights`), 'accessibilityAction', {
      nativeEvent: { actionName: 'remove' },
    });
    await waitFor(() => expect(screen.queryByTestId(`${EX}-set-1-left-weight`)).toBeNull());
  });
});

describe('LogPastWorkoutScreen -- validation and save', () => {
  it('blocks saving with no name', async () => {
    renderScreen();
    await screen.findByTestId('log-past-workout-when');

    fireEvent.press(screen.getByTestId('log-past-workout-save'));

    expect(await screen.findByTestId('log-past-workout-error')).toHaveTextContent(
      'Enter a name for this workout',
    );
    expect(mockCreateLoggedWorkout).not.toHaveBeenCalled();
  });

  it('blocks saving a named workout with no valid sets', async () => {
    mockFetchExercises.mockResolvedValue([squat]);
    renderScreen();
    await screen.findByTestId('log-past-workout-when');
    fireEvent.changeText(screen.getByTestId('log-past-workout-name'), 'Leg Day');
    await addExerciseViaPicker(squat);

    fireEvent.press(screen.getByTestId('log-past-workout-save'));

    expect(await screen.findByTestId('log-past-workout-error')).toHaveTextContent(
      'Add at least one exercise with a weight and rep count, or some cardio',
    );
    expect(mockCreateLoggedWorkout).not.toHaveBeenCalled();
  });

  describe('never saving the same workout twice (idempotency keys)', () => {
    async function fillOneSet() {
      mockFetchExercises.mockResolvedValue([squat]);
      renderScreen();
      await screen.findByTestId('log-past-workout-when');
      fireEvent.changeText(screen.getByTestId('log-past-workout-name'), 'Leg Day');
      await addExerciseViaPicker(squat);
      fireEvent.changeText(screen.getByTestId(`${EX}-set-1-weight`), '100');
      fireEvent.changeText(screen.getByTestId(`${EX}-set-1-reps`), '5');
    }
    const keyOf = (call: unknown[] | undefined) => call?.[5];

    it('saves once for a double tap', async () => {
      await fillOneSet();
      fireEvent.press(screen.getByTestId('log-past-workout-save'));
      fireEvent.press(screen.getByTestId('log-past-workout-save'));

      await waitFor(() => expect(mockCreateLoggedWorkout).toHaveBeenCalled());
      await waitFor(() => expect(mockCreateCompletedSets).toHaveBeenCalled());
      expect(mockCreateLoggedWorkout).toHaveBeenCalledTimes(1);
    });

    it('saves again with the same keys after a failure part way, so what landed is never doubled', async () => {
      await fillOneSet();
      mockAddExerciseToWorkout.mockRejectedValueOnce(new Error('The network connection was lost'));
      fireEvent.press(screen.getByTestId('log-past-workout-save'));
      expect(await screen.findByTestId('log-past-workout-error')).toBeTruthy();

      fireEvent.press(screen.getByTestId('log-past-workout-save'));
      await waitFor(() => expect(mockCreateCompletedSets).toHaveBeenCalled());

      const [first, retry] = mockCreateLoggedWorkout.mock.calls;
      expect(keyOf(first)).toBeTruthy();
      expect(keyOf(retry)).toBe(keyOf(first));
      const [failedExercise, savedExercise] = mockAddExerciseToWorkout.mock.calls;
      expect(savedExercise![3]).toBe(failedExercise![3]);
      expect(mockDeleteWorkout).not.toHaveBeenCalled();
    });

    it('starts a new workout -- taking away what of the last landed -- when it was changed first', async () => {
      await fillOneSet();
      mockAddExerciseToWorkout.mockRejectedValueOnce(new Error('The network connection was lost'));
      fireEvent.press(screen.getByTestId('log-past-workout-save'));
      expect(await screen.findByTestId('log-past-workout-error')).toBeTruthy();

      fireEvent.changeText(screen.getByTestId(`${EX}-set-1-reps`), '6');
      fireEvent.press(screen.getByTestId('log-past-workout-save'));
      await waitFor(() => expect(mockCreateCompletedSets).toHaveBeenCalled());

      const [first, second] = mockCreateLoggedWorkout.mock.calls;
      expect(keyOf(second)).not.toBe(keyOf(first));
      expect(mockDeleteWorkout).toHaveBeenCalledWith(keyOf(first));
    });
  });

  it('saves a fully-filled set, drops a second blank one left untouched, then navigates to Workout Detail', async () => {
    mockFetchExercises.mockResolvedValue([squat]);
    renderScreen();
    await screen.findByTestId('log-past-workout-when');
    fireEvent.changeText(screen.getByTestId('log-past-workout-name'), 'Leg Day');
    await addExerciseViaPicker(squat);

    fireEvent.changeText(screen.getByTestId(`${EX}-set-1-weight`), '100');
    fireEvent.changeText(screen.getByTestId(`${EX}-set-1-reps`), '5');
    // A second, never-filled-in set -- should be silently dropped, not block the save.
    fireEvent.press(screen.getByTestId(`${EX}-add-set`));
    await screen.findByTestId(`${EX}-set-2-weight`);

    fireEvent.press(screen.getByTestId('log-past-workout-save'));

    await waitFor(() => expect(mockCreateLoggedWorkout).toHaveBeenCalled());
    expect(mockCreateLoggedWorkout).toHaveBeenCalledWith(
      'user-1',
      'Leg Day',
      expect.any(String),
      undefined,
      // Not one of the split's days.
      null,
      expect.any(String),
    );
    expect(mockAddExerciseToWorkout).toHaveBeenCalledWith('w1', 'ex-squat', 1, expect.any(String));
    // The one set filled in, saved in one write with the exercise's others.
    expect(mockCreateCompletedSets).toHaveBeenCalledTimes(1);
    expect(mockCreateCompletedSets).toHaveBeenCalledWith(
      'we1',
      [
        {
          setIndex: 1,
          side: null,
          weightKg: 100,
          reps: 5,
          durationSeconds: null,
          isWarmup: false,
          isDrop: false,
        },
      ],
      expect.any(String),
      expect.any(Array),
    );
    await waitFor(() =>
      expect(mockReplace).toHaveBeenCalledWith('WorkoutDetail', { workoutId: 'w1' }),
    );
  });

  it('logs a workout of cardio alone, its run with its distance', async () => {
    renderScreen();
    await screen.findByTestId('log-past-workout-when');
    fireEvent.changeText(screen.getByTestId('log-past-workout-name'), 'Morning Run');

    fireEvent.press(screen.getByTestId('log-past-workout-cardio-add'));
    fireEvent.press(screen.getByTestId('log-past-workout-cardio-sheet-activity-outdoor_run'));
    // A run asks for no incline, machine speed or calories; its pace shows as it's typed, in km.
    expect(screen.queryByTestId('log-past-workout-cardio-sheet-incline')).toBeNull();
    expect(screen.queryByTestId('log-past-workout-cardio-sheet-speedSetting')).toBeNull();
    expect(screen.queryByTestId('log-past-workout-cardio-sheet-calories')).toBeNull();
    fireEvent.changeText(screen.getByTestId('log-past-workout-cardio-sheet-duration'), '30');
    fireEvent.changeText(screen.getByTestId('log-past-workout-cardio-sheet-distance'), '5');
    expect(screen.getByTestId('log-past-workout-cardio-sheet-readout')).toHaveTextContent(
      'Pace 6:00 /km · 10 km/h',
    );
    fireEvent.press(screen.getByTestId('log-past-workout-cardio-sheet-save'));
    expect(await screen.findByText('Outdoor Running')).toBeTruthy();

    fireEvent.press(screen.getByTestId('log-past-workout-save'));

    await waitFor(() =>
      expect(addCardio).toHaveBeenCalledWith(
        'w1',
        expect.objectContaining({
          activity: 'outdoor_run',
          durationSeconds: 1800,
          distanceM: 5000,
        }),
        { id: expect.any(String) },
      ),
    );
    expect(mockAddExerciseToWorkout).not.toHaveBeenCalled();
  });

  it('logs a warm-up, a set and a drop set under it, each with its mark', async () => {
    mockFetchExercises.mockResolvedValue([squat]);
    renderScreen();
    await screen.findByTestId('log-past-workout-when');
    fireEvent.changeText(screen.getByTestId('log-past-workout-name'), 'Leg Day');
    await addExerciseViaPicker(squat);

    // No Drop Set until there's a set to drop from.
    expect(screen.queryByTestId(`${EX}-add-drop-set`)).toBeNull();
    fireEvent.changeText(screen.getByTestId(`${EX}-set-1-weight`), '60');
    fireEvent.changeText(screen.getByTestId(`${EX}-set-1-reps`), '10');
    chooseInNextMenu('Mark as Warm-up');
    fireEvent.press(screen.getByTestId(`${EX}-set-1-number`));
    // A warm-up isn't a set to drop from either.
    expect(screen.queryByTestId(`${EX}-add-drop-set`)).toBeNull();
    fireEvent.press(screen.getByTestId(`${EX}-add-set`));
    fireEvent.changeText(await screen.findByTestId(`${EX}-set-2-weight`), '100');
    fireEvent.changeText(screen.getByTestId(`${EX}-set-2-reps`), '8');
    fireEvent.press(screen.getByTestId(`${EX}-add-drop-set`));
    fireEvent.changeText(await screen.findByTestId(`${EX}-set-3-weight`), '75');
    fireEvent.changeText(screen.getByTestId(`${EX}-set-3-reps`), '9');
    // The drop sits under set 2 with no number of its own.
    expect(screen.getByTestId(`${EX}-set-3-drop`)).toHaveProp(
      'accessibilityLabel',
      'Drop set, set 2',
    );

    fireEvent.press(screen.getByTestId('log-past-workout-save'));

    await waitFor(() => expect(mockCreateCompletedSets).toHaveBeenCalled());
    expect(mockCreateCompletedSets).toHaveBeenCalledWith(
      'we1',
      [
        expect.objectContaining({ setIndex: 1, weightKg: 60, isWarmup: true, isDrop: false }),
        expect.objectContaining({ setIndex: 2, weightKg: 100, isWarmup: false, isDrop: false }),
        expect.objectContaining({ setIndex: 3, weightKg: 75, reps: 9, isDrop: true }),
      ],
      expect.any(String),
      expect.any(Array),
    );
  });

  it("logs a drop set on the person's own unilateral exercise -- both sides, each marked", async () => {
    const ownRow = {
      id: 'own-row',
      name: 'Single-Arm Cable Row',
      muscleGroup: 'back' as const,
      movementType: 'unilateral' as const,
      measurementType: 'weight_reps' as const,
      gym: 'Downtown',
      createdBy: 'user-1',
    };
    mockFetchExercises.mockResolvedValue([ownRow]);
    renderScreen();
    await screen.findByTestId('log-past-workout-when');
    fireEvent.changeText(screen.getByTestId('log-past-workout-name'), 'Back Day');
    await addExerciseViaPicker(ownRow);

    // Both sides of a set, filled in, before there's a set to drop from.
    expect(screen.queryByTestId(`${EX}-add-drop-set`)).toBeNull();
    fireEvent.changeText(await screen.findByTestId(`${EX}-set-1-left-weight`), '30');
    fireEvent.changeText(screen.getByTestId(`${EX}-set-1-left-reps`), '10');
    expect(screen.queryByTestId(`${EX}-add-drop-set`)).toBeNull();
    fireEvent.changeText(screen.getByTestId(`${EX}-set-1-right-weight`), '30');
    fireEvent.changeText(screen.getByTestId(`${EX}-set-1-right-reps`), '10');
    fireEvent.press(screen.getByTestId(`${EX}-add-drop-set`));

    expect(await screen.findByTestId(`${EX}-set-2-drop`)).toHaveProp(
      'accessibilityLabel',
      'Drop set, set 1',
    );
    fireEvent.changeText(screen.getByTestId(`${EX}-set-2-left-weight`), '20');
    fireEvent.changeText(screen.getByTestId(`${EX}-set-2-left-reps`), '12');
    fireEvent.changeText(screen.getByTestId(`${EX}-set-2-right-weight`), '20');
    fireEvent.changeText(screen.getByTestId(`${EX}-set-2-right-reps`), '11');

    fireEvent.press(screen.getByTestId('log-past-workout-save'));

    await waitFor(() => expect(mockCreateCompletedSets).toHaveBeenCalled());
    expect(mockCreateCompletedSets).toHaveBeenCalledWith(
      'we1',
      [
        expect.objectContaining({
          setIndex: 1,
          side: 'left',
          weightKg: 30,
          reps: 10,
          isDrop: false,
        }),
        expect.objectContaining({
          setIndex: 1,
          side: 'right',
          weightKg: 30,
          reps: 10,
          isDrop: false,
        }),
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
          reps: 11,
          isDrop: true,
        }),
      ],
      expect.any(String),
      expect.any(Array),
    );
  });

  it('computes a real completedAt from the entered duration, instead of leaving it equal to the date', async () => {
    mockFetchExercises.mockResolvedValue([squat]);
    renderScreen();
    await screen.findByTestId('log-past-workout-when');
    fireEvent.changeText(screen.getByTestId('log-past-workout-name'), 'Leg Day');
    fireEvent.changeText(screen.getByTestId('log-past-workout-duration-hours'), '1');
    fireEvent.changeText(screen.getByTestId('log-past-workout-duration-minutes'), '26');
    await addExerciseViaPicker(squat);
    fireEvent.changeText(screen.getByTestId(`${EX}-set-1-weight`), '100');
    fireEvent.changeText(screen.getByTestId(`${EX}-set-1-reps`), '5');

    fireEvent.press(screen.getByTestId('log-past-workout-save'));

    await waitFor(() => expect(mockCreateLoggedWorkout).toHaveBeenCalled());
    const [, , performedAtIso, completedAtIso] = mockCreateLoggedWorkout.mock.calls[0];
    const minutesApart =
      (new Date(completedAtIso).getTime() - new Date(performedAtIso).getTime()) / 60000;
    expect(minutesApart).toBe(86); // 1h 26m
  });

  it('rejects a future date with an inline error instead of saving', async () => {
    mockFetchExercises.mockResolvedValue([squat]);
    renderScreen();
    await screen.findByTestId('log-past-workout-when');
    fireEvent.changeText(screen.getByTestId('log-past-workout-name'), 'Leg Day');
    await addExerciseViaPicker(squat);
    fireEvent.changeText(screen.getByTestId(`${EX}-set-1-weight`), '100');
    fireEvent.changeText(screen.getByTestId(`${EX}-set-1-reps`), '5');

    fireEvent.press(screen.getByTestId('log-past-workout-when-other'));
    const nextMonthDate = new Date(CURRENT_YEAR, CURRENT_MONTH, 15);
    fireEvent.press(await screen.findByTestId('calendar-next-month'));
    fireEvent.press(await screen.findByTestId(`calendar-day-${toLocalDateKey(nextMonthDate)}`));

    fireEvent.press(screen.getByTestId('log-past-workout-save'));

    expect(await screen.findByTestId('log-past-workout-error')).toHaveTextContent(
      "Pick a date that's already happened",
    );
    expect(mockCreateLoggedWorkout).not.toHaveBeenCalled();
  });
});

describe('LogPastWorkoutScreen -- layout', () => {
  it('has no menu button: the side menu went, and its pages go back the way they came', async () => {
    await renderScreen();
    expect(await screen.findByTestId('app-header-back')).toBeTruthy();
    expect(screen.queryByTestId('log-past-workout-open-menu')).toBeNull();
  });

  it("keeps a back arrow when a trainer logs for a client -- that's a step inside the client's page", async () => {
    render(
      <LogPastWorkoutScreen
        navigation={navigation}
        route={{ params: { clientId: 'client-1', clientName: 'Sam' } } as never}
      />,
      { wrapper: TestProviders },
    );
    await screen.findByTestId('log-past-workout-when');

    expect(screen.queryByTestId('log-past-workout-open-menu')).toBeNull();
    fireEvent.press(screen.getByTestId('app-header-back'));
    expect(mockGoBack).toHaveBeenCalled();
  });

  it("is widgets: the workout's details, then the add-exercise card with a hint while it's empty", async () => {
    renderScreen();

    const details = await screen.findByTestId('log-past-workout-details');
    expect(details).toHaveTextContent(/Workout/i);
    expect(screen.getByTestId('log-past-workout-add-card')).toHaveTextContent(
      /Add the exercises you did, then fill in their sets\./,
    );
  });

  it('gives each exercise its own card, and drops the hint once there is one', async () => {
    mockFetchExercises.mockResolvedValue([squat]);
    renderScreen();
    await screen.findByTestId('log-past-workout-when');

    await addExerciseViaPicker(squat);

    expect(screen.getByTestId(EX)).toBeTruthy();
    expect(screen.queryByTestId('log-past-workout-empty')).toBeNull();
  });
});

describe('LogPastWorkoutScreen -- trainer mode', () => {
  it('logs the workout for the client through the trainer API, never the trainer’s own data', async () => {
    const mockLogWorkoutForClient = logWorkoutForClient as jest.Mock;
    mockLogWorkoutForClient.mockReset().mockResolvedValue({ workoutId: 'client-w1' });
    mockFetchExercises.mockResolvedValue([squat]);
    render(
      <LogPastWorkoutScreen
        navigation={navigation}
        route={{ params: { clientId: 'client-1', clientName: 'Sam' } } as never}
      />,
      { wrapper: TestProviders },
    );
    await screen.findByTestId('log-past-workout-when');
    expect(screen.getByText('Log for Sam')).toBeTruthy();

    fireEvent.changeText(screen.getByTestId('log-past-workout-name'), 'Leg Day');
    await addExerciseViaPicker(squat);
    fireEvent.changeText(screen.getByTestId(`${EX}-set-1-weight`), '100');
    fireEvent.changeText(screen.getByTestId(`${EX}-set-1-reps`), '5');
    fireEvent.press(screen.getByTestId('log-past-workout-save'));

    await waitFor(() => expect(mockLogWorkoutForClient).toHaveBeenCalled());
    const [token, clientId, payload] = mockLogWorkoutForClient.mock.calls[0];
    expect(token).toBe('token-123');
    expect(clientId).toBe('client-1');
    expect(payload).toMatchObject({
      name: 'Leg Day',
      exercises: [
        {
          exerciseId: 'ex-squat',
          sets: [{ setIndex: 1, side: 'none', weightKg: 100, reps: 5 }],
        },
      ],
    });
    expect(mockCreateLoggedWorkout).not.toHaveBeenCalled();
    await waitFor(() =>
      expect(mockReplace).toHaveBeenCalledWith('TrainerClientDetail', {
        clientId: 'client-1',
        clientName: 'Sam',
      }),
    );
  });
});

describe('LogPastWorkoutScreen -- misc', () => {
  it('goes back via the header', async () => {
    renderScreen();
    await screen.findByTestId('log-past-workout-when');

    fireEvent.press(screen.getByTestId('app-header-back'));

    expect(mockGoBack).toHaveBeenCalledWith();
  });

  it('renders no bare text outside <Text>', async () => {
    mockFetchExercises.mockResolvedValue([splitSquat]);
    renderScreen();
    await screen.findByTestId('log-past-workout-when');
    await addExerciseViaPicker(splitSquat);
    await screen.findByTestId(`${EX}-set-1-left-weight`);

    expectNoBareText();
  });
});

describe('LogPastWorkoutScreen -- which workout', () => {
  const push = { id: 'd-push', name: 'Push', orderIndex: 1, muscleGroups: ['chest' as const] };
  const pull = { id: 'd-pull', name: 'Pull', orderIndex: 2, muscleGroups: ['back' as const] };
  const planned = (
    exerciseId: string,
    exerciseName: string,
    targetSets: number,
    movementType: 'bilateral' | 'unilateral' = 'bilateral',
  ) => ({
    id: `plan-${exerciseId}`,
    exerciseId,
    exerciseName,
    muscleGroup: 'back' as const,
    movementType,
    measurementType: 'weight_reps' as const,
    position: 1,
    targetSets,
  });

  beforeEach(() => {
    mockFetchMyProfile.mockResolvedValue({
      id: 'user-1',
      email: 'a@example.com',
      role: 'user',
      displayName: null,
      username: null,
      weightUnit: 'kg',
      workoutAccentColor: null,
      nutritionAccentColor: null,
      activeWorkoutSplitId: 'split-1',
    });
    mockFetchSplit.mockResolvedValue({ id: 'split-1', name: 'Push Pull', days: [pull, push] });
    // Push was done last, so Pull is next.
    mockFetchLastDay.mockResolvedValue('d-push');
    mockFetchDayPlan.mockImplementation(async (dayId: string) =>
      dayId === 'd-pull'
        ? [
            planned('ex-row', 'Barbell Row', 3),
            planned('ex-db-row', 'Dumbbell Row', 2, 'unilateral'),
          ]
        : [planned('ex-bench', 'Bench Press', 1)],
    );
  });

  it("lists the split's days in order, the next one marked, and Custom Workout", async () => {
    renderScreen();

    const days = await screen.findByTestId('log-past-workout-days');
    expect(days).toHaveTextContent(/Which Workout\?.*Push.*Pull.*Custom Workout/);
    // Named, never numbered (Harbir's call).
    expect(days).not.toHaveTextContent(/0[12]/);
    expect(screen.getByTestId('log-past-workout-day-d-pull-next')).toHaveTextContent('Next');
    expect(screen.queryByTestId('log-past-workout-day-d-push-next')).toBeNull();
    expectNoBareText();
  });

  it('names the workout after the day picked and fills in its plan, each exercise with its planned sets', async () => {
    renderScreen();
    fireEvent.press(await screen.findByTestId('log-past-workout-day-d-pull'));

    expect(await screen.findByTestId('log-past-workout-exercise-local-1')).toHaveTextContent(
      /Barbell Row/,
    );
    expect(mockFetchDayPlan).toHaveBeenCalledWith('d-pull');
    expect(screen.getByTestId('log-past-workout-name')).toHaveProp('value', 'Pull');
    // Three blank sets of the row, two of the unilateral row (each a left and a right).
    expect(screen.getByTestId('log-past-workout-exercise-local-1-set-3-weight')).toHaveProp(
      'value',
      '',
    );
    expect(screen.queryByTestId('log-past-workout-exercise-local-1-set-4-weight')).toBeNull();
    expect(screen.getByTestId('log-past-workout-exercise-local-5')).toHaveTextContent(
      /Dumbbell Row/,
    );
    expect(screen.getByTestId('log-past-workout-exercise-local-5-set-2-right-weight')).toBeTruthy();
    expect(screen.getByTestId('log-past-workout-day-d-pull')).toHaveProp(
      'accessibilityLabel',
      'Pull, Back, up next, chosen',
    );
  });

  it('saves it as that day, and moves Next Workout on', async () => {
    renderScreen();
    fireEvent.press(await screen.findByTestId('log-past-workout-day-d-pull'));
    fireEvent.changeText(
      await screen.findByTestId('log-past-workout-exercise-local-1-set-1-weight'),
      '80',
    );
    fireEvent.changeText(screen.getByTestId('log-past-workout-exercise-local-1-set-1-reps'), '8');

    fireEvent.press(screen.getByTestId('log-past-workout-save'));

    await waitFor(() => expect(mockCreateLoggedWorkout).toHaveBeenCalled());
    expect(mockCreateLoggedWorkout).toHaveBeenCalledWith(
      'user-1',
      'Pull',
      expect.any(String),
      undefined,
      'd-pull',
      expect.any(String),
    );
    // Only the exercise with sets filled in is saved.
    expect(mockAddExerciseToWorkout).toHaveBeenCalledTimes(1);
    expect(mockAddExerciseToWorkout).toHaveBeenCalledWith('w1', 'ex-row', 1, expect.any(String));
    await waitFor(() => expect(mockRefreshNextWorkout).toHaveBeenCalledWith('user-1', 'split-1'));
  });

  it("swaps one day's untouched plan for another's, keeping what was typed and the name typed", async () => {
    renderScreen();
    fireEvent.press(await screen.findByTestId('log-past-workout-day-d-pull'));
    fireEvent.changeText(
      await screen.findByTestId('log-past-workout-exercise-local-1-set-1-weight'),
      '80',
    );

    fireEvent.press(screen.getByTestId('log-past-workout-day-d-push'));

    // The row typed into stays; the untouched dumbbell row goes; Push's bench comes in.
    expect(await screen.findByText('Bench Press')).toBeTruthy();
    expect(screen.getByText('Barbell Row')).toBeTruthy();
    expect(screen.queryByText('Dumbbell Row')).toBeNull();
    expect(screen.getByTestId('log-past-workout-name')).toHaveProp('value', 'Push');

    // A name of their own is never replaced; Custom Workout takes the untouched plan away.
    fireEvent.changeText(screen.getByTestId('log-past-workout-name'), 'Upper Body');
    fireEvent.press(screen.getByTestId('log-past-workout-day-none'));
    await waitFor(() => expect(screen.queryByText('Bench Press')).toBeNull());
    expect(screen.getByText('Barbell Row')).toBeTruthy();
    expect(screen.getByTestId('log-past-workout-name')).toHaveProp('value', 'Upper Body');

    fireEvent.changeText(screen.getByTestId('log-past-workout-exercise-local-1-set-1-reps'), '8');
    fireEvent.press(screen.getByTestId('log-past-workout-save'));
    await waitFor(() => expect(mockCreateLoggedWorkout).toHaveBeenCalled());
    // Custom Workout: not saved as a day, so Next Workout is left alone.
    expect(mockCreateLoggedWorkout.mock.calls[0][4]).toBeNull();
    expect(mockRefreshNextWorkout).not.toHaveBeenCalled();
  });

  it("says so when a day's plan can't be read, and keeps the day picked", async () => {
    mockFetchDayPlan.mockRejectedValue(new Error('No connection'));
    renderScreen();
    fireEvent.press(await screen.findByTestId('log-past-workout-day-d-pull'));

    expect(await screen.findByTestId('log-past-workout-error')).toHaveTextContent(
      "Couldn't load Pull's exercises (No connection). Add them with Add Exercise.",
    );
    expect(screen.getByTestId('log-past-workout-name')).toHaveProp('value', 'Pull');
  });

  it('offers no days without an active split', async () => {
    mockFetchMyProfile.mockResolvedValue({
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
    renderScreen();
    await screen.findByTestId('log-past-workout-when');

    expect(screen.queryByTestId('log-past-workout-days')).toBeNull();
    expect(screen.getByTestId('log-past-workout-empty')).toHaveTextContent(
      'Add the exercises you did, then fill in their sets.',
    );
    expect(mockFetchSplit).not.toHaveBeenCalled();
  });
});

describe('LogPastWorkoutScreen -- reordering', () => {
  it('saves the exercises in the order they were moved to', async () => {
    mockFetchExercises.mockResolvedValue([squat, { ...splitSquat, movementType: 'bilateral' }]);
    mockAddExerciseToWorkout.mockResolvedValueOnce('we1').mockResolvedValueOnce('we2');
    renderScreen();
    await screen.findByTestId('log-past-workout-when');
    fireEvent.changeText(screen.getByTestId('log-past-workout-name'), 'Leg Day');
    await addExerciseViaPicker(squat);
    await addExerciseViaPicker(splitSquat);
    const second = 'log-past-workout-exercise-local-3';
    for (const prefix of [EX, second]) {
      fireEvent.changeText(screen.getByTestId(`${prefix}-set-1-weight`), '60');
      fireEvent.changeText(screen.getByTestId(`${prefix}-set-1-reps`), '8');
    }

    // The split squat moved above the back squat.
    fireEvent(screen.getByTestId(`${second}-grip`), 'accessibilityAction', {
      nativeEvent: { actionName: 'moveUp' },
    });
    expect(
      screen.getAllByTestId(/^log-past-workout-exercise-local-\d+$/).map((c) => c.props.testID),
    ).toEqual([second, EX]);

    fireEvent.press(screen.getByTestId('log-past-workout-save'));

    await waitFor(() => expect(mockAddExerciseToWorkout).toHaveBeenCalledTimes(2));
    expect(mockAddExerciseToWorkout.mock.calls).toEqual([
      ['w1', 'ex-split-squat', 1, expect.any(String)],
      ['w1', 'ex-squat', 2, expect.any(String)],
    ]);
  });
});

describe('LogPastWorkoutScreen -- last time', () => {
  const lastSquat = {
    performedAt: '2026-11-20T12:00:00.000Z',
    sets: [
      { id: 'p1', setIndex: 1, side: null, weightKg: 100, reps: 8, completedAt: 'x' },
      { id: 'p2', setIndex: 2, side: null, weightKg: 102.5, reps: 7, completedAt: 'x' },
    ],
  };

  it('shows each set beside the same set last time, and a tap copies it in', async () => {
    mockFetchExercises.mockResolvedValue([squat]);
    mockFetchPrevious.mockResolvedValue(lastSquat);
    renderScreen();
    await screen.findByTestId('log-past-workout-when');
    await addExerciseViaPicker(squat);
    fireEvent.press(screen.getByTestId(`${EX}-add-set`));
    fireEvent.press(screen.getByTestId(`${EX}-add-set`));

    expect(await screen.findByTestId(`${EX}-set-1-last`)).toHaveTextContent('100×8');
    expect(screen.getByTestId(`${EX}-set-2-last`)).toHaveTextContent('102.5×7');
    // Last time had two: the third has nothing to compare with.
    expect(screen.queryByTestId(`${EX}-set-3-last`)).toBeNull();
    expect(screen.getByTestId(`${EX}-last-done`)).toHaveTextContent(/Last time · Nov 20, 2026/);
    // The session before the day being logged -- today, to start with.
    expect(mockFetchPrevious).toHaveBeenCalledWith('user-1', 'ex-squat', null, {
      before: startOfDay(today),
    });

    fireEvent.press(screen.getByTestId(`${EX}-set-2-last`));
    expect(screen.getByTestId(`${EX}-set-2-weight`)).toHaveProp('value', '102.5');
    expect(screen.getByTestId(`${EX}-set-2-reps`)).toHaveProp('value', '7');
    expect(screen.getByTestId(`${EX}-set-1-weight`)).toHaveProp('value', '');
    expect(screen.getByTestId(`${EX}-set-2-last`)).toHaveProp(
      'accessibilityLabel',
      'Set 2, last time 102.5×7',
    );
    expectNoBareText();
  });

  it('compares working sets only: a warm-up has none, and the sets after it move up', async () => {
    mockFetchExercises.mockResolvedValue([squat]);
    mockFetchPrevious.mockResolvedValue(lastSquat);
    renderScreen();
    await screen.findByTestId('log-past-workout-when');
    await addExerciseViaPicker(squat);
    fireEvent.press(screen.getByTestId(`${EX}-add-set`));
    await screen.findByTestId(`${EX}-set-2-last`);

    chooseInNextMenu('Mark as Warm-up');
    fireEvent.press(screen.getByTestId(`${EX}-set-1-number`));

    expect(screen.queryByTestId(`${EX}-set-1-last`)).toBeNull();
    expect(screen.getByTestId(`${EX}-set-2-last`)).toHaveTextContent('100×8');
  });

  it('reads last time again for another day: the session before that day', async () => {
    mockFetchExercises.mockResolvedValue([squat]);
    renderScreen();
    await screen.findByTestId('log-past-workout-when');
    await addExerciseViaPicker(squat);
    await waitFor(() => expect(mockFetchPrevious).toHaveBeenCalledTimes(1));

    fireEvent.press(screen.getByTestId('log-past-workout-when-yesterday'));

    await waitFor(() =>
      expect(mockFetchPrevious).toHaveBeenCalledWith('user-1', 'ex-squat', null, {
        before: startOfDay(yesterday),
      }),
    );
    // Nothing done before: no LAST column at all.
    expect(screen.queryByTestId(`${EX}-last-done`)).toBeNull();
    expect(screen.queryByText('Last')).toBeNull();
  });

  it("shows each side's last time on a unilateral exercise, and copies one side", async () => {
    mockFetchExercises.mockResolvedValue([splitSquat]);
    mockFetchPrevious.mockResolvedValue({
      performedAt: '2026-11-20T12:00:00.000Z',
      sets: [
        { id: 'l1', setIndex: 1, side: 'left', weightKg: 20, reps: 10, completedAt: 'x' },
        { id: 'r1', setIndex: 1, side: 'right', weightKg: 22.5, reps: 9, completedAt: 'x' },
      ],
    });
    renderScreen();
    await screen.findByTestId('log-past-workout-when');
    await addExerciseViaPicker(splitSquat);

    expect(await screen.findByTestId(`${EX}-set-1-left-last`)).toHaveTextContent('20×10');
    expect(screen.getByTestId(`${EX}-set-1-right-last`)).toHaveTextContent('22.5×9');

    fireEvent.press(screen.getByTestId(`${EX}-set-1-right-last`));
    expect(screen.getByTestId(`${EX}-set-1-right-weight`)).toHaveProp('value', '22.5');
    expect(screen.getByTestId(`${EX}-set-1-right-reps`)).toHaveProp('value', '9');
    expect(screen.getByTestId(`${EX}-set-1-left-weight`)).toHaveProp('value', '');
  });
});
