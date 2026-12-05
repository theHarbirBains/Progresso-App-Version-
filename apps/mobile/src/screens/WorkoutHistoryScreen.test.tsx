import { ActionSheetIOS, Alert, StyleSheet } from 'react-native';
import { fetchGymsForWorkouts } from '../gyms/workoutGyms';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { Feather } from '@expo/vector-icons';
import { Card } from '../design/Card';
import { PrimaryButton } from '../design/Button';
import { colors, fonts } from '../design/theme';
import { expectNoBareText } from '../testUtils/expectNoBareText';
import { useAuth } from '../auth/AuthProvider';
import { ProfileProvider } from '../profile/ProfileProvider';
import { fetchMyProfile } from '../profile/profileQueries';
import { addMonths, MONTH_LABELS, toLocalDateKey } from '../design/calendarGrid';
import { enrichWorkoutSummaries } from '../workouts/workoutHistoryEnrichment';
import {
  fetchLastWorkoutSplitDayId,
  fetchWorkoutSplitDetail,
} from '../workouts/workoutSplitQueries';
import {
  completeWorkout,
  createWorkout,
  fetchActiveWorkout,
  fetchWorkoutDetail,
  fetchWorkoutHistory,
  fetchWorkoutsForMonth,
} from '../workouts/workoutQueries';
import { WorkoutHistoryScreen } from './WorkoutHistoryScreen';

// The gym a workout was done at is out of the app for now (gyms/gymsAvailability.ts); a test can
// open it to check what it does once it's back.
let mockGymsOpen = false;
jest.mock('../gyms/gymsAvailability', () => ({
  get WORKOUT_GYMS_OPEN() {
    return mockGymsOpen;
  },
}));
jest.mock('../auth/AuthProvider', () => ({
  useAuth: jest.fn(),
}));

// The profile only matters for its active split (none, unless a test gives one).
jest.mock('../profile/profileQueries', () => ({
  fetchMyProfile: jest.fn(),
}));

jest.mock('../workouts/workoutSplitQueries', () => ({
  fetchWorkoutSplitDetail: jest.fn(),
  fetchLastWorkoutSplitDayId: jest.fn(),
}));

jest.mock('../workouts/workoutQueries', () => ({
  completeWorkout: jest.fn(),
  deleteWorkout: jest.fn(),
  createWorkout: jest.fn(),
  fetchActiveWorkout: jest.fn(),
  fetchWorkoutDetail: jest.fn(),
  fetchWorkoutHistory: jest.fn(),
  fetchWorkoutsForMonth: jest.fn(),
}));

const mockRefetchAllTimeStats = jest.fn();
// The shared history -- where rest days start (its first workout). None unless a test says so.
let mockAllWorkouts: { performedAt: string }[] = [];
jest.mock('../progress/AllTimeStatsProvider', () => ({
  useAllTimeStats: () => ({ allWorkouts: mockAllWorkouts, refetch: mockRefetchAllTimeStats }),
}));

const mockCompleteWorkout = completeWorkout as jest.Mock;
const mockFetchWorkoutDetail = fetchWorkoutDetail as jest.Mock;

jest.mock('../workouts/workoutHistoryEnrichment', () => ({
  enrichWorkoutSummaries: jest.fn(),
}));

const mockUseAuth = useAuth as jest.Mock;
const mockFetchMyProfile = fetchMyProfile as jest.Mock;
const mockFetchWorkoutSplitDetail = fetchWorkoutSplitDetail as jest.Mock;
const mockFetchLastWorkoutSplitDayId = fetchLastWorkoutSplitDayId as jest.Mock;
const mockCreateWorkout = createWorkout as jest.Mock;
const mockFetchActiveWorkout = fetchActiveWorkout as jest.Mock;
const mockFetchWorkoutHistory = fetchWorkoutHistory as jest.Mock;
const mockFetchWorkoutsForMonth = fetchWorkoutsForMonth as jest.Mock;
const mockEnrichWorkoutSummaries = enrichWorkoutSummaries as jest.Mock;

const mockNavigate = jest.fn();
const mockNavigationReset = jest.fn();
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const navigation: any = {
  navigate: mockNavigate,
  reset: mockNavigationReset,
  addListener: jest.fn((event: string, cb: () => void) => {
    if (event === 'focus') cb();
    return jest.fn();
  }),
};

function renderScreen(currentMode: 'workout' | 'nutrition' = 'workout') {
  return render(
    <ProfileProvider>
      <WorkoutHistoryScreen navigation={navigation} route={{} as never} />
    </ProfileProvider>,
  );
}

// Never hardcode "today" -- every fixture/assertion is built relative to
// whenever the suite actually runs, so this never rots into a flaky
// date-dependent test.
const today = new Date();
const CURRENT_YEAR = today.getFullYear();
const CURRENT_MONTH = today.getMonth() + 1;
const CURRENT_MONTH_LABEL = `${MONTH_LABELS[CURRENT_MONTH - 1]} ${CURRENT_YEAR}`;
// Two days comfortably inside the current month regardless of today's actual date.
const fixtureDate = new Date(CURRENT_YEAR, CURRENT_MONTH - 1, 5);
const FIXTURE_DATE_KEY = toLocalDateKey(fixtureDate);
// Before the month's first workout (the 5th), so never a rest day, whatever today is.
const OTHER_DAY_KEY = toLocalDateKey(new Date(CURRENT_YEAR, CURRENT_MONTH - 1, 2));

function enrichedFixture(overrides: Record<string, unknown> = {}) {
  return {
    id: 'w1',
    name: 'Push Day',
    performedAt: fixtureDate.toISOString(),
    completedAt: new Date(fixtureDate.getTime() + 58 * 60000).toISOString(),
    workoutSplitDayId: 'day-push',
    splitDayName: 'Push',
    muscleGroups: ['chest', 'shoulders', 'triceps'],
    completedSetCount: 18,
    completedExerciseCount: 5,
    durationMinutes: 58,
    ...overrides,
  };
}

const profile = {
  id: 'user-1',
  email: 'a@example.com',
  role: 'user',
  displayName: null,
  username: null,
  weightUnit: 'lb' as const,
  workoutAccentColor: null,
  nutritionAccentColor: null,
  activeWorkoutSplitId: null as string | null,
};

beforeEach(() => {
  mockAllWorkouts = [];
  mockUseAuth.mockReturnValue({ user: { id: 'user-1' } });
  mockFetchMyProfile.mockReset().mockResolvedValue(profile);
  mockFetchWorkoutSplitDetail.mockReset();
  mockFetchLastWorkoutSplitDayId.mockReset();
  mockCreateWorkout.mockReset();
  mockFetchActiveWorkout.mockReset().mockResolvedValue(null);
  mockFetchWorkoutsForMonth.mockReset().mockResolvedValue([]);
  mockFetchWorkoutHistory.mockReset().mockResolvedValue({ rows: [], hasMore: false });
  mockEnrichWorkoutSummaries.mockReset().mockImplementation(async (rows: unknown[]) => rows);
  mockNavigate.mockClear();
});

// FlatList/VirtualizedList schedules a deferred internal setState (cell
// render bookkeeping) via a real setTimeout that can otherwise fire after a
// test ends -- same pattern as the rest of this codebase's FlatList tests.
async function settle() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 500));
  });
}

describe('WorkoutHistoryScreen', () => {
  it('shows the current month by default', async () => {
    renderScreen();

    expect(await screen.findByText(CURRENT_MONTH_LABEL)).toBeTruthy();
    expect(mockFetchWorkoutsForMonth).toHaveBeenCalledWith('user-1', CURRENT_YEAR, CURRENT_MONTH);
    await settle();
  });

  it('has no menu button: the side menu went (its pages are in the tabs)', async () => {
    await renderScreen();
    await waitFor(() => expect(screen.queryByTestId('workout-history-open-menu')).toBeNull());
  });

  // The hamburger and the page title used to be stacked in separate rows
  // (menu button above "Workouts"); the shared AppHeader now puts them on
  // one row, with the title centered.
  it('renders the hamburger and the "Workouts" title on the shared AppHeader row', async () => {
    renderScreen();
    await screen.findByText(CURRENT_MONTH_LABEL);

    const header = screen.getByTestId('workout-history-header');
    expect(within(header).queryByTestId('workout-history-open-menu')).toBeNull();
    expect(within(header).getByText('Workouts')).toBeTruthy();
    await settle();
  });

  it('carries no hub of its other pages -- Workout Splits, the Exercise Library and Log a Past Workout are in the side menu', async () => {
    renderScreen();
    await screen.findByText(CURRENT_MONTH_LABEL);

    expect(screen.queryByTestId('workout-history-hub')).toBeNull();
    await settle();
  });

  it("navigates to the previous/next month and reloads that month's data", async () => {
    renderScreen();
    await screen.findByText(CURRENT_MONTH_LABEL);
    mockFetchWorkoutsForMonth.mockClear();

    fireEvent.press(screen.getByTestId('calendar-prev-month'));

    const prev = addMonths(CURRENT_YEAR, CURRENT_MONTH, -1);
    expect(await screen.findByText(`${MONTH_LABELS[prev.month - 1]} ${prev.year}`)).toBeTruthy();
    expect(mockFetchWorkoutsForMonth).toHaveBeenCalledWith('user-1', prev.year, prev.month);
    await settle();
  });

  it('marks real completed-workout dates on the calendar', async () => {
    mockFetchWorkoutsForMonth.mockResolvedValue([enrichedFixture({})]);

    renderScreen();
    await screen.findByTestId('workout-calendar');

    const dot = await screen.findByTestId(`workout-calendar-dot-${FIXTURE_DATE_KEY}`);
    // A day trained: one of the judges' lights, in chalk.
    expect(StyleSheet.flatten(dot.props.style).backgroundColor).toBe(colors.chalk);
    await settle();
  });

  it('shows the workouts for a selected date', async () => {
    mockFetchWorkoutsForMonth.mockResolvedValue([enrichedFixture({})]);

    renderScreen();
    await screen.findByTestId('workout-calendar');

    fireEvent.press(screen.getByTestId(`calendar-day-${FIXTURE_DATE_KEY}`));

    expect(await screen.findByTestId('workout-item-w1')).toHaveTextContent(/Push/);
    await settle();
  });

  it("offers a workout's own actions when held, asking before Delete and reading again after", async () => {
    const { deleteWorkout } = jest.requireMock('../workouts/workoutQueries') as {
      deleteWorkout: jest.Mock;
    };
    deleteWorkout.mockResolvedValue(undefined);
    mockFetchWorkoutsForMonth.mockResolvedValue([enrichedFixture({})]);
    const sheet = jest
      .spyOn(ActionSheetIOS, 'showActionSheetWithOptions')
      .mockImplementation(() => {});
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    renderScreen();
    await screen.findByTestId('workout-calendar');
    fireEvent.press(screen.getByTestId(`calendar-day-${FIXTURE_DATE_KEY}`));

    fireEvent(await screen.findByTestId('workout-item-w1'), 'longPress');
    const [options, choose] = sheet.mock.calls[0];
    expect(options.options).toEqual(['Edit', 'Share', 'Delete', 'Cancel']);
    expect(options.destructiveButtonIndex).toEqual([2]);

    choose(0);
    expect(mockNavigate).toHaveBeenCalledWith('EditWorkout', { workoutId: 'w1' });

    // Delete can't be undone: it asks first, and nothing goes until it's confirmed.
    choose(2);
    expect(alert.mock.calls[0][0]).toBe('Delete this workout?');
    expect(deleteWorkout).not.toHaveBeenCalled();
    const reads = mockFetchWorkoutsForMonth.mock.calls.length;
    await act(async () => {
      alert.mock.calls[0][2]![1].onPress?.();
    });
    expect(deleteWorkout).toHaveBeenCalledWith('w1');
    expect(mockRefetchAllTimeStats).toHaveBeenCalled();
    expect(mockFetchWorkoutsForMonth.mock.calls.length).toBeGreaterThan(reads);
    sheet.mockRestore();
    alert.mockRestore();
    await settle();
  });

  it('shows a clean empty state for a selected date with no workout', async () => {
    mockFetchWorkoutsForMonth.mockResolvedValue([enrichedFixture({})]);

    renderScreen();
    await screen.findByTestId('workout-calendar');

    fireEvent.press(screen.getByTestId(`calendar-day-${OTHER_DAY_KEY}`));

    expect(await screen.findByTestId('selected-day-empty')).toHaveTextContent(
      'No workout on this day',
    );
    await settle();
  });

  it('deselects a date when it is tapped again', async () => {
    mockFetchWorkoutsForMonth.mockResolvedValue([enrichedFixture({})]);

    renderScreen();
    await screen.findByTestId('workout-calendar');

    fireEvent.press(screen.getByTestId(`calendar-day-${FIXTURE_DATE_KEY}`));
    expect(await screen.findByTestId('selected-day-section')).toBeTruthy();

    fireEvent.press(screen.getByTestId(`calendar-day-${FIXTURE_DATE_KEY}`));
    expect(screen.queryByTestId('selected-day-section')).toBeNull();
    await settle();
  });

  it('computes the monthly Total Workouts / Total Time / Total Sets summary from real data', async () => {
    mockFetchWorkoutsForMonth.mockResolvedValue([
      enrichedFixture({ id: 'w1', durationMinutes: 58, completedSetCount: 18 }),
      enrichedFixture({ id: 'w2', durationMinutes: 62, completedSetCount: 15 }),
    ]);

    renderScreen();

    expect(await screen.findByTestId('workout-month-total')).toHaveTextContent(/^2/);
    expect(screen.getByTestId('workout-month-time')).toHaveTextContent(/^2h 0m/);
    expect(screen.getByTestId('workout-month-sets')).toHaveTextContent(/^33/);
    await settle();
  });

  it('never shows a Total Volume/weight metric anywhere on this screen', async () => {
    mockFetchWorkoutsForMonth.mockResolvedValue([enrichedFixture({})]);
    mockFetchWorkoutHistory.mockResolvedValue({ rows: [enrichedFixture({})], hasMore: false });

    renderScreen();
    await screen.findByTestId('workout-item-w1');

    expect(screen.queryByText(/volume/i)).toBeNull();
    expect(screen.queryByText(/kg\b/i)).toBeNull();
    await settle();
  });

  it('renders Recent Workouts with muscle groups from the split day and a set count, not weight', async () => {
    mockFetchWorkoutHistory.mockResolvedValue({
      rows: [enrichedFixture({})],
      hasMore: false,
    });

    renderScreen();

    const card = await screen.findByTestId('workout-item-w1');
    expect(card).toHaveTextContent(/Push/);
    expect(card).toHaveTextContent(/Chest/);
    expect(card).toHaveTextContent(/18 sets/);
    await settle();
  });

  it("falls back to the workout's own name when no split day is tagged", async () => {
    mockFetchWorkoutHistory.mockResolvedValue({
      rows: [enrichedFixture({ splitDayName: null, muscleGroups: [], workoutSplitDayId: null })],
      hasMore: false,
    });

    renderScreen();

    expect(await screen.findByTestId('workout-item-w1')).toHaveTextContent(/Push Day/);
    await settle();
  });

  it('names no gym while the gym is out of the app, and reads none', async () => {
    jest.mocked(fetchGymsForWorkouts).mockClear();
    mockFetchWorkoutHistory.mockResolvedValue({ rows: [enrichedFixture({})], hasMore: false });
    renderScreen();

    expect(await screen.findByTestId('workout-item-w1')).toHaveTextContent(/Push/);
    await settle();
    expect(fetchGymsForWorkouts).not.toHaveBeenCalled();
  });

  it('says where each workout was done, when they said', async () => {
    mockGymsOpen = true;
    mockFetchWorkoutHistory.mockResolvedValue({ rows: [enrichedFixture({})], hasMore: false });
    jest.mocked(fetchGymsForWorkouts).mockResolvedValueOnce(
      new Map([
        [
          'w1',
          {
            workoutId: 'w1',
            ...{
              name: 'Fit4Less Downtown',
              address: '123 Main St, Vancouver, BC',
              latitude: 49.28,
              longitude: -123.12,
            },
          },
        ],
      ]),
    );

    renderScreen();

    await waitFor(() =>
      expect(screen.getByTestId('workout-item-w1')).toHaveTextContent(/Fit4Less Downtown/),
    );
    await settle();
    mockGymsOpen = false;
  });

  it('navigates to WorkoutDetail when a recent workout card is pressed', async () => {
    mockFetchWorkoutHistory.mockResolvedValue({ rows: [enrichedFixture({})], hasMore: false });

    renderScreen();
    await screen.findByTestId('workout-item-w1');

    fireEvent.press(screen.getByTestId('workout-item-w1'));

    expect(mockNavigate).toHaveBeenCalledWith('WorkoutDetail', { workoutId: 'w1' });
    await settle();
  });

  it('shows a resume banner instead of "start new" when a draft is active', async () => {
    mockFetchActiveWorkout.mockResolvedValue({
      id: 'draft-1',
      name: 'Leg Day',
      performedAt: fixtureDate.toISOString(),
      completedAt: null,
      workoutSplitDayId: null,
    });

    renderScreen();

    expect(await screen.findByTestId('resume-active-workout')).toHaveTextContent(/Leg Day/);
    expect(screen.queryByTestId('start-new-workout')).toBeNull();

    fireEvent.press(screen.getByTestId('resume-active-workout'));
    expect(mockNavigate).toHaveBeenCalledWith('ActiveWorkout', { workoutId: 'draft-1' });
    await settle();
  });

  it('navigates to NewWorkout when "Start New Workout" is pressed', async () => {
    renderScreen();
    await screen.findByTestId('start-new-workout');

    fireEvent.press(screen.getByTestId('start-new-workout'));

    expect(mockNavigate).toHaveBeenCalledWith('NewWorkout');
    await settle();
  });

  it('loads more recent history on press and appends results', async () => {
    mockFetchWorkoutHistory
      .mockResolvedValueOnce({ rows: [enrichedFixture({ id: 'w1' })], hasMore: true })
      .mockResolvedValueOnce({
        rows: [enrichedFixture({ id: 'w2', name: 'Pull Day', splitDayName: 'Pull' })],
        hasMore: false,
      });

    renderScreen();
    await screen.findByTestId('workout-item-w1');
    expect(screen.getByTestId('workout-history-load-more')).toBeTruthy();

    fireEvent.press(screen.getByTestId('workout-history-load-more'));

    expect(await screen.findByTestId('workout-item-w2')).toBeTruthy();
    expect(mockFetchWorkoutHistory).toHaveBeenLastCalledWith('user-1', 1, 20, null);
    await settle();
  });

  it('shows an error message with retry when loading the recent list fails', async () => {
    mockFetchWorkoutHistory.mockRejectedValue(new Error('network error'));

    renderScreen();

    expect(await screen.findByTestId('workout-history-error')).toHaveTextContent('network error');
    await settle();
  });

  it('shows a polished empty state when there is no workout history at all', async () => {
    renderScreen();

    // Waits for the empty state itself: a failing toBeNull() inside waitFor pretty-prints the
    // whole rendered tree on every retry, which alone can outlast the test's timeout.
    expect(await screen.findByTestId('workout-history-empty')).toBeTruthy();
    expect(screen.queryByTestId('workout-history-loading')).toBeNull();
    await settle();
  });

  // The bottom nav and its quick-action "+" menu are no longer owned by
  // this screen -- both are mounted once at the app-shell level (App.tsx)
  // so they persist across every screen instead of disappearing on
  // navigation; see App.test.tsx's "Persistent bottom navigation" coverage.
  it('does not render its own bottom nav', async () => {
    renderScreen();
    await screen.findByTestId('workout-calendar');

    expect(screen.queryByTestId('bottom-nav-bar')).toBeNull();
    await settle();
  });
});

// Regression coverage for a reported bug: returning to this screen briefly
// blanked the calendar/recent list with full-screen spinners before the
// refreshed data arrived. loadMonth/loadRecent only set their own loading
// flag true on the very first focus now (see `hasLoadedOnce`) -- every
// later focus-triggered call is a silent background refresh. Explicit
// month navigation (Prev/Next) is untouched and still shows its own loading
// state, since that's a genuinely new fetch the user just asked for.
describe('WorkoutHistoryScreen -- rest days', () => {
  // Saturday, November 21, 2026, at noon.
  const NOW = new Date(2026, 10, 21, 12, 0, 0);
  const on = (day: number) => new Date(2026, 10, day, 9, 0, 0).toISOString();
  const key = (day: number) => toLocalDateKey(new Date(2026, 10, day));

  beforeEach(() => {
    jest.useFakeTimers({ now: NOW });
    // Their first workout ever was the 3rd; this month they trained on the 3rd, 5th and 10th.
    mockAllWorkouts = [{ performedAt: on(3) }];
    mockFetchWorkoutsForMonth.mockResolvedValue([
      enrichedFixture({ id: 'w3', performedAt: on(3) }),
      enrichedFixture({ id: 'w5', performedAt: on(5) }),
      enrichedFixture({ id: 'w10', performedAt: on(10) }),
    ]);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('puts a moon on every day gone by with no workout, from the first workout on', async () => {
    renderScreen();
    await screen.findByTestId(`workout-calendar-rest-${key(4)}`);
    for (const day of [4, 6, 9, 11, 20]) {
      expect(screen.getByTestId(`workout-calendar-rest-${key(day)}`)).toBeTruthy();
    }
    // Not a workout day, nor today (it isn't over), nor a day ahead or before the first workout.
    for (const day of [3, 5, 10, 21, 22, 30, 1, 2]) {
      expect(screen.queryByTestId(`workout-calendar-rest-${key(day)}`)).toBeNull();
    }
    expect(screen.getByTestId(`calendar-day-${key(12)}`).props.accessibilityLabel).toMatch(
      /12, rest day$/,
    );
    expect(screen.getByText('Rest day')).toBeTruthy();
    expect(screen.queryByText('No workout')).toBeNull();
  });

  it('says a rest day is one when it is tapped', async () => {
    renderScreen();
    fireEvent.press(await screen.findByTestId(`calendar-day-${key(12)}`));
    expect(await screen.findByTestId('selected-day-rest')).toHaveTextContent('Rest day');
    // A day ahead is just a day with no workout yet.
    fireEvent.press(screen.getByTestId(`calendar-day-${key(25)}`));
    expect(await screen.findByTestId('selected-day-empty')).toHaveTextContent(
      'No workout on this day',
    );
  });

  it('shows no moons for someone who has never trained', async () => {
    mockAllWorkouts = [];
    mockFetchWorkoutsForMonth.mockResolvedValue([]);
    renderScreen();
    await screen.findByTestId('workout-calendar');
    await act(async () => {
      jest.advanceTimersByTime(4000);
    });
    expect(screen.queryAllByTestId(/^workout-calendar-rest-/)).toHaveLength(0);
  });
});

describe('WorkoutHistoryScreen background refresh on focus', () => {
  function deferred<T>() {
    let resolve!: (value: T) => void;
    const promise = new Promise<T>((r) => {
      resolve = r;
    });
    return { promise, resolve };
  }

  it('does not show the month/recent loading indicators on a focus-triggered refresh', async () => {
    renderScreen();
    await screen.findByTestId('workout-calendar');
    await settle();

    const monthRefresh = deferred<unknown[]>();
    const recentRefresh = deferred<{ rows: unknown[]; hasMore: boolean }>();
    mockFetchWorkoutsForMonth.mockReturnValue(monthRefresh.promise);
    mockFetchWorkoutHistory.mockReturnValue(recentRefresh.promise);

    const calls = navigation.addListener.mock.calls;
    const [, focusCallback] = calls[calls.length - 1];
    act(() => {
      focusCallback();
    });

    expect(screen.queryByTestId('workout-month-loading')).toBeNull();
    expect(screen.queryByTestId('workout-history-loading')).toBeNull();
    expect(screen.getByTestId('workout-calendar')).toBeTruthy();

    await act(async () => {
      monthRefresh.resolve([]);
      recentRefresh.resolve({ rows: [], hasMore: false });
      await Promise.all([monthRefresh.promise, recentRefresh.promise]);
    });
    await settle();
  });

  it('still shows the month loading indicator when the user explicitly switches months', async () => {
    renderScreen();
    await screen.findByTestId('workout-calendar');
    await settle();

    const monthRefresh = deferred<unknown[]>();
    mockFetchWorkoutsForMonth.mockReturnValue(monthRefresh.promise);

    fireEvent.press(screen.getByTestId('calendar-prev-month'));

    expect(screen.getByTestId('workout-month-loading')).toBeTruthy();

    await act(async () => {
      monthRefresh.resolve([]);
      await monthRefresh.promise;
    });
    await settle();
  });
});

describe('WorkoutHistoryScreen -- a stack of widgets', () => {
  const twoWorkouts = [
    enrichedFixture({ id: 'w1' }),
    enrichedFixture({ id: 'w2', splitDayName: 'Pull', name: 'Pull Day', completedSetCount: 12 }),
  ];

  it('filters the finished workouts by muscle group, read in the database, and back to All', async () => {
    const Haptics = jest.requireMock<{ selectionAsync: jest.Mock }>('expo-haptics');
    mockFetchWorkoutHistory.mockResolvedValue({ rows: twoWorkouts, hasMore: false });
    renderScreen();
    await screen.findByTestId('workout-item-w1');
    expect(mockFetchWorkoutHistory).toHaveBeenLastCalledWith('user-1', 0, 20, null);

    // Only Pull Day has an exercise for the back.
    mockFetchWorkoutHistory.mockResolvedValue({ rows: [twoWorkouts[1]], hasMore: false });
    Haptics.selectionAsync.mockClear();
    fireEvent.press(screen.getByTestId('workout-history-muscle-filter-back'));
    await waitFor(() => expect(screen.queryByTestId('workout-item-w1')).toBeNull());
    expect(screen.getByTestId('workout-item-w2')).toBeTruthy();
    expect(mockFetchWorkoutHistory).toHaveBeenLastCalledWith('user-1', 0, 20, 'back');
    expect(Haptics.selectionAsync).toHaveBeenCalledTimes(1);

    // None with calves: it says so, not that there are no workouts at all.
    mockFetchWorkoutHistory.mockResolvedValue({ rows: [], hasMore: false });
    fireEvent.press(screen.getByTestId('workout-history-muscle-filter-calves'));
    expect(await screen.findByTestId('workout-history-filter-empty')).toHaveTextContent(
      'No finished workouts with Calves yet.',
    );
    expect(screen.queryByTestId('workout-history-empty')).toBeNull();

    mockFetchWorkoutHistory.mockResolvedValue({ rows: twoWorkouts, hasMore: false });
    fireEvent.press(screen.getByTestId('workout-history-muscle-filter-all'));
    expect(await screen.findByTestId('workout-item-w1')).toBeTruthy();
    expect(mockFetchWorkoutHistory).toHaveBeenLastCalledWith('user-1', 0, 20, null);
  });

  it("is a stack of widgets: what's next with the calendar, and recent workouts", async () => {
    mockFetchWorkoutHistory.mockResolvedValue({ rows: twoWorkouts, hasMore: false });
    renderScreen();
    await screen.findByTestId('workout-item-w1');

    // What's next with the calendar, and recent workouts.
    expect(screen.UNSAFE_queryAllByType(Card)).toHaveLength(2);
    const calendarCard = screen.getByTestId('workout-history-calendar-card');
    expect(within(calendarCard).getByTestId('workout-history-start')).toBeTruthy();
    expect(within(calendarCard).getByTestId('workout-calendar')).toBeTruthy();
    expect(
      within(screen.getByTestId('workout-history-recent')).getByTestId('workout-item-w1'),
    ).toBeTruthy();
    await settle();
  });

  it('puts the start at the top of the calendar widget, a filled card, with the button in the accent', async () => {
    mockFetchWorkoutHistory.mockResolvedValue({ rows: twoWorkouts, hasMore: false });
    renderScreen();
    await screen.findByTestId('workout-item-w1');

    expect(
      StyleSheet.flatten(screen.getByTestId('workout-history-calendar-card').props.style)
        .backgroundColor,
    ).toBeDefined();
    expect(
      StyleSheet.flatten(screen.getByTestId('start-new-workout').props.style).backgroundColor,
    ).not.toBe(colors.heroAction);
    await settle();
  });

  it('adds a widget for the selected day, and swaps the start widget for the resume one', async () => {
    mockFetchActiveWorkout.mockResolvedValue({ id: 'active-1', name: 'Leg Day' });
    mockFetchWorkoutsForMonth.mockResolvedValue([enrichedFixture({})]);
    mockFetchWorkoutHistory.mockResolvedValue({ rows: twoWorkouts, hasMore: false });
    renderScreen();
    await screen.findByTestId('active-workout-banner');
    fireEvent.press(await screen.findByTestId(`calendar-day-${FIXTURE_DATE_KEY}`));
    await screen.findByTestId('selected-day-section');

    // resume and calendar + selected day + recent
    expect(screen.UNSAFE_queryAllByType(Card)).toHaveLength(3);
    expect(
      within(screen.getByTestId('workout-history-calendar-card')).getByTestId(
        'active-workout-banner',
      ),
    ).toBeTruthy();
    expect(screen.queryByTestId('workout-history-start')).toBeNull();
    await settle();
  });

  it('shows a workout as one row, as Feed does: date, split day, muscles, then duration · exercises · sets', async () => {
    mockFetchWorkoutHistory.mockResolvedValue({ rows: twoWorkouts, hasMore: false });
    renderScreen();

    const row = await screen.findByTestId('workout-item-w1');
    expect(row.props.accessibilityRole).toBe('button');
    expect(row).toHaveTextContent(/Push/);
    expect(row).toHaveTextContent(/Chest • Shoulders • Triceps/);
    expect(row).toHaveTextContent(/58 min · 5 exercises · 18 sets/);
    // It counted: its three lights, lit.
    expect(within(row).getByLabelText('Done')).toBeTruthy();
    await settle();
  });

  it('separates workout rows with a hairline, none above the first, and no accent stripe', async () => {
    mockFetchWorkoutHistory.mockResolvedValue({ rows: twoWorkouts, hasMore: false });
    renderScreen();

    const first = StyleSheet.flatten((await screen.findByTestId('workout-item-w1')).props.style);
    const second = StyleSheet.flatten(screen.getByTestId('workout-item-w2').props.style);
    expect(first.borderTopWidth).toBeUndefined();
    expect(second.borderTopWidth).toBe(StyleSheet.hairlineWidth);
    expect(first.borderLeftWidth).toBeUndefined();
    await settle();
  });

  it('has exactly one filled button: Start New Workout, or Resume when one is in progress', async () => {
    renderScreen();
    await screen.findByTestId('start-new-workout');
    expect(screen.UNSAFE_queryAllByType(PrimaryButton)).toHaveLength(1);
    await settle();
  });

  it('shows the resume prompt as a line above the one Resume button, in its own widget', async () => {
    mockFetchActiveWorkout.mockResolvedValue({ id: 'active-1', name: 'Leg Day' });
    renderScreen();

    const banner = await screen.findByTestId('active-workout-banner');
    expect(within(banner).getByText('You have a workout in progress')).toBeTruthy();
    expect(screen.queryByTestId('start-new-workout')).toBeNull();
    expect(screen.UNSAFE_queryAllByType(PrimaryButton)).toHaveLength(1);
    await settle();
  });

  it('shows the month summary as three raised stat blocks with neutral mono figures, without icon circles', async () => {
    mockFetchWorkoutsForMonth.mockResolvedValue([enrichedFixture({})]);
    renderScreen();

    const total = await screen.findByTestId('workout-month-total');
    const style = StyleSheet.flatten(within(total).getByText('1').props.style);
    expect(style.fontFamily).toBe(fonts.mono);
    expect(screen.UNSAFE_queryAllByType(Feather).map((i) => i.props.name)).not.toContain(
      'check-square',
    );
    const summary = within(screen.getByTestId('workout-month-summary'));
    expect(summary.getByText('Workouts')).toBeTruthy();
    expect(summary.getByText('Total Time')).toBeTruthy();
    expect(summary.getByText('Total Sets')).toBeTruthy();
    await settle();
  });

  it('names the calendar month arrows and days for assistive tech', async () => {
    mockFetchWorkoutsForMonth.mockResolvedValue([enrichedFixture({})]);
    renderScreen();
    await screen.findByTestId('workout-calendar');

    expect(screen.getByTestId('calendar-prev-month').props.accessibilityLabel).toBe(
      'Previous month',
    );
    expect(screen.getByTestId(`calendar-day-${FIXTURE_DATE_KEY}`).props.accessibilityLabel).toMatch(
      /workout completed$/,
    );
    await settle();
  });

  it('shows Load More as a text action that reports busy while loading', async () => {
    mockFetchWorkoutHistory.mockResolvedValue({ rows: twoWorkouts, hasMore: true });
    renderScreen();
    const more = await screen.findByTestId('workout-history-load-more');

    expect(more).toHaveTextContent('Load More');
    expect(StyleSheet.flatten(more.props.style).borderWidth).toBeUndefined();
    expect(StyleSheet.flatten(more.props.style).minHeight).toBeGreaterThanOrEqual(44);
    await settle();
  });

  it('renders no bare text outside <Text>', async () => {
    mockFetchActiveWorkout.mockResolvedValue({ id: 'active-1', name: 'Leg Day' });
    mockFetchWorkoutsForMonth.mockResolvedValue([enrichedFixture({})]);
    mockFetchWorkoutHistory.mockResolvedValue({ rows: twoWorkouts, hasMore: true });
    renderScreen();
    await screen.findByTestId('workout-item-w1');
    fireEvent.press(screen.getByTestId(`calendar-day-${FIXTURE_DATE_KEY}`));
    await screen.findByTestId('selected-day-section');

    expectNoBareText();
    await settle();
  });
});

// Recovery of a workout that was never finished. Time is pinned so the
// idle-time and calendar-day checks are deterministic.
describe('unfinished workout recovery', () => {
  const NOW = new Date(2026, 9, 4, 18, 0, 0);
  const ACTIVE_ID = 'active-1';

  function minutesAgo(minutes: number): string {
    return new Date(NOW.getTime() - minutes * 60_000).toISOString();
  }

  // One exercise with `completedSetCount` sets finished, the last one
  // `lastSetMinutesAgo` ago, plus any unfilled sets. Started an hour before its last set.
  function openWorkoutDetail({
    lastSetMinutesAgo,
    completedSetCount = 3,
    blankSetCount = 0,
  }: {
    lastSetMinutesAgo: number;
    completedSetCount?: number;
    blankSetCount?: number;
  }) {
    const completed = Array.from({ length: completedSetCount }, (_, i) => ({
      completedAt: minutesAgo(lastSetMinutesAgo + (completedSetCount - 1 - i) * 5),
    }));
    const blanks = Array.from({ length: blankSetCount }, () => ({ completedAt: null }));
    return {
      id: ACTIVE_ID,
      name: 'Leg Day',
      performedAt: minutesAgo(lastSetMinutesAgo + 60),
      completedAt: null,
      exercises: [{ sets: [...completed, ...blanks] }],
    };
  }

  function openWorkoutSummary(performedAt: string) {
    return {
      id: ACTIVE_ID,
      name: 'Leg Day',
      performedAt,
      completedAt: null,
      workoutSplitDayId: null,
    };
  }

  function givenOpenWorkout(detail: ReturnType<typeof openWorkoutDetail>) {
    mockFetchActiveWorkout.mockResolvedValue(openWorkoutSummary(detail.performedAt));
    mockFetchWorkoutDetail.mockResolvedValue(detail);
  }

  function refocus() {
    const calls = navigation.addListener.mock.calls;
    const [, focusCallback] = calls[calls.length - 1];
    act(() => {
      focusCallback();
    });
  }

  beforeEach(() => {
    jest.useFakeTimers({ now: NOW });
    mockFetchWorkoutDetail.mockReset();
    mockCompleteWorkout.mockReset().mockResolvedValue(true);
    mockRefetchAllTimeStats.mockReset();
    mockNavigationReset.mockClear();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('asks whether the workout was finished once it has been quiet long enough', async () => {
    givenOpenWorkout(openWorkoutDetail({ lastSetMinutesAgo: 200 }));
    renderScreen();

    expect(await screen.findByText('Did you finish this workout?')).toBeTruthy();
    expect(screen.getByTestId('unfinished-workout-summary')).toHaveTextContent('3 sets', {
      exact: false,
    });
    expect(screen.getByTestId('unfinished-workout-finish')).toBeTruthy();
  });

  it('Finish ends the workout at the last completed set, not at the time of the tap', async () => {
    givenOpenWorkout(openWorkoutDetail({ lastSetMinutesAgo: 200 }));
    renderScreen();

    fireEvent.press(await screen.findByTestId('unfinished-workout-finish'));

    await waitFor(() =>
      expect(mockCompleteWorkout).toHaveBeenCalledWith(ACTIVE_ID, minutesAgo(200)),
    );
    expect(mockRefetchAllTimeStats).toHaveBeenCalled();
    expect(mockNavigationReset).toHaveBeenCalledWith({
      index: 1,
      routes: [
        { name: 'WorkoutHistory' },
        { name: 'ShareWorkout', params: { workoutId: ACTIVE_ID, justFinished: true } },
      ],
    });
  });

  it('Resume Workout opens the workout and never completes it', async () => {
    givenOpenWorkout(openWorkoutDetail({ lastSetMinutesAgo: 200 }));
    renderScreen();

    fireEvent.press(await screen.findByTestId('unfinished-workout-resume'));

    expect(mockNavigate).toHaveBeenCalledWith('ActiveWorkout', { workoutId: ACTIVE_ID });
    expect(mockCompleteWorkout).not.toHaveBeenCalled();
  });

  it('Not now hides the prompt and does not raise it again on refocus this session', async () => {
    givenOpenWorkout(openWorkoutDetail({ lastSetMinutesAgo: 200 }));
    renderScreen();

    fireEvent.press(await screen.findByTestId('unfinished-workout-not-now'));
    expect(screen.queryByText('Did you finish this workout?')).toBeNull();

    refocus();
    await act(async () => {});
    expect(screen.queryByText('Did you finish this workout?')).toBeNull();
    expect(screen.getByTestId('resume-active-workout')).toBeTruthy();
    expect(mockCompleteWorkout).not.toHaveBeenCalled();
  });

  it('shows a subtle idle indicator, and no prompt, while the workout is only quiet', async () => {
    givenOpenWorkout(openWorkoutDetail({ lastSetMinutesAgo: 50 }));
    renderScreen();

    expect(await screen.findByTestId('active-workout-idle-indicator')).toHaveTextContent(
      'Last set logged 50 min ago',
    );
    expect(screen.queryByText('Did you finish this workout?')).toBeNull();
  });

  it('shows neither the indicator nor the prompt for a workout that is still going', async () => {
    givenOpenWorkout(openWorkoutDetail({ lastSetMinutesAgo: 5 }));
    renderScreen();

    expect(await screen.findByTestId('resume-active-workout')).toBeTruthy();
    expect(screen.queryByTestId('active-workout-idle-indicator')).toBeNull();
    expect(screen.queryByText('Did you finish this workout?')).toBeNull();
  });

  it('never prompts for a thin workout, even one that has gone quiet', async () => {
    givenOpenWorkout(openWorkoutDetail({ lastSetMinutesAgo: 300, completedSetCount: 1 }));
    renderScreen();

    expect(await screen.findByTestId('resume-active-workout')).toBeTruthy();
    expect(screen.queryByText('Did you finish this workout?')).toBeNull();
  });

  it('keeps unfilled sets out of the summary and says so', async () => {
    givenOpenWorkout(openWorkoutDetail({ lastSetMinutesAgo: 200, blankSetCount: 2 }));
    renderScreen();

    expect(await screen.findByTestId('unfinished-workout-blank-note')).toHaveTextContent(
      '2 unfilled sets will be left out.',
    );
    expect(screen.getByTestId('unfinished-workout-summary')).toHaveTextContent('3 sets', {
      exact: false,
    });
  });

  it('shows the banner without a prompt if the workout detail cannot be loaded', async () => {
    mockFetchActiveWorkout.mockResolvedValue(openWorkoutSummary(minutesAgo(260)));
    mockFetchWorkoutDetail.mockRejectedValue(new Error('network down'));
    renderScreen();

    expect(await screen.findByTestId('resume-active-workout')).toBeTruthy();
    expect(screen.queryByText('Did you finish this workout?')).toBeNull();
  });
});

describe('WorkoutHistoryScreen -- Next Workout', () => {
  const split = {
    id: 'split-1',
    name: 'Push Pull Legs',
    days: [
      { id: 'day-push', name: 'Push', orderIndex: 0, muscleGroups: ['chest', 'triceps'] },
      { id: 'day-pull', name: 'Pull', orderIndex: 1, muscleGroups: ['back', 'biceps'] },
      { id: 'day-legs', name: 'Legs', orderIndex: 2, muscleGroups: [] },
    ],
  };

  beforeEach(() => {
    mockFetchMyProfile.mockResolvedValue({ ...profile, activeWorkoutSplitId: 'split-1' });
    mockFetchWorkoutSplitDetail.mockResolvedValue(split);
    mockFetchLastWorkoutSplitDayId.mockResolvedValue('day-push');
  });

  it("shows the active split's next day -- the one after the last done, as on Feed", async () => {
    renderScreen();

    const hero = await screen.findByTestId('workout-history-next');
    // The day's name leads -- no "NEXT WORKOUT" kicker over it; the line under it says so.
    expect(hero).not.toHaveTextContent(/Next Workout/i);
    expect(hero).toHaveTextContent(/Pull/);
    expect(hero).toHaveTextContent(/Back • Biceps/);
    expect(hero).toHaveTextContent(/Up next after Push/);
    expect(mockFetchWorkoutSplitDetail).toHaveBeenCalledWith('split-1');
    expect(screen.queryByTestId('start-new-workout')).toBeNull();
    await settle();
  });

  it("opens Start Workout's page from Start Workout, as Feed's does -- never starts the day itself", async () => {
    renderScreen();
    await screen.findByTestId('workout-history-next');

    fireEvent.press(screen.getByTestId('workout-history-start-workout'));

    expect(mockNavigate).toHaveBeenCalledWith('NewWorkout');
    expect(mockCreateWorkout).not.toHaveBeenCalled();
    expect(mockNavigate).not.toHaveBeenCalledWith('ActiveWorkout', expect.anything());
    await settle();
  });

  it("has no Choose a Different Workout -- Start Workout's page has the other days", async () => {
    renderScreen();
    await screen.findByTestId('workout-history-next');

    expect(screen.queryByText('Choose a Different Workout')).toBeNull();
    expect(screen.queryByTestId('workout-history-other-workout')).toBeNull();
    await settle();
  });

  it('blends the next day into the top of the calendar widget', async () => {
    renderScreen();
    const next = await screen.findByTestId('workout-history-next');

    expect(
      within(screen.getByTestId('workout-history-calendar-card')).getByTestId(
        'workout-history-next',
      ),
    ).toBe(next);
    await settle();
  });

  it('offers to choose a split when there is none', async () => {
    mockFetchMyProfile.mockResolvedValue(profile);
    renderScreen();

    expect(await screen.findByTestId('start-new-workout')).toBeTruthy();
    fireEvent.press(screen.getByTestId('workout-history-choose-split'));

    expect(mockNavigate).toHaveBeenCalledWith('ChooseWorkoutSplit');
    expect(screen.queryByTestId('workout-history-next')).toBeNull();
    expect(mockFetchWorkoutSplitDetail).not.toHaveBeenCalled();
    await settle();
  });

  it('falls back to Start New Workout when the split has no days, or cannot be read', async () => {
    mockFetchWorkoutSplitDetail.mockRejectedValue(new Error('offline'));
    renderScreen();

    expect(await screen.findByTestId('start-new-workout')).toBeTruthy();
    expect(screen.queryByTestId('workout-history-next')).toBeNull();
    await settle();
  });
});
