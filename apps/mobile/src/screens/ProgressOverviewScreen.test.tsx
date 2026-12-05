import { forgetShown } from '../lib/lastShown';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { Platform, StyleSheet } from 'react-native';
import { AppCard } from '../design/AppCard';
import { expectNoBareText } from '../testUtils/expectNoBareText';
import { useAuth } from '../auth/AuthProvider';
import { fetchFoodLogsForRange } from '../nutrition/foodLogQueries';
import { fetchNutritionGoals } from '../nutrition/nutritionGoalQueries';
import { NutritionGoalsProvider } from '../nutrition/NutritionGoalsProvider';
import { ProfileProvider } from '../profile/ProfileProvider';
import { fetchSummaryTraining } from '../progress/weeklySummaryQueries';
import {
  AllTimeStatsProvider,
  useAllTimeStats,
  type AllTimeStatsContextValue,
} from '../progress/AllTimeStatsProvider';
import { fetchAllCompletedWorkouts } from '../progress/progressStatsQueries';
import { fetchMuscleActivity } from '../progress/muscleActivityQueries';
import { fetchAllExerciseHistory } from '../workouts/allExerciseHistoryQueries';
import { fetchAllOneRepMaxes, fetchAllRepPRs } from '../workouts/prSummaryQueries';
import { ProgressOverviewScreen } from './ProgressOverviewScreen';
import {
  getRequestStatusForAuthorization,
  isHealthDataAvailable,
  queryStatisticsForQuantity,
} from '@kingstinct/react-native-healthkit';
import { updateSet } from '../workouts/workoutQueries';
import { fetchMyProfile } from '../profile/profileQueries';

// Health's tab, open for the tests of it; closed (as in the app for now) where a test says so.
const mockHealth = { open: true };
jest.mock('../lib/supabase', () => ({ supabase: {} }));
// Health (a development build's tab): what they said they use -- nothing yet, unless a test says.
let mockHealthSetup: Record<string, boolean> | null = null;
jest.mock('../health/data/useHealthSetup', () => ({
  useHealthSetup: () => ({ loaded: true, setup: mockHealthSetup, error: null, retry: jest.fn() }),
}));
jest.mock('../health/healthAvailability', () => ({
  get HEALTH_TAB_OPEN() {
    return mockHealth.open;
  },
}));
jest.mock('../profile/profileQueries', () => ({
  fetchMyProfile: jest.fn(),
}));

jest.mock('../auth/AuthProvider', () => ({
  useAuth: jest.fn(),
}));

jest.mock('../workouts/allExerciseHistoryQueries', () => ({
  fetchAllExerciseHistory: jest.fn(),
  groupByExercise: jest.requireActual('../workouts/exerciseHistoryGrouping').groupByExercise,
}));

jest.mock('../workouts/prSummaryQueries', () => ({
  fetchAllExerciseRecords: jest.fn().mockResolvedValue([]),
  fetchAllRepPRs: jest.fn(),
  fetchAllOneRepMaxes: jest.fn(),
}));

jest.mock('../workouts/workoutQueries', () => ({
  updateSet: jest.fn(),
}));

jest.mock('../progress/weeklySummaryQueries', () => ({
  fetchSummaryTraining: jest.fn(),
}));

jest.mock('../nutrition/foodLogQueries', () => ({
  fetchFoodLogsForRange: jest.fn(),
  fetchIntakeForRange: jest.fn().mockResolvedValue([]),
}));

jest.mock('../nutrition/nutritionGoalQueries', () => ({
  fetchNutritionGoals: jest.fn(),
}));

jest.mock('../progress/progressStatsQueries', () => ({
  fetchAllCompletedWorkouts: jest.fn(),
  // A workout with cardio's total time: none unless a test says.
  fetchWorkoutCardioTimes: jest.fn(async () => new Map()),
  fetchWorkoutIdForSet: jest.fn(),
}));

// The Cardio tab's read (cardio/cardioQueries.ts): no cardio, unless a test says otherwise.
jest.mock('../cardio/cardioQueries', () => ({
  fetchCardioHistory: jest.fn().mockResolvedValue([]),
}));
// The Muscles tab's read (progress/muscleActivityQueries.ts): one bench session, three days ago.
jest.mock('../progress/muscleActivityQueries', () => ({
  fetchMuscleActivity: jest.fn().mockResolvedValue([
    {
      workoutId: 'w1',
      performedAt: new Date(Date.now() - 3 * 86400000).toISOString(),
      exerciseId: 'bench',
      exerciseName: 'Bench Press',
      muscleGroup: 'chest',
      measurementType: 'weight_reps',
      sets: [{ weightKg: 100, reps: 5, isDrop: false }],
    },
  ]),
}));
jest.mock('../exercises/exerciseGuide', () => ({}));

const mockUseAuth = useAuth as jest.Mock;
const mockFetchMyProfile = fetchMyProfile as jest.Mock;
const mockFetchAllExerciseHistory = fetchAllExerciseHistory as jest.Mock;
const mockFetchAllRepPRs = fetchAllRepPRs as jest.Mock;
const mockFetchAllOneRepMaxes = fetchAllOneRepMaxes as jest.Mock;
const mockFetchAllCompletedWorkouts = fetchAllCompletedWorkouts as jest.Mock;
const mockFetchSummaryTraining = fetchSummaryTraining as jest.Mock;
const mockFetchFoodLogsForRange = fetchFoodLogsForRange as jest.Mock;
const mockFetchNutritionGoals = fetchNutritionGoals as jest.Mock;

const mockNavigate = jest.fn();
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const navigation: any = {
  navigate: mockNavigate,
  addListener: jest.fn((event: string, cb: () => void) => {
    if (event === 'focus') cb();
    return jest.fn();
  }),
};
// Overview, asked for by name: Progress itself opens on the Muscles heat map (a test below).
const OVERVIEW = { params: { section: 'Overview' } } as never;
let route = OVERVIEW;

function renderScreen(currentMode: 'workout' | 'nutrition' = 'workout') {
  return render(
    <ProfileProvider>
      <NutritionGoalsProvider>
        <AllTimeStatsProvider>
          <ProgressOverviewScreen navigation={navigation} route={route} />
        </AllTimeStatsProvider>
      </NutritionGoalsProvider>
    </ProfileProvider>,
  );
}

function goToSection(section: string) {
  fireEvent.press(screen.getByTestId(`progress-tabs-${section}`));
}

/** All Time is Overview's second view, not a tab. */
function goToAllTime() {
  goToSection('Overview');
  fireEvent.press(screen.getByTestId('progress-overview-view-allTime'));
}

const benchHistory = [
  {
    weightKg: 100,
    reps: 5,
    performedAt: '2026-01-01T12:00:00Z',
    workoutExerciseId: 'we1',
    exerciseId: 'ex-bench',
    exerciseName: 'Bench Press',
    muscleGroup: 'chest',
    movementType: 'bilateral',
  },
  {
    setId: 'set-heavy',
    weightKg: 120,
    reps: 5,
    performedAt: '2026-02-15T12:00:00Z',
    workoutExerciseId: 'we3',
    exerciseId: 'ex-bench',
    exerciseName: 'Bench Press',
    muscleGroup: 'chest',
    movementType: 'bilateral',
  },
];

function daysAgo(days: number): string {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
}

// Four sessions inside the default 4-week range, a clear (20%) weight
// gain -- qualifies as "significant" per strengthProgress.ts, so the
// featured card/chart actually render instead of the empty state.
const meaningfulBenchHistory = [
  {
    weightKg: 100,
    reps: 8,
    performedAt: daysAgo(20),
    workoutExerciseId: 'we1',
    exerciseId: 'ex-bench',
    exerciseName: 'Bench Press',
    muscleGroup: 'chest',
    movementType: 'bilateral',
  },
  {
    weightKg: 108,
    reps: 8,
    performedAt: daysAgo(15),
    workoutExerciseId: 'we2',
    exerciseId: 'ex-bench',
    exerciseName: 'Bench Press',
    muscleGroup: 'chest',
    movementType: 'bilateral',
  },
  {
    weightKg: 115,
    reps: 8,
    performedAt: daysAgo(10),
    workoutExerciseId: 'we3',
    exerciseId: 'ex-bench',
    exerciseName: 'Bench Press',
    muscleGroup: 'chest',
    movementType: 'bilateral',
  },
  {
    weightKg: 120,
    reps: 8,
    performedAt: daysAgo(5),
    workoutExerciseId: 'we4',
    exerciseId: 'ex-bench',
    exerciseName: 'Bench Press',
    muscleGroup: 'chest',
    movementType: 'bilateral',
  },
];

beforeEach(() => {
  forgetShown();
  mockFetchSummaryTraining.mockReset().mockResolvedValue({ workouts: [], sets: [] });
  mockFetchFoodLogsForRange.mockReset().mockResolvedValue([]);
  mockFetchNutritionGoals.mockReset().mockResolvedValue({
    calories: null,
    proteinG: null,
    carbsG: null,
    fatG: null,
  });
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
  });
  mockFetchAllExerciseHistory.mockReset().mockResolvedValue([]);
  mockFetchAllRepPRs.mockReset().mockResolvedValue([]);
  mockFetchAllOneRepMaxes.mockReset().mockResolvedValue([]);
  mockFetchAllCompletedWorkouts.mockReset().mockResolvedValue([]);
  mockNavigate.mockClear();
});

describe('ProgressOverviewScreen shell', () => {
  it('shows the centered "Progress" title', async () => {
    renderScreen();

    expect(await screen.findByText('Progress')).toBeTruthy();
  });

  it('hides the "Track Your Growth" heading and supporting text on the Overview tab, which already shows its own stat card', async () => {
    renderScreen();
    await screen.findByText('Progress');

    expect(screen.queryByText('PROGRESS')).toBeNull();
    expect(screen.queryByText('Track Your Growth')).toBeNull();
    expect(screen.queryByTestId('progress-header-subtitle')).toBeNull();
  });

  it('hides the "Track Your Growth" heading and supporting text on every tab, not just Overview', async () => {
    mockFetchAllExerciseHistory.mockResolvedValue(benchHistory);
    renderScreen();
    await screen.findByTestId('progress-overview-scroll');

    goToAllTime();
    expect(screen.queryByText('PROGRESS')).toBeNull();
    expect(screen.queryByText('Track Your Growth')).toBeNull();
    expect(screen.queryByTestId('progress-header-subtitle')).toBeNull();

    goToSection('TopSets');
    expect(screen.queryByText('PROGRESS')).toBeNull();
    expect(screen.queryByText('Track Your Growth')).toBeNull();
    expect(screen.queryByTestId('progress-header-subtitle')).toBeNull();
  });

  it('has no menu button: the side menu went (its pages are in the tabs)', async () => {
    await renderScreen();
    await waitFor(() => expect(screen.queryByTestId('progress-open-menu')).toBeNull());
  });

  // Regression coverage: Progress previously showed a "Nutrition progress is
  // coming soon" placeholder (and hid its own section tabs) whenever
  // `currentMode` was 'nutrition' -- a leftover from the removed Workout/
  // Nutrition toggle that made this screen's content depend on unrelated
  // prior navigation (e.g. having visited Nutrition before Progress), which
  // is exactly the inconsistency the toggle's removal was supposed to
  // eliminate. Progress is one of the app's fixed bottom-nav destinations
  // now and must show the same real content every time, regardless of
  // `currentMode`.
  it('shows the real section tabs and content the same way regardless of currentMode -- no mode-dependent placeholder', async () => {
    mockFetchAllExerciseHistory.mockResolvedValue(benchHistory);
    renderScreen('nutrition');
    await screen.findByTestId('progress-overview-scroll');

    expect(screen.queryByTestId('progress-nutrition-coming-soon')).toBeNull();
    for (const section of ['Overview', 'TopSets', 'Muscles']) {
      expect(screen.getByTestId(`progress-tabs-${section}`)).toBeTruthy();
    }
  });

  it('has Muscle Activity as a section of its own: the Muscles tab opens the body map', async () => {
    mockFetchAllExerciseHistory.mockResolvedValue(benchHistory);
    renderScreen();
    await screen.findByTestId('progress-overview-scroll');
    goToSection('Muscles');
    expect(await screen.findByTestId('muscle-activity-map')).toBeTruthy();
    expect(screen.getByTestId('muscle-activity-figure-front')).toBeTruthy();
    expect(screen.getByTestId('muscle-activity-row-chest')).toHaveTextContent(/1set/);
    fireEvent.press(screen.getByTestId('muscle-activity-row-chest'));
    fireEvent.press(screen.getByTestId('muscle-activity-exercise-bench'));
    expect(mockNavigate).toHaveBeenCalledWith('ProgressExerciseDetail', {
      exerciseId: 'bench',
      exerciseName: 'Bench Press',
    });
  });

  it('reads the Muscles heat map again on coming back to Progress, so it follows what was logged', async () => {
    const listeners: Record<string, () => void> = {};
    navigation.addListener.mockImplementation((event: string, cb: () => void) => {
      listeners[event] = cb;
      if (event === 'focus') cb();
      return jest.fn();
    });
    mockFetchAllExerciseHistory.mockResolvedValue(benchHistory);
    renderScreen();
    await screen.findByTestId('progress-overview-scroll');
    goToSection('Muscles');
    await screen.findByTestId('muscle-activity-map');
    const reads = jest.mocked(fetchMuscleActivity).mock.calls.length;

    // A focus with no blur before it (the first) reads nothing more.
    await act(async () => listeners.focus?.());
    expect(jest.mocked(fetchMuscleActivity).mock.calls.length).toBe(reads);
    // Away to a page over it and back: read again.
    await act(async () => {
      listeners.blur?.();
      listeners.focus?.();
    });
    expect(jest.mocked(fetchMuscleActivity).mock.calls.length).toBe(reads + 1);
  });

  it('lists its sections (Overview, Top Sets, Muscles, Cardio, Health), opening on Muscles', async () => {
    mockFetchAllExerciseHistory.mockResolvedValue(benchHistory);
    route = {} as never;
    renderScreen();
    await screen.findByTestId('progress-tabs');
    // Asked for nothing, it opens on the heat map.
    expect(await screen.findByTestId('muscle-activity-map')).toBeTruthy();
    expect(screen.getByTestId('progress-tabs-Muscles').props.accessibilityState).toMatchObject({
      selected: true,
    });
    route = OVERVIEW;

    for (const section of ['Overview', 'TopSets', 'Muscles', 'Cardio', 'Health']) {
      expect(screen.getByTestId(`progress-tabs-${section}`)).toBeTruthy();
    }
    // All Time and Nutrition are Overview's views, and steps are Health's -- not tabs of their own.
    expect(screen.queryByTestId('progress-tabs-Steps')).toBeNull();
    expect(screen.queryByTestId('progress-tabs-AllTime')).toBeNull();
    expect(screen.queryByTestId('progress-tabs-Nutrition')).toBeNull();
    for (const removed of ['Strength', 'PRs', 'Exercises', 'OneRepMax']) {
      expect(screen.queryByTestId(`progress-tabs-${removed}`)).toBeNull();
    }
  });

  it('opens Cardio on the cardio in your workouts -- what to do while there is none', async () => {
    mockFetchAllExerciseHistory.mockResolvedValue(benchHistory);
    renderScreen();
    await screen.findByTestId('progress-tabs');
    fireEvent.press(screen.getByTestId('progress-tabs-Cardio'));
    expect(await screen.findByTestId('progress-cardio-empty')).toHaveTextContent('No cardio yet');
  });

  it('has no Steps tab off iPhone, where there is no Apple Health', async () => {
    const os = Platform.OS;
    Object.defineProperty(Platform, 'OS', { value: 'android', configurable: true });
    try {
      renderScreen();
      await screen.findByTestId('progress-tabs');
      expect(screen.queryByTestId('progress-tabs-Steps')).toBeNull();
    } finally {
      Object.defineProperty(Platform, 'OS', { value: os, configurable: true });
    }
  });

  it('shows All Time from Overview’s switch', async () => {
    mockFetchAllExerciseHistory.mockResolvedValue(benchHistory);
    renderScreen();
    await screen.findByTestId('progress-overview-scroll');

    goToAllTime();

    expect(await screen.findByTestId('progress-all-time-scroll')).toBeTruthy();
  });

  it('switches Overview between This Week, All Time and Nutrition, kept while other sections are visited', async () => {
    mockFetchAllExerciseHistory.mockResolvedValue(benchHistory);
    renderScreen();
    await screen.findByTestId('progress-overview-scroll');

    expect(
      screen.getByTestId('progress-overview-view-week').props.accessibilityState.selected,
    ).toBe(true);
    fireEvent.press(screen.getByTestId('progress-overview-view-allTime'));
    expect(await screen.findByTestId('progress-all-time-scroll')).toBeTruthy();
    fireEvent.press(screen.getByTestId('progress-overview-view-nutrition'));
    expect(await screen.findByTestId('progress-nutrition-scroll')).toBeTruthy();
    expect(screen.queryByTestId('progress-all-time-scroll')).toBeNull();

    goToSection('TopSets');
    goToSection('Overview');
    expect(await screen.findByTestId('progress-nutrition-scroll')).toBeTruthy();
  });

  it('switches sections without losing the tab bar, and never re-fetches', async () => {
    mockFetchAllExerciseHistory.mockResolvedValue(benchHistory);
    renderScreen();
    await screen.findByTestId('progress-overview-scroll');
    const callsAfterMount = mockFetchAllExerciseHistory.mock.calls.length;

    goToSection('TopSets');
    expect(screen.getByTestId('progress-tabs')).toBeTruthy();
    expect(screen.queryByTestId('progress-overview-scroll')).toBeNull();

    goToSection('Overview');
    expect(await screen.findByTestId('progress-overview-scroll')).toBeTruthy();

    // Switching tabs must not trigger any new data fetch -- everything was
    // already loaded once by the shell.
    expect(mockFetchAllExerciseHistory.mock.calls.length).toBe(callsAfterMount);
  });

  it('shows a load error without crashing the shell', async () => {
    mockFetchAllExerciseHistory.mockRejectedValue(new Error('network down'));

    renderScreen();

    expect(await screen.findByTestId('progress-overview-error')).toHaveTextContent('network down');
    expect(screen.getByTestId('progress-tabs')).toBeTruthy();
  });

  it('shows each section’s distinctive content when selected', async () => {
    mockFetchAllExerciseHistory.mockResolvedValue(meaningfulBenchHistory);
    renderScreen();
    await screen.findByTestId('progress-overview-scroll');

    goToSection('TopSets');
    expect(await screen.findByTestId('progress-topsets-search')).toBeTruthy();
  });

  it('shows the lifetime counts once, on All Time, from the same completed workouts as Profile', async () => {
    mockFetchAllExerciseHistory.mockResolvedValue(benchHistory);
    mockFetchAllCompletedWorkouts.mockResolvedValue([
      { performedAt: '2026-01-01T00:00:00Z', completedAt: '2026-01-01T01:00:00Z' },
    ]);
    renderScreen();
    await screen.findByTestId('progress-overview-scroll');
    // Not repeated on This Week.
    expect(screen.queryByTestId('progress-overview-stat-workouts')).toBeNull();

    goToAllTime();
    expect(await screen.findByTestId('progress-all-time-stat-workouts')).toHaveTextContent(/1/);
    expect(screen.getByTestId('progress-all-time-stat-exercises')).toHaveTextContent(/1/);
    expect(screen.getByTestId('progress-all-time-stat-sets')).toHaveTextContent(/2/);
  });

  it('draws no line graph anywhere on Overview -- the weeks are bars', async () => {
    mockFetchAllExerciseHistory.mockResolvedValue(benchHistory);
    renderScreen();
    await screen.findByTestId('progress-overview-scroll');

    expect(screen.queryByTestId('progress-overview-view-details')).toBeNull();
    expect(screen.queryByTestId('progress-consistency-chart')).toBeNull();
    expect(screen.getByTestId('progress-consistency-bars')).toBeTruthy();
    expect(screen.getByTestId('progress-consistency-this-week')).toBeTruthy();
  });

  it('switches to All Time when "View All" is pressed on the Recent Milestones card', async () => {
    mockFetchAllExerciseHistory.mockResolvedValue(benchHistory);
    // A weighted exercise's PR is its true 1RM.
    mockFetchAllOneRepMaxes.mockResolvedValue([
      {
        exerciseId: 'ex-bench',
        exerciseName: 'Bench Press',
        weightKg: 120,
        achievedAt: '2026-02-15T12:00:00Z',
        sourceSetId: 'set-1',
      },
    ]);
    renderScreen();
    await screen.findByTestId('progress-overview-scroll');

    fireEvent.press(screen.getByTestId('progress-overview-view-all-milestones'));

    expect(await screen.findByTestId('progress-all-time-scroll')).toBeTruthy();
  });
});

// Regression coverage for a reported bug: returning to this screen briefly
// blanked it with a full-screen spinner before the refreshed data arrived.
// This screen no longer fetches on its own focus at all -- its data comes
// from the shared AllTimeStatsProvider cache (see that provider's own
// comment), refreshed only when ActiveWorkoutScreen completes a workout --
// so the regression is now structurally impossible: nothing here ever
// re-enters a loading state after the first successful load.
describe('ProgressOverviewScreen background refresh from the shared cache', () => {
  it('does not show the full-screen loading indicator when the shared cache refetches elsewhere', async () => {
    mockFetchAllExerciseHistory.mockResolvedValue(benchHistory);

    // Simulates ActiveWorkoutScreen -- a different screen, not rendered
    // here -- calling the same shared refetch() after completing a workout.
    let capturedRefetch: AllTimeStatsContextValue['refetch'] | undefined;
    function CaptureRefetch() {
      capturedRefetch = useAllTimeStats().refetch;
      return null;
    }

    render(
      <ProfileProvider>
        <NutritionGoalsProvider>
          <AllTimeStatsProvider>
            <CaptureRefetch />
            <ProgressOverviewScreen navigation={navigation} route={route} />
          </AllTimeStatsProvider>
        </NutritionGoalsProvider>
      </ProfileProvider>,
    );
    await screen.findByTestId('progress-overview-scroll');

    mockFetchAllExerciseHistory.mockResolvedValue([...benchHistory, benchHistory[0]]);
    await act(async () => {
      await capturedRefetch?.();
    });

    expect(screen.queryByTestId('progress-overview-loading')).toBeNull();
    expect(screen.getByTestId('progress-overview-scroll')).toBeTruthy();
  });
});

describe('ProgressOverviewScreen -- fixing a top set', () => {
  it('opens a top set from its pencil, saves it to the set, and reads the history and PRs again', async () => {
    mockFetchAllExerciseHistory.mockResolvedValue(benchHistory);
    jest.mocked(updateSet).mockResolvedValue({} as never);
    renderScreen();
    await screen.findByTestId('progress-overview-scroll');
    goToSection('TopSets');

    fireEvent.press(await screen.findByTestId('progress-topset-row-ex-bench-edit'));
    expect(screen.getByTestId('edit-top-set-summary')).toHaveTextContent(/Bench Press/);
    fireEvent.changeText(screen.getByTestId('edit-top-set-weight'), '112.5');
    mockFetchAllExerciseHistory.mockClear();
    await act(async () => {
      fireEvent.press(screen.getByTestId('edit-top-set-save'));
    });

    expect(updateSet).toHaveBeenCalledWith('set-heavy', { weightKg: 112.5, reps: 5 });
    expect(mockFetchAllExerciseHistory).toHaveBeenCalled();
  });
});

describe('ProgressOverviewScreen -- the page', () => {
  async function ready() {
    renderScreen();
    await screen.findByTestId('progress-screen');
  }

  it('carries "Progress" at the very top, in the bar beside the menu', async () => {
    await ready();
    expect(
      within(screen.getByTestId('progress-header')).getByTestId('progress-title'),
    ).toHaveTextContent('Progress');
    // Nothing between the bar and the tabs any more.
    expect(within(screen.getByTestId('progress-top')).queryByText('Progress')).toBeNull();
  });

  it('puts the active section on the page itself, under the large title and tabs -- no card round it', async () => {
    await ready();
    expect(screen.getByTestId('progress-title')).toHaveTextContent('Progress');
    for (const section of ['Overview', 'TopSets', 'Cardio', 'Health']) {
      goToSection(section);
      expect(screen.UNSAFE_queryAllByType(AppCard)).toHaveLength(0);
      expect(screen.queryByTestId('progress-section-card')).toBeNull();
      expect(screen.getByTestId('progress-section')).toBeTruthy();
      expect(screen.getByTestId('progress-tabs')).toBeTruthy();
    }
  });

  it('opens each section at its top, under the pinned tabs, wherever the last was scrolled to', async () => {
    await ready();
    goToSection('Muscles');
    const muscles = await screen.findByTestId('muscle-activity-scroll');
    // Under the tabs, from the top.
    expect(muscles.props.contentOffset).toEqual({ x: 0, y: 0 });
    expect(StyleSheet.flatten(muscles.props.contentContainerStyle).paddingTop).toBeGreaterThan(0);

    // Scrolled well down, then Cardio: it opens at its own top, the title at its full size.
    fireEvent(muscles, 'scrollEndDrag', { nativeEvent: { contentOffset: { x: 0, y: 600 } } });
    goToSection('Cardio');
    expect((await screen.findByTestId('progress-cardio')).props.contentOffset).toEqual({
      x: 0,
      y: 0,
    });
  });

  it('uses the shared header, with no Achievements on it -- they are in the side menu', async () => {
    await ready();

    expect(screen.queryByTestId('progress-open-achievements')).toBeNull();
    expect(screen.getAllByText('Progress').length).toBeGreaterThan(0);
  });

  it('renders no bare text outside <Text> on any tab', async () => {
    await ready();
    for (const section of ['Overview', 'TopSets', 'Cardio', 'Health']) {
      goToSection(section);
      expectNoBareText();
    }
    goToAllTime();
    expectNoBareText();
    fireEvent.press(screen.getByTestId('progress-overview-view-nutrition'));
    expectNoBareText();
  });
});

describe('ProgressOverviewScreen -- Weekly Summary', () => {
  it("opens Overview on this week's summary, read from the last few weeks' workouts and the two weeks' food", async () => {
    mockFetchAllExerciseHistory.mockResolvedValue(benchHistory);
    mockFetchNutritionGoals.mockResolvedValue({
      calories: 2000,
      proteinG: 150,
      carbsG: null,
      fatG: null,
    });
    const today = new Date();
    mockFetchSummaryTraining.mockResolvedValue({
      workouts: [{ id: 'w1', performedAt: today.toISOString() }],
      sets: [
        {
          workoutId: 'w1',
          performedAt: today.toISOString(),
          exerciseId: 'ex-bench',
          exerciseName: 'Bench Press',
          muscleGroup: 'chest',
          measurementType: 'weight_reps',
          weightKg: 100,
          reps: 5,
        },
      ],
    });
    mockFetchFoodLogsForRange.mockResolvedValue([
      { id: 'l1', loggedAt: today.toISOString(), calories: 1900, proteinG: 160 },
    ]);
    renderScreen();

    expect(await screen.findByTestId('weekly-summary-workouts')).toHaveTextContent(/1/);
    expect(screen.getByTestId('weekly-summary-avg-calories')).toHaveTextContent(/1,900/);
    expect(screen.getByTestId('weekly-summary-calorie-days')).toHaveTextContent(/1 of 1/);
    expect(screen.getByTestId('weekly-summary-lift-ex-bench')).toHaveTextContent(/100 kg × 5/);

    // From four weeks before last Monday, to next Monday.
    const [, since, until] = mockFetchSummaryTraining.mock.calls[0]!;
    expect(Math.round(((until as Date).getTime() - (since as Date).getTime()) / 86400000)).toBe(42);
    // Both weeks' food -- from last Monday, up to the end of today at the latest, since food
    // planned for a day ahead isn't eaten yet (so on a Monday, just last week and today).
    const [, foodSince, foodUntil] = mockFetchFoodLogsForRange.mock.calls[0]!;
    expect(Math.round(((until as Date).getTime() - (foodSince as Date).getTime()) / 86400000)).toBe(
      14,
    );
    const now = new Date();
    const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    expect((foodUntil as Date).getTime()).toBe(
      Math.min(tomorrow.getTime(), (until as Date).getTime()),
    );
  });

  it('shows the week even before any weighted lift is logged', async () => {
    mockFetchAllExerciseHistory.mockResolvedValue([]);
    mockFetchFoodLogsForRange.mockResolvedValue([
      { id: 'l1', loggedAt: new Date().toISOString(), calories: 1900, proteinG: 160 },
    ]);
    renderScreen();

    expect(await screen.findByTestId('weekly-summary-avg-calories')).toBeTruthy();
    expect(screen.getByTestId('progress-overview-empty')).toBeTruthy();
  });

  it('says why the week could not be shown when it fails to load', async () => {
    mockFetchAllExerciseHistory.mockResolvedValue(benchHistory);
    mockFetchSummaryTraining.mockRejectedValue(new Error('network error'));
    renderScreen();

    expect(await screen.findByTestId('weekly-summary-error')).toHaveTextContent('network error');
  });
});

describe('ProgressOverviewScreen -- while Health is hidden', () => {
  beforeEach(() => {
    mockHealth.open = false;
  });
  afterEach(() => {
    mockHealth.open = true;
    route = OVERVIEW;
  });

  it('has no Health tab, and a link asking for Health or Steps opens Progress as usual', async () => {
    mockFetchAllExerciseHistory.mockResolvedValue(benchHistory);
    for (const section of ['Health', 'Steps']) {
      route = { params: { section } } as never;
      const { unmount } = renderScreen();
      await screen.findByTestId('progress-tabs');
      expect(screen.queryByTestId('progress-tabs-Health')).toBeNull();
      expect(screen.getByTestId('progress-tabs-Muscles').props.accessibilityState).toMatchObject({
        selected: true,
      });
      unmount();
    }
  });
});

describe('ProgressOverviewScreen -- steps', () => {
  afterEach(() => {
    jest.mocked(isHealthDataAvailable).mockReturnValue(false);
    jest.mocked(getRequestStatusForAuthorization).mockResolvedValue(1);
    route = OVERVIEW;
    mockHealthSetup = null;
  });

  it("shows no steps on Overview: today's are Feed's Daily Steps widget", async () => {
    jest.mocked(isHealthDataAvailable).mockReturnValue(true);
    jest.mocked(getRequestStatusForAuthorization).mockResolvedValue(2);
    jest.mocked(queryStatisticsForQuantity).mockClear();
    renderScreen();

    await screen.findByTestId('progress-section');
    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.queryByTestId('progress-steps-today')).toBeNull();
    expect(queryStatisticsForQuantity).not.toHaveBeenCalled();
  });

  it('opens on Health, where steps are, when asked (from Feed)', async () => {
    jest.mocked(isHealthDataAvailable).mockReturnValue(true);
    jest.mocked(getRequestStatusForAuthorization).mockResolvedValue(1);
    route = { params: { section: 'Health' } } as never;
    renderScreen();

    // A development build: Health itself -- not set up yet, so Set Up Health. The page holds its
    // sections until everything's in (up to 3 s, useShowAllAtOnce).
    await waitFor(() => expect(screen.getByTestId('health-overview')).toBeTruthy(), {
      timeout: 5000,
    });
    expect(screen.getByTestId('health-set-up')).toBeTruthy();
    expect(screen.getByTestId('progress-tabs-Health').props.accessibilityState).toMatchObject({
      selected: true,
    });
  });

  it('opens Health when asked for Steps, as older links do', async () => {
    jest.mocked(isHealthDataAvailable).mockReturnValue(true);
    route = { params: { section: 'Steps' } } as never;
    renderScreen();

    expect(await screen.findByTestId('health-overview')).toBeTruthy();
    expect(screen.getByTestId('progress-tabs-Health').props.accessibilityState).toMatchObject({
      selected: true,
    });
  });

  it('says Apple Health isn’t available when asked for steps off iPhone', async () => {
    mockHealthSetup = { iphone: true, appleWatch: false, oura: false, otherWatch: false };
    const os = Platform.OS;
    Object.defineProperty(Platform, 'OS', { value: 'android', configurable: true });
    route = { params: { section: 'Steps' } } as never;
    try {
      renderScreen();
      // The page holds its sections until everything's in (up to 3 s, useShowAllAtOnce).
      await waitFor(
        () =>
          expect(screen.getByTestId('iphone-health-nothing')).toHaveTextContent(
            /Apple Health isn’t available here/,
          ),
        { timeout: 5000 },
      );
    } finally {
      Object.defineProperty(Platform, 'OS', { value: os, configurable: true });
    }
  });
});
