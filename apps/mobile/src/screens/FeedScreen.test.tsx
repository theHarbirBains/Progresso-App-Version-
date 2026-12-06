import { fetchDayPlan } from '../workouts/splitPlanQueries';
import { fetchActiveWorkout, fetchPreviousPerformance } from '../workouts/workoutQueries';
import { Alert, StyleSheet } from 'react-native';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { Avatar } from '../design/Avatar';
import { Card } from '../design/Card';
import { WorkoutFeedCard } from '../feed/WorkoutFeedCard';
import { expectNoBareText } from '../testUtils/expectNoBareText';
import { useAuth } from '../auth/AuthProvider';
import { fetchFeedItems } from '../feed/feedQueries';
import { fetchFriendsFeed, fetchUnreadNotificationCount, type MembershipTier } from '../lib/api';
import { MembershipContext } from '../membership/useMembership';
import { announceBlocked } from '../social/blockEvents';
import { fetchNutritionGoals } from '../nutrition/nutritionGoalQueries';
import { ProfileProvider } from '../profile/ProfileProvider';
import { PrimaryButton } from '../design/Button';
import { colors } from '../design/theme';
import {
  fetchLastWorkoutSplitDayId,
  fetchWorkoutSplitDetail,
} from '../workouts/workoutSplitQueries';
import { rememberLiveWorkout } from '../feed/liveWorkoutMemory';
import { forgetShown } from '../lib/lastShown';
import {
  getRequestStatusForAuthorization,
  isHealthDataAvailable,
  queryStatisticsCollectionForQuantity,
  queryStatisticsForQuantity,
  requestAuthorization,
} from '@kingstinct/react-native-healthkit';
import { widgetShown } from '../testUtils/widgetShown';
import { homeWidgets } from '../widgets/homeWidgets';
import { endWorkoutActivities, showWorkoutActivity } from '../widgets/workoutActivity';
import { greetingFor } from '../feed/greeting';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  forgetCentreVisits,
  noteCentreOpened,
  noteRemindersShown,
} from '../notifications/notificationCentreVisit';
import { FeedScreen } from './FeedScreen';
import { SideMenuContext } from '../design/SideMenu';
import { fetchMyProfile } from '../profile/profileQueries';

const { nextWorkoutWidget, stepsWidget, workoutActivity } = homeWidgets();

// Health's tab, open for the tests of it; closed (as in the app for now) where a test says so.
const mockHealth = { open: true };
jest.mock('../health/healthAvailability', () => ({
  get HEALTH_TAB_OPEN() {
    return mockHealth.open;
  },
}));
jest.mock('../auth/AuthProvider', () => ({
  useAuth: jest.fn(),
}));

jest.mock('../lib/safetyApi', () => ({
  blockUser: jest.fn(),
  reportUser: jest.fn(),
}));

jest.mock('../lib/api', () => ({
  fetchFriendsFeed: jest.fn(),
  fetchUnreadNotificationCount: jest.fn(),
  listGroups: jest.fn().mockResolvedValue([]),
  getSocialSummary: jest.fn().mockResolvedValue({}),
  likeWorkout: jest.fn().mockResolvedValue(null),
  unlikeWorkout: jest.fn().mockResolvedValue(null),
}));

jest.mock('../profile/profileQueries', () => ({
  fetchMyProfile: jest.fn(),
}));

jest.mock('../trainer/clientQueries', () => ({
  fetchMyOpenLiveSessions: jest.fn().mockResolvedValue([]),
}));

jest.mock('../workouts/workoutQueries', () => ({
  fetchActiveWorkout: jest.fn().mockResolvedValue(null),
  fetchPreviousPerformance: jest.fn().mockResolvedValue(null),
}));

// The next day's plan, for the hero's attempt card (feed/useNextWorkoutPreview.ts).
jest.mock('../workouts/splitPlanQueries', () => ({
  fetchDayPlan: jest.fn().mockResolvedValue([]),
}));

jest.mock('../feed/feedQueries', () => ({
  fetchFeedItems: jest.fn(),
}));

jest.mock('../nutrition/nutritionGoalQueries', () => ({
  fetchNutritionGoals: jest.fn(),
}));

jest.mock('../workouts/workoutSplitQueries', () => ({
  fetchWorkoutSplitDetail: jest.fn(),
  fetchLastWorkoutSplitDayId: jest.fn(),
}));

const mockUseAuth = useAuth as jest.Mock;
const mockFetchMyProfile = fetchMyProfile as jest.Mock;
const mockFetchActiveWorkout = fetchActiveWorkout as jest.Mock;
const mockFetchFeedItems = fetchFeedItems as jest.Mock;
const mockFetchFriendsFeed = fetchFriendsFeed as jest.Mock;
const mockUnreadCount = fetchUnreadNotificationCount as jest.Mock;
const mockFetchNutritionGoals = fetchNutritionGoals as jest.Mock;
const mockFetchWorkoutSplitDetail = fetchWorkoutSplitDetail as jest.Mock;
const mockFetchLastWorkoutSplitDayId = fetchLastWorkoutSplitDayId as jest.Mock;

function feedPage(items: unknown[], hasMore = false) {
  return { items, hasMore };
}

const mockNavigate = jest.fn();
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const navigation: any = {
  navigate: mockNavigate,
  addListener: jest.fn((event: string, cb: () => void) => {
    if (event === 'focus') cb();
    return jest.fn();
  }),
  // Going to another section (goToSection) reads where it is and dispatches.
  getState: jest.fn(() => ({ routes: [{ name: 'Dashboard' }] })),
  dispatch: jest.fn(),
};
const route = {} as never;

const workoutItem = {
  kind: 'workout' as const,
  id: 'workout-w1',
  timestamp: '2026-01-01T13:00:00Z',
  workout: {
    id: 'w1',
    name: 'Push Day',
    performedAt: '2026-01-01T12:00:00Z',
    completedAt: '2026-01-01T13:00:00Z',
    workoutSplitDayId: null,
    splitDayName: 'Push',
    muscleGroups: ['chest' as const, 'shoulders' as const],
    completedSetCount: 12,
    totalVolumeKg: 1000,
    durationMinutes: 60,
    exerciseCount: 4,
    completedExerciseCount: 2,
    topSets: [
      { exerciseId: 'bench', exerciseName: 'Bench Press', weightKg: 225, reps: 8 },
      { exerciseId: 'pulldown', exerciseName: 'Lat Pulldown', weightKg: 160, reps: 10 },
    ],
  },
};

const olderWorkoutItem = {
  kind: 'workout' as const,
  id: 'workout-w0',
  timestamp: '2025-12-01T13:00:00Z',
  workout: {
    id: 'w0',
    name: 'Leg Day',
    performedAt: '2025-12-01T12:00:00Z',
    completedAt: '2025-12-01T13:00:00Z',
    workoutSplitDayId: null,
    splitDayName: 'Legs',
    muscleGroups: ['quadriceps' as const],
    completedSetCount: 10,
    totalVolumeKg: 800,
    durationMinutes: 45,
    exerciseCount: 3,
    completedExerciseCount: 3,
    topSets: [],
  },
};

function renderScreen(membership: MembershipTier = 'everything') {
  return render(
    <MembershipContext.Provider value={membership}>
      <ProfileProvider>
        <FeedScreen navigation={navigation} route={route} />
      </ProfileProvider>
    </MembershipContext.Provider>,
  );
}

beforeEach(() => {
  // What Feed last showed is kept in memory across a session; each test starts without it.
  forgetShown();
  // Nothing open unless a test says so (a test that opens groups or sessions mustn't leak them).
  (jest.requireMock('../lib/api') as { listGroups: jest.Mock }).listGroups.mockResolvedValue([]);
  (
    jest.requireMock('../trainer/clientQueries') as { fetchMyOpenLiveSessions: jest.Mock }
  ).fetchMyOpenLiveSessions.mockResolvedValue([]);
  mockUseAuth.mockReturnValue({
    user: { id: 'user-1' },
    session: { access_token: 'token-123' },
  });
  mockFetchMyProfile.mockReset().mockResolvedValue({
    id: 'user-1',
    email: 'a@example.com',
    role: 'user',
    displayName: 'Harbir Bains',
    username: null,
    weightUnit: 'kg',
    workoutAccentColor: null,
    nutritionAccentColor: null,
    avatarUrl: null,
    // Both setup reminders satisfied by default, so the bell's badge count
    // in most tests reflects pending follow requests alone -- see the
    // dedicated "notification badge" describe block for the reminder cases.
    activeWorkoutSplitId: 'split-1',
  });
  mockFetchFeedItems.mockReset().mockResolvedValue(feedPage([]));
  mockFetchFriendsFeed.mockReset().mockResolvedValue(feedPage([]));
  mockUnreadCount.mockReset().mockResolvedValue({ unread: 0 });
  mockFetchNutritionGoals
    .mockReset()
    .mockResolvedValue({ calories: 2400, proteinG: 180, carbsG: 250, fatG: 70 });
  // No successful default -- the Next Workout widget stays absent unless a
  // test explicitly sets up a split detail, same "quietly nothing" fallback
  // loadNextWorkout's own catch block gives a real fetch failure.
  mockFetchWorkoutSplitDetail.mockReset().mockRejectedValue(new Error('not set up in this test'));
  mockFetchLastWorkoutSplitDayId.mockReset().mockResolvedValue(null);
  mockNavigate.mockClear();
});

describe('FeedScreen', () => {
  it('shows a loading indicator while fetching', async () => {
    renderScreen();

    expect(screen.getByTestId('feed-loading')).toBeTruthy();
    await screen.findByTestId('feed-empty');
  });

  it('shows an error message, with a working retry, when loading fails', async () => {
    mockFetchFeedItems.mockRejectedValueOnce(new Error('network error'));
    renderScreen();

    expect(await screen.findByTestId('feed-error')).toHaveTextContent('network error');

    mockFetchFeedItems.mockResolvedValue(feedPage([workoutItem]));
    fireEvent.press(screen.getByTestId('feed-error-retry'));

    expect(await screen.findByTestId('feed-item-workout-w1')).toBeTruthy();
  });

  it('shows the empty actions with no heading or other empty-state text, when there is nothing to show', async () => {
    renderScreen();

    expect(await screen.findByTestId('feed-empty-actions')).toBeTruthy();
    expect(screen.getByTestId('feed-empty')).not.toHaveTextContent(/^Activity/);
    expect(screen.queryByText(/ready when you are/i)).toBeNull();
  });

  it("fills the empty state with its actions, each navigating to its own screen -- and no second Start, the hero's", async () => {
    renderScreen();
    await screen.findByTestId('feed-empty');

    expect(screen.queryByTestId('feed-empty-action-start-workout')).toBeNull();
    // Find People is the empty state's own row, with no link of its own beside it.
    expect(screen.queryByTestId('feed-find-people')).toBeNull();

    fireEvent.press(screen.getByTestId('feed-empty-action-log-food'));
    expect(mockNavigate).toHaveBeenCalledWith('FoodLibrary');

    fireEvent.press(screen.getByTestId('feed-empty-action-find-people'));
    expect(mockNavigate).toHaveBeenCalledWith('FindPeople');
  });

  it('shows every own workout card the same way: duration, completed exercises, sets and a top sets strip -- no volume', async () => {
    mockFetchFeedItems.mockResolvedValue(feedPage([workoutItem, olderWorkoutItem]));
    renderScreen();

    await screen.findByTestId('feed-item-workout-w0');
    expect(screen.getByTestId('feed-item-workout-w1-duration')).toHaveTextContent(/1h/);
    expect(screen.getByTestId('feed-item-workout-w1-sets')).toHaveTextContent(/12/);
    expect(screen.getByTestId('feed-item-workout-w1-exercises')).toHaveTextContent('2', {
      exact: false,
    });
    expect(screen.queryByTestId('feed-item-workout-w1-volume')).toBeNull();
    expect(screen.queryByTestId('feed-item-workout-w0-volume')).toBeNull();
    expect(screen.getByTestId('feed-item-workout-w0-top-sets-empty')).toBeTruthy();
  });

  it('leaves Duration off the card of a workout logged with none', async () => {
    mockFetchFeedItems.mockResolvedValue(
      feedPage([{ ...workoutItem, workout: { ...workoutItem.workout, durationMinutes: null } }]),
    );
    renderScreen();

    expect(await screen.findByTestId('feed-item-workout-w1-sets')).toHaveTextContent(/12/);
    expect(screen.queryByTestId('feed-item-workout-w1-duration')).toBeNull();
  });

  it("shows each workout's own top sets, one slide per exercise with a real top set", async () => {
    mockFetchFeedItems.mockResolvedValue(feedPage([workoutItem]));
    renderScreen();

    expect(await screen.findByTestId('feed-item-workout-w1-top-sets')).toBeTruthy();
    expect(screen.getByText('Bench Press')).toBeTruthy();
    expect(screen.getByText('225 kg × 8')).toBeTruthy();
    expect(screen.getByText('Lat Pulldown')).toBeTruthy();
  });

  it("shows a friend's workout card with the same stats and top sets strip", async () => {
    mockFetchFeedItems.mockResolvedValue(feedPage([]));
    mockFetchFriendsFeed.mockResolvedValue(
      feedPage([
        {
          kind: 'workout' as const,
          id: 'workout-fw1',
          timestamp: '2026-01-02T13:00:00Z',
          author: { id: 'user-2', username: 'jane', displayName: 'Jane Doe', avatarUrl: null },
          workout: {
            id: 'fw1',
            name: 'Pull Day',
            splitDayName: 'Pull',
            muscleGroups: ['back' as const],
            durationMinutes: 50,
            exerciseCount: 5,
            completedSetCount: 15,
            totalVolumeKg: 1200,
            completedExerciseCount: 5,
            topSets: [
              {
                exerciseId: 'row',
                exerciseName: 'Barbell Row',
                photoUrl: 'https://example.com/row.jpg',
                weightKg: 135,
                reps: 6,
              },
            ],
          },
        },
      ]),
    );
    renderScreen();

    expect(await screen.findByTestId('feed-item-workout-fw1-top-sets')).toBeTruthy();
    expect(screen.getByTestId('feed-item-workout-fw1-top-sets-photo-row-zoom')).toBeTruthy();
    expect(screen.getByTestId('feed-item-workout-fw1-exercises')).toHaveTextContent('5', {
      exact: false,
    });
    expect(screen.getByText('Barbell Row')).toBeTruthy();
    expect(screen.getByText('135 kg × 6')).toBeTruthy();
    expect(screen.queryByTestId('feed-item-workout-fw1-volume')).toBeNull();
  });

  it("shows the account's own name and picture as each card's byline", async () => {
    mockFetchFeedItems.mockResolvedValue(feedPage([workoutItem]));
    renderScreen();

    const card = within(await screen.findByTestId('feed-item-workout-w1'));
    expect(await card.findByText(/^Harbir Bains · /)).toBeTruthy();
  });

  it('navigates to the workout on tap', async () => {
    mockFetchFeedItems.mockResolvedValue(feedPage([workoutItem]));
    renderScreen();
    await screen.findByTestId('feed-item-workout-w1');

    fireEvent.press(screen.getByTestId('feed-item-workout-w1'));
    expect(mockNavigate).toHaveBeenCalledWith('WorkoutDetail', { workoutId: 'w1' });
  });

  it('shows its workouts with no heading over them, and Find People in the side menu', async () => {
    mockFetchFeedItems.mockResolvedValue(feedPage([workoutItem]));
    render(
      <SideMenuContext.Provider value={{ open: jest.fn() }}>
        <MembershipContext.Provider value="everything">
          <ProfileProvider>
            <FeedScreen navigation={navigation} route={route} />
          </ProfileProvider>
        </MembershipContext.Provider>
      </SideMenuContext.Provider>,
    );
    await screen.findByTestId('feed-item-workout-w1');

    // No "Activity" over them: the workouts say what they are (Harbir's call, 2026-12-03).
    expect(screen.getByTestId('feed-activity')).not.toHaveTextContent(/^Activity/);
    expect(screen.queryByTestId('feed-find-people')).toBeNull();
    // The menu's button on the left of the bar, + and the bell on its right.
    expect(screen.getByTestId('feed-header-menu')).toBeTruthy();
    expect(screen.getByTestId('feed-quick-actions')).toBeTruthy();
    expect(screen.getByTestId('feed-notifications')).toBeTruthy();
  });

  it('says no "Feed" anywhere on top -- just the bar\'s actions and its line -- and draws its own pull-to-refresh lights', async () => {
    renderScreen();
    await screen.findByTestId('feed-empty');

    expect(screen.queryByText('Feed', { includeHiddenElements: true })).toBeNull();
    expect(
      screen.queryByTestId('feed-header-small-title', { includeHiddenElements: true }),
    ).toBeNull();
    expect(screen.getByTestId('feed-header-line')).toBeTruthy();
    expect(screen.getByTestId('feed-quick-actions')).toBeTruthy();
    expect(screen.getByTestId('feed-refresh-lights', { includeHiddenElements: true })).toBeTruthy();
    // The system's spinner does the pull but stays out of sight: the lights are the spinner.
    expect(screen.getByTestId('feed-scroll').props.refreshControl.props.tintColor).toBe(
      'transparent',
    );
  });

  it('reads everything again when pulled down, past the staleness gate', async () => {
    mockFetchFeedItems.mockResolvedValue(feedPage([workoutItem]));
    renderScreen();
    await screen.findByTestId('feed-item-workout-w1');
    await waitFor(() => expect(mockFetchFriendsFeed).toHaveBeenCalled());

    const ownBefore = mockFetchFeedItems.mock.calls.length;
    const friendsBefore = mockFetchFriendsFeed.mock.calls.length;
    const liveBefore = mockFetchActiveWorkout.mock.calls.length;
    const badgeBefore = mockUnreadCount.mock.calls.length;
    const refresh = screen.getByTestId('feed-scroll').props.refreshControl;
    expect(refresh.props.refreshing).toBe(false);
    await act(async () => {
      refresh.props.onRefresh();
    });

    expect(mockFetchFeedItems.mock.calls.length).toBeGreaterThan(ownBefore);
    expect(mockFetchFriendsFeed.mock.calls.length).toBeGreaterThan(friendsBefore);
    expect(mockFetchActiveWorkout.mock.calls.length).toBeGreaterThan(liveBefore);
    expect(mockUnreadCount.mock.calls.length).toBeGreaterThan(badgeBefore);
    expect(screen.getByTestId('feed-scroll').props.refreshControl.props.refreshing).toBe(false);
  });

  it('shows no badge on the notifications bell when there are no pending follow requests', async () => {
    renderScreen();
    await screen.findByTestId('feed-empty');

    expect(screen.queryByTestId('feed-notifications-badge')).toBeNull();
  });

  it('badges the notifications bell with the unread notification count, and opens Notifications on tap', async () => {
    mockUnreadCount.mockResolvedValue({ unread: 2 });
    renderScreen();

    expect(await screen.findByTestId('feed-notifications-badge')).toHaveTextContent('2');

    fireEvent.press(screen.getByTestId('feed-notifications'));
    expect(mockNavigate).toHaveBeenCalledWith('Notifications');
  });

  it('badges the bell for a user with no active workout split, even with zero pending requests', async () => {
    mockFetchMyProfile.mockResolvedValue({
      id: 'user-1',
      email: 'a@example.com',
      role: 'user',
      displayName: 'Harbir Bains',
      username: null,
      weightUnit: 'kg',
      workoutAccentColor: null,
      nutritionAccentColor: null,
      avatarUrl: null,
      activeWorkoutSplitId: null,
    });
    renderScreen();

    expect(await screen.findByTestId('feed-notifications-badge')).toHaveTextContent('1');
  });

  it('badges the bell for a user with no saved nutrition goals', async () => {
    mockFetchNutritionGoals.mockResolvedValue({
      calories: null,
      proteinG: null,
      carbsG: null,
      fatG: null,
    });
    renderScreen();

    expect(await screen.findByTestId('feed-notifications-badge')).toHaveTextContent('1');
  });

  it('adds pending requests and both setup reminders together into one total', async () => {
    mockFetchMyProfile.mockResolvedValue({
      id: 'user-1',
      email: 'a@example.com',
      role: 'user',
      displayName: 'Harbir Bains',
      username: null,
      weightUnit: 'kg',
      workoutAccentColor: null,
      nutritionAccentColor: null,
      avatarUrl: null,
      activeWorkoutSplitId: null,
    });
    mockFetchNutritionGoals.mockResolvedValue({
      calories: null,
      proteinG: null,
      carbsG: null,
      fatG: null,
    });
    mockUnreadCount.mockResolvedValue({ unread: 1 });
    renderScreen();

    expect(await screen.findByTestId('feed-notifications-badge')).toHaveTextContent('3');
  });

  // Harbir's call, 2026-12-04: the counter goes once the Notification Centre has been opened.
  describe('once the Notification Centre has been opened', () => {
    beforeEach(() => forgetCentreVisits());
    afterEach(async () => {
      forgetCentreVisits();
      await AsyncStorage.removeItem('@progresso/notificationCentre/user-1');
    });

    it('reads the counter again straight away on coming back -- it read them all', async () => {
      mockUnreadCount.mockResolvedValue({ unread: 2 });
      renderScreen();
      expect(await screen.findByTestId('feed-notifications-badge')).toHaveTextContent('2');

      // Opened and read, well inside the counter's staleness window.
      let readAll: (value: { unread: number }) => void = () => undefined;
      noteCentreOpened('user-1', new Promise((resolve) => (readAll = resolve)));
      const asked = mockUnreadCount.mock.calls.length;
      const calls = navigation.addListener.mock.calls;
      const [, focusCallback] = calls[calls.length - 1];
      await act(async () => {
        focusCallback();
      });

      // Gone at once, and read again only once the centre's read has landed.
      expect(screen.queryByTestId('feed-notifications-badge')).toBeNull();
      expect(mockUnreadCount.mock.calls.length).toBe(asked);
      mockUnreadCount.mockResolvedValue({ unread: 0 });
      await act(async () => {
        readAll({ unread: 0 });
      });
      await waitFor(() => expect(mockUnreadCount.mock.calls.length).toBeGreaterThan(asked));
      expect(screen.queryByTestId('feed-notifications-badge')).toBeNull();
    });

    it('stops counting a setup reminder the centre has shown, but not one it hasn’t', async () => {
      await noteRemindersShown('user-1', ['no-split']);
      mockFetchMyProfile.mockResolvedValue({
        id: 'user-1',
        email: 'a@example.com',
        role: 'user',
        displayName: 'Harbir Bains',
        username: null,
        weightUnit: 'kg',
        workoutAccentColor: null,
        nutritionAccentColor: null,
        avatarUrl: null,
        activeWorkoutSplitId: null,
      });
      mockFetchNutritionGoals.mockResolvedValue({
        calories: null,
        proteinG: null,
        carbsG: null,
        fatG: null,
      });
      renderScreen();

      // The split reminder's been seen; the nutrition one hasn't.
      expect(await screen.findByTestId('feed-notifications-badge')).toHaveTextContent('1');
    });

    it('counts a new notification that comes in afterwards', async () => {
      noteCentreOpened('user-1', Promise.resolve({ unread: 0 }));
      await noteRemindersShown('user-1', []);
      mockUnreadCount.mockResolvedValue({ unread: 1 });
      renderScreen();

      expect(await screen.findByTestId('feed-notifications-badge')).toHaveTextContent('1');
    });
  });

  it('has no menu button: the side menu went (its pages are in the tabs)', async () => {
    await renderScreen();
    await waitFor(() => expect(screen.queryByTestId('feed-open-menu')).toBeNull());
  });

  it('opens a quick-actions sheet from the header "+", offering Start Workout and Log Food', async () => {
    renderScreen();
    await screen.findByTestId('feed-empty');

    expect(screen.queryByTestId('feed-quick-action-start-workout')).toBeNull();
    fireEvent.press(screen.getByTestId('feed-quick-actions'));

    expect(screen.getByTestId('feed-quick-action-start-workout')).toBeTruthy();
    expect(screen.getByTestId('feed-quick-action-log-food')).toBeTruthy();
    // Scan Barcode moved to Nutrition's own actions -- see NutritionTodayScreen.test.tsx.
    expect(screen.queryByTestId('feed-quick-action-scan-barcode')).toBeNull();
  });

  it('offers Log Food only with Nutrition in the membership -- never to a Workouts member', async () => {
    renderScreen('workouts');
    await screen.findByTestId('feed-empty');

    expect(screen.getByTestId('feed-empty-action-find-people')).toBeTruthy();
    expect(screen.queryByTestId('feed-empty-action-log-food')).toBeNull();

    fireEvent.press(screen.getByTestId('feed-quick-actions'));
    expect(screen.getByTestId('feed-quick-action-start-workout')).toBeTruthy();
    expect(screen.queryByTestId('feed-quick-action-log-food')).toBeNull();
  });

  it('starting a workout from the quick-actions sheet navigates to New Workout and closes the sheet', async () => {
    renderScreen();
    await screen.findByTestId('feed-empty');
    fireEvent.press(screen.getByTestId('feed-quick-actions'));

    fireEvent.press(screen.getByTestId('feed-quick-action-start-workout'));

    expect(mockNavigate).toHaveBeenCalledWith('NewWorkout');
    expect(screen.queryByTestId('feed-quick-action-start-workout')).toBeNull();
  });

  it('logging food from the quick-actions sheet navigates to Food Library and closes the sheet', async () => {
    renderScreen();
    await screen.findByTestId('feed-empty');
    fireEvent.press(screen.getByTestId('feed-quick-actions'));

    fireEvent.press(screen.getByTestId('feed-quick-action-log-food'));

    expect(mockNavigate).toHaveBeenCalledWith('FoodLibrary');
    expect(screen.queryByTestId('feed-quick-action-log-food')).toBeNull();
  });

  it('reloads on focus without showing the loading indicator again', async () => {
    mockFetchFeedItems.mockResolvedValue(feedPage([workoutItem]));
    renderScreen();
    await screen.findByTestId('feed-item-workout-w1');

    const calls = navigation.addListener.mock.calls;
    const [, focusCallback] = calls[calls.length - 1];
    mockFetchFeedItems.mockResolvedValue(feedPage([workoutItem, olderWorkoutItem]));
    await act(async () => {
      focusCallback();
    });

    expect(screen.queryByTestId('feed-loading')).toBeNull();
    expect(await screen.findByTestId('feed-item-workout-w0')).toBeTruthy();
  });

  it('skips reloading friends, badges, and the next-workout preview on a quick second focus, but always reloads your own feed and the live check', async () => {
    mockFetchWorkoutSplitDetail.mockResolvedValue({ id: 'split-1', days: [] });
    renderScreen();
    await screen.findByTestId('feed-empty');
    await waitFor(() => expect(mockFetchWorkoutSplitDetail).toHaveBeenCalledTimes(1));

    // The navigation mock re-registers (and so re-fires) 'focus' a few times of its own
    // accord while dependencies settle during mount, before this test's own explicit
    // extra focus below -- so absolute counts aren't meaningful here, only whether this
    // one additional focus, at the same real-world moment as the one before it, adds
    // another call or not.
    const friendsBefore = mockFetchFriendsFeed.mock.calls.length;
    const badgeBefore = mockUnreadCount.mock.calls.length;
    const nextWorkoutBefore = mockFetchWorkoutSplitDetail.mock.calls.length;
    const ownFeedBefore = mockFetchFeedItems.mock.calls.length;
    const liveBefore = mockFetchActiveWorkout.mock.calls.length;

    const calls = navigation.addListener.mock.calls;
    const [, focusCallback] = calls[calls.length - 1];
    await act(async () => {
      focusCallback();
    });

    // Well inside the stale window -- skipped.
    expect(mockFetchFriendsFeed.mock.calls.length).toBe(friendsBefore);
    expect(mockUnreadCount.mock.calls.length).toBe(badgeBefore);
    expect(mockFetchWorkoutSplitDetail.mock.calls.length).toBe(nextWorkoutBefore);
    // Your own feed and the live-workout check have no staleness window at all.
    expect(mockFetchFeedItems.mock.calls.length).toBeGreaterThan(ownFeedBefore);
    expect(mockFetchActiveWorkout.mock.calls.length).toBeGreaterThan(liveBefore);
  });

  it('reloads friends, badges, and the next-workout preview again once the stale window has passed', async () => {
    mockFetchWorkoutSplitDetail.mockResolvedValue({ id: 'split-1', days: [] });
    renderScreen();
    await screen.findByTestId('feed-empty');
    await waitFor(() => expect(mockFetchWorkoutSplitDetail).toHaveBeenCalledTimes(1));

    const friendsBefore = mockFetchFriendsFeed.mock.calls.length;
    const badgeBefore = mockUnreadCount.mock.calls.length;
    const nextWorkoutBefore = mockFetchWorkoutSplitDetail.mock.calls.length;

    const calls = navigation.addListener.mock.calls;
    const [, focusCallback] = calls[calls.length - 1];
    const now = jest.spyOn(Date, 'now');
    now.mockReturnValue(Date.now() + 46_000);
    await act(async () => {
      focusCallback();
    });
    now.mockRestore();

    expect(mockFetchFriendsFeed.mock.calls.length).toBeGreaterThan(friendsBefore);
    expect(mockUnreadCount.mock.calls.length).toBeGreaterThan(badgeBefore);
    expect(mockFetchWorkoutSplitDetail.mock.calls.length).toBeGreaterThan(nextWorkoutBefore);
  });

  it('renders no bare text outside <Text>', async () => {
    mockFetchFeedItems.mockResolvedValue(feedPage([workoutItem, olderWorkoutItem]));
    renderScreen();
    await screen.findByTestId('feed-item-workout-w0');

    expectNoBareText();
  });
});

describe('FeedScreen -- Meet Day activity rows', () => {
  it('never tints a row with an accent color', async () => {
    mockFetchMyProfile.mockResolvedValue({
      id: 'user-1',
      email: 'a@example.com',
      role: 'user',
      displayName: null,
      username: null,
      weightUnit: 'kg',
      // Even with per-mode accent colors set, a regular card never uses
      // them -- only the one Next Workout hero does.
      workoutAccentColor: '#2F80FF',
      nutritionAccentColor: '#10B981',
    });
    mockFetchFeedItems.mockResolvedValue(feedPage([workoutItem, olderWorkoutItem]));
    renderScreen();
    await screen.findByTestId('feed-item-workout-w0');

    const newerCard = StyleSheet.flatten(screen.getByTestId('feed-item-workout-w1').props.style);
    const olderCard = StyleSheet.flatten(screen.getByTestId('feed-item-workout-w0').props.style);
    expect(newerCard.backgroundColor).toBe(olderCard.backgroundColor);
    expect(newerCard.backgroundColor).not.toBe('#2F80FF');
    expect(newerCard.backgroundColor).not.toBe('#10B981');
  });

  it('draws each workout as a row on a hairline -- never a card of its own', async () => {
    mockFetchFeedItems.mockResolvedValue(feedPage([workoutItem, olderWorkoutItem]));
    renderScreen();
    await screen.findByTestId('feed-item-workout-w0');

    const rows = screen.UNSAFE_queryAllByType(WorkoutFeedCard);
    expect(rows).toHaveLength(2);
    expect(rows.every((row) => row.props.divider)).toBe(true);
    expect(
      screen
        .UNSAFE_queryAllByType(Card)
        .filter((card) => String(card.props.testID).startsWith('feed-item')),
    ).toHaveLength(0);
  });
});

describe('FeedScreen -- merged Friends activity', () => {
  const friendWorkoutItem = {
    kind: 'workout' as const,
    id: 'workout-fw1',
    timestamp: '2026-01-02T13:00:00Z',
    author: { id: 'user-2', username: 'jane', displayName: 'Jane Doe', avatarUrl: null },
    workout: {
      id: 'fw1',
      name: 'Pull Day',
      splitDayName: 'Pull',
      muscleGroups: ['back' as const],
      durationMinutes: 50,
      exerciseCount: 5,
      completedSetCount: 15,
      totalVolumeKg: 1200,
      completedExerciseCount: 5,
      topSets: [
        { exerciseId: 'row', exerciseName: 'Barbell Row', photoUrl: null, weightKg: 135, reps: 6 },
      ],
    },
  };

  it("shows your own and friends' activity together in one list, no tab needed", async () => {
    mockFetchFeedItems.mockResolvedValue(feedPage([workoutItem]));
    mockFetchFriendsFeed.mockResolvedValue(feedPage([friendWorkoutItem]));
    renderScreen();

    expect(await screen.findByTestId('feed-item-workout-w1')).toBeTruthy();
    expect(await screen.findByTestId('feed-item-workout-fw1')).toBeTruthy();
    expect(screen.queryByTestId('feed-tab-friends')).toBeNull();
  });

  it('sorts the merged list by recency regardless of source', async () => {
    // friendWorkoutItem (2026-01-02) is newer than workoutItem (2026-01-01).
    mockFetchFeedItems.mockResolvedValue(feedPage([workoutItem]));
    mockFetchFriendsFeed.mockResolvedValue(feedPage([friendWorkoutItem]));
    renderScreen();
    await screen.findByTestId('feed-item-workout-fw1');

    const rows = screen.UNSAFE_queryAllByType(WorkoutFeedCard);
    expect(rows[0].props.workout.id).toBe('fw1');
    expect(rows[1].props.workout.id).toBe('w1');
  });

  it("shows a friend's own name as the card byline, not the signed-in account's", async () => {
    mockFetchFriendsFeed.mockResolvedValue(feedPage([friendWorkoutItem]));
    renderScreen();

    const card = within(await screen.findByTestId('feed-item-workout-fw1'));
    expect(await card.findByText(/^Jane Doe · /)).toBeTruthy();
  });

  it('has no More button on any workout -- report and block are on the workout itself', async () => {
    mockFetchFeedItems.mockResolvedValue(feedPage([workoutItem]));
    mockFetchFriendsFeed.mockResolvedValue(feedPage([friendWorkoutItem]));
    renderScreen();
    await screen.findByTestId('feed-item-workout-fw1');

    expect(screen.queryByTestId('feed-item-workout-w1-more')).toBeNull();
    expect(screen.queryByTestId('feed-item-workout-fw1-more')).toBeNull();
  });

  it("takes a blocked friend's workouts off Feed straight away, wherever they were blocked", async () => {
    mockFetchFriendsFeed.mockResolvedValue(feedPage([friendWorkoutItem]));
    renderScreen();
    await screen.findByTestId('feed-item-workout-fw1');

    act(() => announceBlocked('user-2'));

    await waitFor(() => expect(screen.queryByTestId('feed-item-workout-fw1')).toBeNull());
  });

  it("opens a friend's workout read-only, and their name opens their profile", async () => {
    mockFetchFriendsFeed.mockResolvedValue(feedPage([friendWorkoutItem]));
    renderScreen();
    await screen.findByTestId('feed-item-workout-fw1');

    fireEvent.press(screen.getByTestId('feed-item-workout-fw1'));
    expect(mockNavigate).toHaveBeenCalledWith('WorkoutDetail', {
      workoutId: 'fw1',
      authorId: 'user-2',
    });

    fireEvent.press(screen.getByTestId('feed-item-workout-fw1-author'));
    expect(mockNavigate).toHaveBeenCalledWith('PersonProfile', { userId: 'user-2' });
  });

  it('shows each card its likes and comments, liking at a tap and opening its comments in a sheet', async () => {
    const { getSocialSummary, likeWorkout } = jest.requireMock('../lib/api') as {
      getSocialSummary: jest.Mock;
      likeWorkout: jest.Mock;
    };
    getSocialSummary.mockResolvedValue({
      fw1: { likeCount: 2, commentCount: 1, likedByMe: false },
    });
    mockFetchFriendsFeed.mockResolvedValue(feedPage([friendWorkoutItem]));
    renderScreen();

    expect(await screen.findByTestId('feed-item-workout-fw1-social-like-count')).toHaveTextContent(
      '2',
    );
    fireEvent.press(screen.getByTestId('feed-item-workout-fw1-social-like'));
    expect(screen.getByTestId('feed-item-workout-fw1-social-like-count')).toHaveTextContent('3');
    await waitFor(() => expect(likeWorkout).toHaveBeenCalledWith('token-123', 'fw1'));

    // Comments open in a sheet over Feed, ready to type -- never the whole workout's page.
    fireEvent.press(screen.getByTestId('feed-item-workout-fw1-social-comments'));
    expect(screen.getByTestId('comments-sheet')).toBeTruthy();
    expect(mockNavigate).not.toHaveBeenCalledWith('WorkoutDetail', expect.anything());
    fireEvent.press(screen.getByTestId('comments-sheet-close'));
    expect(screen.queryByTestId('comments-sheet')).toBeNull();
    getSocialSummary.mockResolvedValue({});
  });

  it('a friends-feed failure does not block your own activity from showing', async () => {
    mockFetchFeedItems.mockResolvedValue(feedPage([workoutItem]));
    mockFetchFriendsFeed.mockRejectedValue(new Error('friends feed down'));
    renderScreen();

    expect(await screen.findByTestId('feed-item-workout-w1')).toBeTruthy();
    expect(screen.queryByTestId('feed-error')).toBeNull();
  });

  it('shows a blocking error only when there is nothing at all to show', async () => {
    mockFetchFeedItems.mockRejectedValue(new Error('network error'));
    mockFetchFriendsFeed.mockRejectedValue(new Error('friends feed down'));
    renderScreen();

    expect(await screen.findByTestId('feed-error')).toBeTruthy();
  });

  it('paginates both sources together behind one Load More', async () => {
    mockFetchFeedItems.mockResolvedValueOnce(feedPage([workoutItem], false));
    mockFetchFriendsFeed.mockResolvedValueOnce(feedPage([friendWorkoutItem], true));
    renderScreen();
    await screen.findByTestId('feed-item-workout-fw1');
    expect(screen.getByTestId('feed-load-more')).toBeTruthy();

    const olderFriendWorkoutItem = {
      ...friendWorkoutItem,
      id: 'workout-fw0',
      timestamp: '2026-01-01T13:00:00Z',
      workout: { ...friendWorkoutItem.workout, id: 'fw0' },
    };
    mockFetchFriendsFeed.mockResolvedValueOnce(feedPage([olderFriendWorkoutItem], false));
    fireEvent.press(screen.getByTestId('feed-load-more'));

    expect(mockFetchFriendsFeed).toHaveBeenLastCalledWith('token-123', 1);
    expect(await screen.findByTestId('feed-item-workout-fw0')).toBeTruthy();
    expect(screen.getByTestId('feed-item-workout-fw1')).toBeTruthy();
    expect(screen.getByTestId('feed-item-workout-w1')).toBeTruthy();
    // Neither source has more left, so the button is gone.
    expect(screen.queryByTestId('feed-load-more')).toBeNull();
  });
});

describe('FeedScreen -- Load More', () => {
  it('shows no Load More button when there is nothing further back', async () => {
    mockFetchFeedItems.mockResolvedValue(feedPage([workoutItem], false));
    renderScreen();

    await screen.findByTestId('feed-item-workout-w1');
    expect(screen.queryByTestId('feed-load-more')).toBeNull();
  });

  it('pages in older workouts, appended after the current ones, and reports busy while loading', async () => {
    mockFetchFeedItems.mockResolvedValueOnce(feedPage([workoutItem], true));
    renderScreen();
    await screen.findByTestId('feed-item-workout-w1');
    expect(screen.getByTestId('feed-load-more')).toHaveTextContent('Load More');

    mockFetchFeedItems.mockResolvedValueOnce(feedPage([olderWorkoutItem], false));
    fireEvent.press(screen.getByTestId('feed-load-more'));

    expect(mockFetchFeedItems).toHaveBeenLastCalledWith('user-1', 1);
    expect(await screen.findByTestId('feed-item-workout-w0')).toBeTruthy();
    // Still shows the first page's item too -- Load More appends, it doesn't replace.
    expect(screen.getByTestId('feed-item-workout-w1')).toBeTruthy();
    // No more pages left, so the button is gone.
    expect(screen.queryByTestId('feed-load-more')).toBeNull();
  });

  it('does not fetch again while a load is already in flight', async () => {
    mockFetchFeedItems.mockResolvedValueOnce(feedPage([workoutItem], true));
    renderScreen();
    await screen.findByTestId('feed-load-more');

    mockFetchFeedItems.mockReturnValueOnce(new Promise(() => undefined));
    fireEvent.press(screen.getByTestId('feed-load-more'));
    fireEvent.press(screen.getByTestId('feed-load-more'));

    expect(mockFetchFeedItems).toHaveBeenCalledTimes(2);
  });
});

const oneDaySplit = {
  id: 'split-1',
  name: 'PPL',
  days: [{ id: 'day-push', name: 'Push', orderIndex: 1, muscleGroups: ['chest' as const] }],
};

describe('FeedScreen -- workout cards', () => {
  it("shows the author's photo big enough to tell who it is", async () => {
    mockFetchFeedItems.mockResolvedValue(feedPage([workoutItem]));
    renderScreen();

    // Your own picture is hidden from VoiceOver -- the byline already says it's you.
    const author = await screen.findByTestId('feed-item-workout-w1-author', {
      includeHiddenElements: true,
    });
    expect(within(author).UNSAFE_getByType(Avatar).props.size).toBe(44);
  });
});

describe('FeedScreen -- shows all at once', () => {
  const api = () =>
    jest.requireMock('../lib/api') as {
      getSocialSummary: jest.Mock;
    };
  afterEach(() => {
    api().getSocialSummary.mockResolvedValue({});
  });

  it('keeps its placeholders until the likes are in, then shows the cards with them', async () => {
    let answer: (value: unknown) => void = () => undefined;
    api().getSocialSummary.mockReturnValue(
      new Promise((resolve) => {
        answer = resolve;
      }),
    );
    mockFetchFeedItems.mockResolvedValue(feedPage([workoutItem]));
    renderScreen();

    await waitFor(() => expect(api().getSocialSummary).toHaveBeenCalled());
    expect(screen.getByTestId('feed-loading')).toBeTruthy();
    expect(screen.queryByTestId('feed-item-workout-w1')).toBeNull();
    expect(screen.queryByTestId('feed-start-workout')).toBeNull();

    await act(async () => {
      answer({ w1: { likeCount: 4, commentCount: 0, likedByMe: false } });
    });

    expect(screen.getByTestId('feed-item-workout-w1-social-like-count')).toHaveTextContent('4');
    await waitFor(() => expect(screen.queryByTestId('feed-loading')).toBeNull());
  });

  it('shows what it has after a few seconds when one part is slow', async () => {
    jest.useFakeTimers();
    try {
      api().getSocialSummary.mockReturnValue(new Promise(() => undefined));
      mockFetchFeedItems.mockResolvedValue(feedPage([workoutItem]));
      renderScreen();
      await act(async () => {
        await Promise.resolve();
      });
      expect(screen.getByTestId('feed-loading')).toBeTruthy();

      await act(async () => {
        jest.advanceTimersByTime(3000);
      });

      expect(screen.getByTestId('feed-item-workout-w1')).toBeTruthy();
    } finally {
      jest.useRealTimers();
    }
  });

  it('opens again with the likes it showed, while it reads them again', async () => {
    api().getSocialSummary.mockResolvedValue({
      w1: { likeCount: 2, commentCount: 1, likedByMe: true },
    });
    mockFetchFeedItems.mockResolvedValue(feedPage([workoutItem]));
    const first = renderScreen();
    expect(await screen.findByTestId('feed-item-workout-w1-social-like-count')).toHaveTextContent(
      '2',
    );
    first.unmount();

    api().getSocialSummary.mockReturnValue(new Promise(() => undefined));
    renderScreen();

    expect(screen.getByTestId('feed-item-workout-w1-social-like-count')).toHaveTextContent('2');
  });
});

describe('FeedScreen reopened', () => {
  it('shows what it showed last time at once -- no placeholder -- while it refreshes', async () => {
    mockFetchFeedItems.mockResolvedValue(feedPage([workoutItem]));
    const first = renderScreen();
    expect(await screen.findByTestId('feed-item-workout-w1')).toBeTruthy();
    first.unmount();

    // Opened again (a section switch makes a fresh page); its refresh hasn't come back yet.
    mockFetchFeedItems.mockReturnValue(new Promise(() => undefined));
    renderScreen();

    expect(screen.getByTestId('feed-item-workout-w1')).toBeTruthy();
    expect(screen.queryByTestId('feed-loading')).toBeNull();
    expect(mockFetchFeedItems).toHaveBeenCalledTimes(2);
  });

  it('shows placeholders, not a spinner, the very first time', () => {
    mockFetchFeedItems.mockReturnValue(new Promise(() => undefined));
    renderScreen();

    expect(screen.getByTestId('feed-loading').props.accessibilityLabel).toBe('Loading');
  });
});

describe('FeedScreen -- greeting', () => {
  it('greets them by first name for the time of day, above everything else', async () => {
    renderScreen();

    const greeting = await screen.findByTestId('feed-greeting-headline');
    expect(greeting.props.children).toBe(greetingFor(new Date(), 'Harbir').headline);
    expect(greeting.props.accessibilityRole).toBe('header');
  });

  it('sits across the top of the next workout, over it, as one piece', async () => {
    mockFetchWorkoutSplitDetail.mockResolvedValue(oneDaySplit);
    mockFetchLastWorkoutSplitDayId.mockResolvedValue(null);
    renderScreen();

    const card = await screen.findByTestId('feed-next-workout');
    expect(within(card).getByTestId('feed-greeting')).toHaveTextContent(
      greetingFor(new Date(), 'Harbir').line,
      { exact: false },
    );
    // Once, in the card -- never again above it.
    expect(screen.getAllByTestId('feed-greeting')).toHaveLength(1);
    // The workout is the one button VoiceOver opens; the greeting is read as itself.
    expect(card.props.accessible).toBe(false);
    const body = screen.getByTestId('feed-next-workout-body');
    expect(body.props.accessibilityRole).toBe('button');
    expect(body.props.accessibilityLabel).toMatch(/^Next workout: Push/);
    fireEvent(body, 'accessibilityAction', { nativeEvent: { actionName: 'activate' } });
    expect(mockNavigate).toHaveBeenCalledWith('NewWorkout');
  });

  it('sits in Start a Workout the same way, with no split chosen', async () => {
    mockFetchMyProfile.mockResolvedValue({
      id: 'user-1',
      email: 'a@example.com',
      role: 'user',
      displayName: 'Harbir Bains',
      username: null,
      weightUnit: 'kg',
      workoutAccentColor: null,
      nutritionAccentColor: null,
      avatarUrl: null,
      activeWorkoutSplitId: null,
    });
    renderScreen();

    const card = await screen.findByTestId('feed-start-workout');
    expect(within(card).getByTestId('feed-greeting-headline')).toBeTruthy();
    expect(screen.getAllByTestId('feed-greeting')).toHaveLength(1);
  });
});

describe('FeedScreen -- Next Workout widget', () => {
  it("shows the next day in the active split's rotation, and taps through to Start Workout", async () => {
    mockFetchWorkoutSplitDetail.mockResolvedValue(oneDaySplit);
    mockFetchLastWorkoutSplitDayId.mockResolvedValue(null);
    renderScreen();

    const card = await screen.findByTestId('feed-next-workout');
    expect(card).toHaveTextContent('Push', { exact: false });
    expect(mockFetchWorkoutSplitDetail).toHaveBeenCalledWith('split-1');

    fireEvent.press(card);
    expect(mockNavigate).toHaveBeenCalledWith('NewWorkout');
  });

  it('offers to start any workout, the same way, for a user with no active workout split', async () => {
    mockFetchMyProfile.mockResolvedValue({
      id: 'user-1',
      email: 'a@example.com',
      role: 'user',
      displayName: 'Harbir Bains',
      username: null,
      weightUnit: 'kg',
      workoutAccentColor: null,
      nutritionAccentColor: null,
      avatarUrl: null,
      activeWorkoutSplitId: null,
    });
    renderScreen();

    const card = await screen.findByTestId('feed-start-workout');
    expect(card).toHaveTextContent(/Start a Workout.*No split chosen yet/);
    expect(screen.getByTestId('feed-start-workout-body').props.accessibilityLabel).toBe(
      'Start a workout. No split chosen yet',
    );
    expect(screen.queryByTestId('feed-next-workout')).toBeNull();
    expect(mockFetchWorkoutSplitDetail).not.toHaveBeenCalled();
    // The same hero: Meet Day's raised surface, with the amber button (the theme's accent).
    expect(StyleSheet.flatten(card.props.style).backgroundColor).toBe(colors.surface);
    expect(screen.UNSAFE_getByType(PrimaryButton).props.accentColor).toBeUndefined();

    fireEvent.press(card);
    expect(mockNavigate).toHaveBeenCalledWith('NewWorkout');
  });

  it('offers to start any workout when the active split has no days', async () => {
    mockFetchWorkoutSplitDetail.mockResolvedValue({ id: 'split-1', name: 'Empty', days: [] });
    mockFetchLastWorkoutSplitDayId.mockResolvedValue(null);
    renderScreen();

    expect(await screen.findByTestId('feed-start-workout')).toHaveTextContent(
      /Your split has no days yet/,
    );
    expect(screen.queryByTestId('feed-next-workout')).toBeNull();
  });

  it('never offers it while the next split day is still being read', async () => {
    mockFetchWorkoutSplitDetail.mockReturnValue(new Promise(() => undefined));
    renderScreen();
    await screen.findByTestId('feed-empty');

    expect(screen.queryByTestId('feed-start-workout')).toBeNull();
    expect(screen.queryByTestId('feed-next-workout')).toBeNull();
  });

  it('keeps showing the next day when reading it again fails', async () => {
    mockFetchWorkoutSplitDetail.mockResolvedValue(oneDaySplit);
    mockFetchLastWorkoutSplitDayId.mockResolvedValue(null);
    renderScreen();
    await screen.findByTestId('feed-next-workout');

    mockFetchWorkoutSplitDetail.mockRejectedValue(new Error('offline'));
    const calls = navigation.addListener.mock.calls;
    const [, focusCallback] = calls[calls.length - 1];
    const now = jest.spyOn(Date, 'now');
    now.mockReturnValue(Date.now() + 46_000);
    await act(async () => {
      focusCallback();
    });
    now.mockRestore();

    await waitFor(() => expect(mockFetchWorkoutSplitDetail).toHaveBeenCalledTimes(2));
    expect(screen.getByTestId('feed-next-workout')).toHaveTextContent(/Push/);
    expect(screen.queryByTestId('feed-start-workout')).toBeNull();
  });

  it('shows up as soon as the active split loads, without needing a second focus', async () => {
    // Regression guard: activeWorkoutSplitId arrives from ProfileProvider's
    // own async fetch, after Feed's first focus event has already fired.
    mockFetchWorkoutSplitDetail.mockResolvedValue(oneDaySplit);
    mockFetchLastWorkoutSplitDayId.mockResolvedValue(null);
    renderScreen();

    expect(await screen.findByTestId('feed-next-workout')).toBeTruthy();
  });

  it("is the one hero card: Meet Day's raised surface with a hairline edge, and the amber Start Workout button", async () => {
    mockFetchWorkoutSplitDetail.mockResolvedValue(oneDaySplit);
    mockFetchLastWorkoutSplitDayId.mockResolvedValue(null);
    renderScreen();

    const card = await screen.findByTestId('feed-next-workout');
    expect(StyleSheet.flatten(card.props.style).backgroundColor).toBe(colors.surface);
    expect(
      StyleSheet.flatten(screen.getByTestId('feed-next-workout-edge').props.style).borderColor,
    ).toBe(colors.hairline);
    const button = screen.UNSAFE_getByType(PrimaryButton);
    expect(button.props.accentColor).toBeUndefined();
    expect(button.props.label).toBe('Start Workout');
  });

  it("lays the day's plan out as an attempt card: each exercise, a box per set, last time's sets inside", async () => {
    mockFetchWorkoutSplitDetail.mockResolvedValue(oneDaySplit);
    mockFetchLastWorkoutSplitDayId.mockResolvedValue(null);
    jest.mocked(fetchDayPlan).mockResolvedValue([
      {
        id: 'p1',
        exerciseId: 'ex-bench',
        exerciseName: 'Bench Press',
        muscleGroup: 'chest',
        movementType: 'bilateral',
        measurementType: 'weight_reps',
        position: 1,
        targetSets: 3,
      },
    ] as never);
    jest.mocked(fetchPreviousPerformance).mockResolvedValue({
      performedAt: '2026-11-28T10:00:00Z',
      sets: [
        {
          id: 's1',
          setIndex: 1,
          weightKg: 100,
          reps: 8,
          durationSeconds: null,
          side: null,
          completedAt: '2026-11-28T10:05:00Z',
        },
      ],
    } as never);
    renderScreen();

    expect(await screen.findByTestId('feed-next-workout-plan')).toHaveTextContent(
      /1 exercise · 3 sets.*Last time, kg.*Bench Press/,
    );
    expect(await screen.findByText('100×8')).toBeTruthy();
    expect(screen.getByTestId('feed-next-workout-up-next')).toHaveTextContent('Up next');
    // Never the day before it (Harbir's call, 2026-12-05).
    expect(screen.getByTestId('feed-next-workout')).not.toHaveTextContent(/after /);
    jest.mocked(fetchDayPlan).mockResolvedValue([]);
    jest.mocked(fetchPreviousPerformance).mockResolvedValue(null);
  });
});

describe('FeedScreen live workout', () => {
  it('shows a workout that is still open, so reopening the app finds it', async () => {
    mockFetchActiveWorkout.mockResolvedValue({
      id: 'live-1',
      name: 'Leg Day',
      performedAt: '2026-10-05T10:00:00Z',
      completedAt: null,
      workoutSplitDayId: null,
    });
    renderScreen();

    expect(await screen.findByTestId('feed-live-workout')).toHaveTextContent('Leg Day', {
      exact: false,
    });
  });

  it('resumes that workout when it is tapped', async () => {
    mockFetchActiveWorkout.mockResolvedValue({
      id: 'live-1',
      name: 'Leg Day',
      performedAt: '2026-10-05T10:00:00Z',
      completedAt: null,
      workoutSplitDayId: null,
    });
    renderScreen();

    fireEvent.press(await screen.findByTestId('feed-live-workout'));
    expect(mockNavigate).toHaveBeenCalledWith('ActiveWorkout', { workoutId: 'live-1' });
  });

  it('shows nothing when no workout is open', async () => {
    mockFetchActiveWorkout.mockResolvedValue(null);
    renderScreen();

    await waitFor(() => expect(mockFetchActiveWorkout).toHaveBeenCalled());
    expect(screen.queryByTestId('feed-live-workout')).toBeNull();
  });

  it('shows a live group workout and a live trainer session on the dashboard, to resume', async () => {
    const { listGroups } = jest.requireMock('../lib/api') as { listGroups: jest.Mock };
    const { fetchMyOpenLiveSessions } = jest.requireMock('../trainer/clientQueries') as {
      fetchMyOpenLiveSessions: jest.Mock;
    };
    listGroups.mockResolvedValue([
      {
        id: 'g1',
        name: 'Thursday legs',
        hostId: 'me',
        myRole: 'host',
        startedAt: '2026-10-06T09:00:00.000Z',
      },
    ]);
    fetchMyOpenLiveSessions.mockResolvedValue([
      {
        workoutId: 'w7',
        clientId: 'c1',
        clientName: 'Purnima',
        startedAt: '2026-10-06T09:00:00.000Z',
      },
    ]);
    renderScreen();

    expect(await screen.findByTestId('feed-live-group-g1')).toHaveTextContent(/Thursday legs/);
    expect(screen.getByTestId('feed-live-session-w7')).toHaveTextContent(/Purnima/);
  });

  it('shows several open group workouts as one card, not a card each', async () => {
    const { listGroups } = jest.requireMock('../lib/api') as { listGroups: jest.Mock };
    listGroups.mockResolvedValue([
      {
        id: 'g1',
        name: 'Old one',
        hostId: 'me',
        myRole: 'host',
        startedAt: '2026-09-01T09:00:00.000Z',
      },
      {
        id: 'g2',
        name: 'Older one',
        hostId: 'me',
        myRole: 'host',
        startedAt: '2026-08-01T09:00:00.000Z',
      },
      {
        id: 'g3',
        name: 'Oldest one',
        hostId: 'me',
        myRole: 'member',
        startedAt: '2026-07-01T09:00:00.000Z',
      },
    ]);
    renderScreen();

    expect(await screen.findByTestId('feed-live-groups')).toHaveTextContent(/3 group workouts/);
    expect(screen.queryByTestId('feed-live-group-g1')).toBeNull();
    expect(screen.queryByTestId('feed-live-group-g2')).toBeNull();
  });

  it('is the hero while it is open: Workout in Progress, its name, and Resume Workout', async () => {
    mockFetchActiveWorkout.mockResolvedValue({
      id: 'live-1',
      name: 'Leg Day',
      performedAt: '2026-10-05T10:00:00Z',
      completedAt: null,
      workoutSplitDayId: null,
    });
    renderScreen();

    const hero = await screen.findByTestId('feed-live-workout');
    // Its pill over its name.
    expect(hero).toHaveTextContent(/In progress.*Leg Day.*Your workout · started/);
    expect(StyleSheet.flatten(hero.props.style).backgroundColor).toBe(colors.surface);
    const button = screen.UNSAFE_getByType(PrimaryButton);
    expect(button.props.label).toBe('Resume Workout');
    expect(button.props.accentColor).toBeUndefined();
  });

  it('shows a workout going at once, from what the live workout noted, before its own check comes back', async () => {
    mockFetchWorkoutSplitDetail.mockResolvedValue(oneDaySplit);
    mockFetchLastWorkoutSplitDayId.mockResolvedValue(null);
    mockFetchActiveWorkout.mockReturnValue(new Promise(() => undefined));
    rememberLiveWorkout('user-1', {
      id: 'live-1',
      name: 'Leg Day',
      performedAt: '2026-10-05T10:00:00Z',
      completedAt: null,
      workoutSplitDayId: null,
    });
    renderScreen();

    expect(screen.getByTestId('feed-live-workout')).toHaveTextContent(/Leg Day/);
    await waitFor(() => expect(mockFetchWorkoutSplitDetail).toHaveBeenCalled());
    expect(screen.queryByTestId('feed-next-workout')).toBeNull();
  });

  it("doesn't offer the next workout until it knows no workout is open", async () => {
    mockFetchWorkoutSplitDetail.mockResolvedValue(oneDaySplit);
    mockFetchLastWorkoutSplitDayId.mockResolvedValue(null);
    let settle: (value: null) => void = () => undefined;
    mockFetchActiveWorkout.mockReturnValue(
      new Promise((resolve) => {
        settle = resolve;
      }),
    );
    renderScreen();

    await waitFor(() => expect(mockFetchWorkoutSplitDetail).toHaveBeenCalled());
    expect(screen.queryByTestId('feed-next-workout')).toBeNull();
    await act(async () => {
      settle(null);
    });
    expect(await screen.findByTestId('feed-next-workout')).toBeTruthy();
  });

  it('replaces the next-workout widget with the live workout while one is open', async () => {
    mockFetchActiveWorkout.mockResolvedValue({
      id: 'live-1',
      name: 'Leg Day',
      performedAt: '2026-10-05T10:00:00Z',
      completedAt: null,
      workoutSplitDayId: null,
    });
    renderScreen();

    expect(await screen.findByTestId('feed-live-workout')).toBeTruthy();
    expect(screen.queryByTestId('feed-next-workout')).toBeNull();
    expect(screen.queryByTestId('feed-start-workout')).toBeNull();
  });
});

describe('FeedScreen -- the home-screen widgets', () => {
  beforeEach(async () => {
    await endWorkoutActivities();
    mockFetchActiveWorkout.mockResolvedValue(null);
    jest.mocked(nextWorkoutWidget.updateTimeline).mockClear();
  });

  it('tells the Next Workout widget the next day once it is known', async () => {
    mockFetchWorkoutSplitDetail.mockResolvedValue(oneDaySplit);
    renderScreen();

    await screen.findByTestId('feed-next-workout');
    await waitFor(() =>
      expect(widgetShown(nextWorkoutWidget)).toMatchObject({
        eyebrow: 'Next Workout',
        title: 'Push',
        action: 'Start',
        url: 'progresso://workouts/new',
      }),
    );
  });

  it('tells it the workout that is going, to resume', async () => {
    mockFetchActiveWorkout.mockResolvedValue({
      id: 'live-1',
      name: 'Leg Day',
      performedAt: '2026-10-05T10:00:00Z',
      completedAt: null,
      workoutSplitDayId: null,
    });
    renderScreen();

    await screen.findByTestId('feed-live-workout');
    await waitFor(() =>
      expect(widgetShown(nextWorkoutWidget)).toMatchObject({
        eyebrow: 'Workout in Progress',
        title: 'Leg Day',
        action: 'Resume',
        url: 'progresso://workouts/live-1/live',
      }),
    );
  });

  it('hands it what Feed knows again each time Feed is shown, at once', async () => {
    mockFetchWorkoutSplitDetail.mockResolvedValue(oneDaySplit);
    renderScreen();
    await waitFor(() => expect(widgetShown(nextWorkoutWidget)).toMatchObject({ title: 'Push' }));

    jest.mocked(nextWorkoutWidget.updateTimeline).mockClear();
    // The checks a focus starts never come back, so only the hand-over at once can reach it.
    mockFetchActiveWorkout.mockReturnValue(new Promise(() => undefined));
    const calls = navigation.addListener.mock.calls;
    const [, focusCallback] = calls[calls.length - 1];
    await act(async () => {
      focusCallback();
    });

    await waitFor(() => expect(widgetShown(nextWorkoutWidget)).toMatchObject({ title: 'Push' }));
  });

  it('never tells it "no split" while the split is still being read', async () => {
    mockFetchWorkoutSplitDetail.mockReturnValue(new Promise(() => undefined));
    renderScreen();

    await waitFor(() => expect(mockFetchActiveWorkout).toHaveBeenCalled());
    await waitFor(() => expect(mockFetchWorkoutSplitDetail).toHaveBeenCalled());
    expect(nextWorkoutWidget.updateTimeline).not.toHaveBeenCalled();
  });

  it('takes a Lock Screen card off once its workout is no longer open', async () => {
    await showWorkoutActivity(
      'workout:old',
      { title: 'Push Day', kind: 'Your workout', startedAt: 0 },
      'progresso://workouts/old/live',
    );
    const card = jest.mocked(workoutActivity.start).mock.results.at(-1)?.value;
    jest.mocked(workoutActivity.getInstances).mockReturnValueOnce([card]);
    renderScreen();

    await waitFor(() => expect(card.end).toHaveBeenCalledWith('immediate'));
  });
});

describe('FeedScreen -- Daily Steps', () => {
  // The 7 days before today, then today: an average of 9,000. Counted back from the real today,
  // so it reads the same whatever day the tests run.
  const week = (today: number) => {
    const now = new Date();
    return [...Array.from({ length: 7 }, () => 9000), today].map((quantity, i) => ({
      startDate: new Date(now.getFullYear(), now.getMonth(), now.getDate() - 7 + i),
      sumQuantity: { unit: 'count', quantity },
    }));
  };

  beforeEach(() => {
    jest.mocked(stepsWidget.updateTimeline).mockClear();
    navigation.dispatch.mockClear();
    jest.mocked(isHealthDataAvailable).mockReturnValue(true);
  });

  afterEach(() => {
    jest.mocked(isHealthDataAvailable).mockReturnValue(false);
    jest.mocked(getRequestStatusForAuthorization).mockResolvedValue(1);
    jest.mocked(queryStatisticsForQuantity).mockResolvedValue({ sources: [] } as never);
    jest.mocked(queryStatisticsCollectionForQuantity).mockResolvedValue([] as never);
  });

  it('shows no widget where Apple Health is not available, the greeting taking the row', async () => {
    jest.mocked(isHealthDataAvailable).mockReturnValue(false);
    renderScreen();

    await screen.findByTestId('feed-empty');
    expect(screen.queryByTestId('feed-daily-steps')).toBeNull();
    expect(screen.getByTestId('feed-greeting')).toBeTruthy();
  });

  it("shows today's steps beside the greeting -- the count alone -- and hands them to the Home Screen widget", async () => {
    jest.mocked(getRequestStatusForAuthorization).mockResolvedValue(2);
    jest
      .mocked(queryStatisticsForQuantity)
      .mockResolvedValue({ sumQuantity: { unit: 'count', quantity: 8412 }, sources: [] } as never);
    jest.mocked(queryStatisticsCollectionForQuantity).mockResolvedValue(week(8412) as never);
    renderScreen();

    const widget = await screen.findByTestId('feed-daily-steps');
    // Inside the greeting's row, on its right.
    expect(within(screen.getByTestId('feed-greeting')).getByTestId('feed-daily-steps')).toBe(
      widget,
    );
    await waitFor(() =>
      expect(screen.getByTestId('feed-daily-steps-count')).toHaveTextContent('8,412'),
    );
    // No average and no bar (Harbir's call, 2026-12-06): STEPS and the count.
    expect(widget).toHaveTextContent(/STEPS\s*8,412$/);
    expect(
      screen.queryByTestId('feed-daily-steps-bar', { includeHiddenElements: true }),
    ).toBeNull();
    expect(widget.props.accessibilityLabel).toBe('Daily steps: 8,412 today. Opens your steps.');
    expect(jest.mocked(stepsWidget.updateTimeline).mock.calls.at(-1)?.[0][0].props.steps).toBe(
      '8,412',
    );
    expectNoBareText();
  });

  it("opens Progress's Health tab, where steps are, when tapped -- as a section", async () => {
    jest.mocked(getRequestStatusForAuthorization).mockResolvedValue(2);
    renderScreen();

    fireEvent.press(await screen.findByTestId('feed-daily-steps'));
    expect(navigation.dispatch).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'RESET',
        payload: {
          index: 0,
          routes: [{ name: 'ProgressOverview', params: { section: 'Health' } }],
        },
      }),
    );
  });

  it('says Connect until Apple Health is asked, and reads it again on coming back', async () => {
    renderScreen();

    expect(await screen.findByTestId('feed-daily-steps-connect')).toHaveTextContent('Connect');
    // Never asked from here: the Health tab explains first, then connects.
    fireEvent.press(screen.getByTestId('feed-daily-steps'));
    expect(requestAuthorization).not.toHaveBeenCalled();
    expect(navigation.dispatch).toHaveBeenCalled();
  });

  describe('while Health is hidden', () => {
    beforeEach(() => {
      mockHealth.open = false;
    });
    afterEach(() => {
      mockHealth.open = true;
    });

    it('shows the steps, but opens nothing', async () => {
      jest.mocked(getRequestStatusForAuthorization).mockResolvedValue(2);
      jest.mocked(queryStatisticsForQuantity).mockResolvedValue({
        sumQuantity: { unit: 'count', quantity: 8412 },
        sources: [],
      } as never);
      renderScreen();

      const widget = await screen.findByTestId('feed-daily-steps');
      await waitFor(() =>
        expect(screen.getByTestId('feed-daily-steps-count')).toHaveTextContent('8,412'),
      );
      // Not a button: VoiceOver reads the widget's own words.
      expect(widget.props.accessibilityRole).not.toBe('button');
      fireEvent.press(widget);
      expect(navigation.dispatch).not.toHaveBeenCalled();
    });

    it('connects Apple Health from Connect, saying first what is read', async () => {
      const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
      alert.mockClear();
      jest.mocked(requestAuthorization).mockClear();
      renderScreen();

      expect(await screen.findByTestId('feed-daily-steps-connect')).toHaveTextContent('Connect');
      expect(screen.getByTestId('feed-daily-steps').props.accessibilityLabel).toMatch(
        /Connects Apple Health\.$/,
      );
      fireEvent.press(screen.getByTestId('feed-daily-steps'));
      expect(navigation.dispatch).not.toHaveBeenCalled();
      expect(requestAuthorization).not.toHaveBeenCalled();
      const [title, message, buttons] = alert.mock.calls[0]!;
      expect(title).toBe('Connect Apple Health');
      expect(message).toMatch(/never stored or sent anywhere/);
      await act(async () => {
        buttons!.find((button) => button.text === 'Connect')!.onPress!();
      });
      expect(requestAuthorization).toHaveBeenCalled();
      alert.mockRestore();
    });
  });

  it("says Apple Health couldn't be reached rather than hiding the widget", async () => {
    jest.mocked(isHealthDataAvailable).mockImplementation(() => {
      throw new Error('NitroModules are not installed');
    });
    renderScreen();

    expect(await screen.findByTestId('feed-daily-steps-count')).toHaveTextContent('—');
    expect(screen.getByTestId('feed-daily-steps').props.accessibilityLabel).toMatch(
      /^Daily steps\. Apple Health couldn’t be reached\./,
    );
  });
});
