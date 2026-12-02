import type React from 'react';
import type { PropsWithChildren } from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { useAuth } from '../auth/AuthProvider';
import { toLocalDateKey } from '../design/calendarGrid';
import { fetchAllExercises } from '../exercises/exerciseQueries';
import { logWorkoutForClient } from '../lib/api';
import { ProfileProvider } from '../profile/ProfileProvider';
import { AllTimeStatsProvider } from '../progress/AllTimeStatsProvider';
import { fetchAllCompletedWorkouts } from '../progress/progressStatsQueries';
import { expectNoBareText } from '../testUtils/expectNoBareText';
import { fetchAllExerciseHistory } from '../workouts/allExerciseHistoryQueries';
import { fetchAllOneRepMaxes, fetchAllRepPRs } from '../workouts/prSummaryQueries';
import {
  addExerciseToWorkout,
  createLoggedWorkout,
  createCompletedSets,
} from '../workouts/workoutQueries';
import { addCardio } from '../cardio/cardioQueries';
import { LogPastWorkoutScreen } from './LogPastWorkoutScreen';
import { AppMenuContext } from '../navigation/AppMenuContext';
import { fetchMyProfile } from '../profile/profileQueries';

// Same fixture-date convention as WorkoutHistoryScreen.test.tsx: derived from
// the real clock so this never rots into a flaky date-dependent test, but
// always comfortably inside the currently-displayed month.
const today = new Date();
const CURRENT_YEAR = today.getFullYear();
const CURRENT_MONTH = today.getMonth() + 1;
const fixtureDate = new Date(CURRENT_YEAR, CURRENT_MONTH - 1, 5);
const FIXTURE_DATE_KEY = toLocalDateKey(fixtureDate);

function TestProviders({ children }: PropsWithChildren) {
  return (
    <ProfileProvider>
      <AllTimeStatsProvider>{children}</AllTimeStatsProvider>
    </ProfileProvider>
  );
}

// Nothing shared with this person: their own library only (see useSharedExercises' own tests).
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
}));

const mockUseAuth = useAuth as jest.Mock;
const mockFetchMyProfile = fetchMyProfile as jest.Mock;
const mockFetchExercises = fetchAllExercises as jest.Mock;
const mockFetchAllCompletedWorkouts = fetchAllCompletedWorkouts as jest.Mock;
const mockFetchAllExerciseHistory = fetchAllExerciseHistory as jest.Mock;
const mockFetchAllRepPRs = fetchAllRepPRs as jest.Mock;
const mockFetchAllOneRepMaxes = fetchAllOneRepMaxes as jest.Mock;
const mockCreateLoggedWorkout = createLoggedWorkout as jest.Mock;
const mockAddExerciseToWorkout = addExerciseToWorkout as jest.Mock;
const mockCreateCompletedSets = createCompletedSets as jest.Mock;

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
  it('opens the calendar and updates the date row when a day is picked', async () => {
    renderScreen();
    await screen.findByTestId('log-past-workout-date');

    fireEvent.press(screen.getByTestId('log-past-workout-date'));
    fireEvent.press(await screen.findByTestId(`calendar-day-${FIXTURE_DATE_KEY}`));

    const expected = fixtureDate.toLocaleDateString(undefined, {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
    await waitFor(() =>
      expect(screen.getByTestId('log-past-workout-date')).toHaveTextContent(expected, {
        exact: false,
      }),
    );
    expect(screen.queryByTestId('log-past-workout-calendar')).toBeNull();
  });
});

describe('LogPastWorkoutScreen -- exercises and sets', () => {
  it('adding an exercise starts it with exactly one blank bilateral set', async () => {
    mockFetchExercises.mockResolvedValue([squat]);
    renderScreen();
    await screen.findByTestId('log-past-workout-date');

    await addExerciseViaPicker(squat);

    const block = await screen.findByTestId(EX);
    expect(within(block).getByText('Barbell Back Squat')).toBeTruthy();
    expect(screen.getByTestId(`${EX}-set-1-weight`)).toBeTruthy();
    expect(screen.getByTestId(`${EX}-set-1-reps`)).toBeTruthy();
    expect(screen.queryByTestId(`${EX}-set-2-weight`)).toBeNull();
  });

  it('Add Set appends another row; its remove button takes it back out', async () => {
    mockFetchExercises.mockResolvedValue([squat]);
    renderScreen();
    await screen.findByTestId('log-past-workout-date');
    await addExerciseViaPicker(squat);

    fireEvent.press(screen.getByTestId(`${EX}-add-set`));

    expect(await screen.findByTestId(`${EX}-set-2-weight`)).toBeTruthy();

    fireEvent.press(screen.getByTestId(`${EX}-set-2-remove`));

    await waitFor(() => expect(screen.queryByTestId(`${EX}-set-2-weight`)).toBeNull());
    expect(screen.getByTestId(`${EX}-set-1-weight`)).toBeTruthy();
  });

  it('removing an exercise removes its whole block', async () => {
    mockFetchExercises.mockResolvedValue([squat]);
    renderScreen();
    await screen.findByTestId('log-past-workout-date');
    await addExerciseViaPicker(squat);
    await screen.findByTestId(EX);

    fireEvent.press(screen.getByTestId(`${EX}-remove`));

    expect(screen.queryByText('Barbell Back Squat')).toBeNull();
    expect(screen.queryByTestId(EX)).toBeNull();
  });

  it('adds a unilateral exercise with a Left and Right row for its first set', async () => {
    mockFetchExercises.mockResolvedValue([splitSquat]);
    renderScreen();
    await screen.findByTestId('log-past-workout-date');

    await addExerciseViaPicker(splitSquat);

    expect(await screen.findByTestId(`${EX}-set-1-left-weight`)).toBeTruthy();
    expect(screen.getByTestId(`${EX}-set-1-right-weight`)).toBeTruthy();
    expect(screen.getByText('Weight is per side')).toBeTruthy();

    fireEvent.press(screen.getByTestId(`${EX}-set-1-remove`));
    await waitFor(() => expect(screen.queryByTestId(`${EX}-set-1-left-weight`)).toBeNull());
  });
});

describe('LogPastWorkoutScreen -- validation and save', () => {
  it('blocks saving with no name', async () => {
    renderScreen();
    await screen.findByTestId('log-past-workout-date');

    fireEvent.press(screen.getByTestId('log-past-workout-save'));

    expect(await screen.findByTestId('log-past-workout-error')).toHaveTextContent(
      'Enter a name for this workout',
    );
    expect(mockCreateLoggedWorkout).not.toHaveBeenCalled();
  });

  it('blocks saving a named workout with no valid sets', async () => {
    mockFetchExercises.mockResolvedValue([squat]);
    renderScreen();
    await screen.findByTestId('log-past-workout-date');
    fireEvent.changeText(screen.getByTestId('log-past-workout-name'), 'Leg Day');
    await addExerciseViaPicker(squat);

    fireEvent.press(screen.getByTestId('log-past-workout-save'));

    expect(await screen.findByTestId('log-past-workout-error')).toHaveTextContent(
      'Add at least one exercise with a weight and rep count, or some cardio',
    );
    expect(mockCreateLoggedWorkout).not.toHaveBeenCalled();
  });

  it('saves a fully-filled set, drops a second blank one left untouched, then navigates to Workout Detail', async () => {
    mockFetchExercises.mockResolvedValue([squat]);
    renderScreen();
    await screen.findByTestId('log-past-workout-date');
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
    );
    expect(mockAddExerciseToWorkout).toHaveBeenCalledWith('w1', 'ex-squat', 1);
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
    );
    await waitFor(() =>
      expect(mockReplace).toHaveBeenCalledWith('WorkoutDetail', { workoutId: 'w1' }),
    );
  });

  it('logs a workout of cardio alone, its run with its distance', async () => {
    renderScreen();
    await screen.findByTestId('log-past-workout-date');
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
      ),
    );
    expect(mockAddExerciseToWorkout).not.toHaveBeenCalled();
  });

  it('logs a warm-up, a set and a drop set under it, each with its mark', async () => {
    mockFetchExercises.mockResolvedValue([squat]);
    renderScreen();
    await screen.findByTestId('log-past-workout-date');
    fireEvent.changeText(screen.getByTestId('log-past-workout-name'), 'Leg Day');
    await addExerciseViaPicker(squat);

    // No Drop Set until there's a set to drop from.
    expect(screen.queryByTestId(`${EX}-add-drop-set`)).toBeNull();
    fireEvent.changeText(screen.getByTestId(`${EX}-set-1-weight`), '60');
    fireEvent.changeText(screen.getByTestId(`${EX}-set-1-reps`), '10');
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
    await screen.findByTestId('log-past-workout-date');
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
    );
  });

  it('computes a real completedAt from the entered duration, instead of leaving it equal to the date', async () => {
    mockFetchExercises.mockResolvedValue([squat]);
    renderScreen();
    await screen.findByTestId('log-past-workout-date');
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
    await screen.findByTestId('log-past-workout-date');
    fireEvent.changeText(screen.getByTestId('log-past-workout-name'), 'Leg Day');
    await addExerciseViaPicker(squat);
    fireEvent.changeText(screen.getByTestId(`${EX}-set-1-weight`), '100');
    fireEvent.changeText(screen.getByTestId(`${EX}-set-1-reps`), '5');

    fireEvent.press(screen.getByTestId('log-past-workout-date'));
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
  const openMenu = jest.fn();
  const withMenu = (ui: React.ReactElement) => (
    <AppMenuContext.Provider value={{ openMenu, currentMode: 'workout' }}>
      {ui}
    </AppMenuContext.Provider>
  );

  it('opens the side menu from the top left -- it is a menu page, not a step back', async () => {
    render(withMenu(<LogPastWorkoutScreen navigation={navigation} route={route} />), {
      wrapper: TestProviders,
    });
    await screen.findByTestId('log-past-workout-date');

    expect(screen.queryByTestId('app-header-back')).toBeNull();
    fireEvent.press(screen.getByTestId('log-past-workout-open-menu'));
    expect(openMenu).toHaveBeenCalled();
  });

  it("keeps a back arrow when a trainer logs for a client -- that's a step inside the client's page", async () => {
    render(
      withMenu(
        <LogPastWorkoutScreen
          navigation={navigation}
          route={{ params: { clientId: 'client-1', clientName: 'Sam' } } as never}
        />,
      ),
      { wrapper: TestProviders },
    );
    await screen.findByTestId('log-past-workout-date');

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
    await screen.findByTestId('log-past-workout-date');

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
    await screen.findByTestId('log-past-workout-date');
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
    await screen.findByTestId('log-past-workout-date');

    fireEvent.press(screen.getByTestId('app-header-back'));

    expect(mockGoBack).toHaveBeenCalledWith();
  });

  it('renders no bare text outside <Text>', async () => {
    mockFetchExercises.mockResolvedValue([splitSquat]);
    renderScreen();
    await screen.findByTestId('log-past-workout-date');
    await addExerciseViaPicker(splitSquat);
    await screen.findByTestId(`${EX}-set-1-left-weight`);

    expectNoBareText();
  });
});
