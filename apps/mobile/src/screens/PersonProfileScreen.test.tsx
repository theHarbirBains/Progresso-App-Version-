import { Alert, Share, StyleSheet } from 'react-native';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { useAuth } from '../auth/AuthProvider';
import {
  getPersonExercise,
  getPersonProfile,
  getSocialSummary,
  getPersonWorkouts,
  listFollowRequests,
  respondToFollowRequest,
  sendFollowRequest,
  unfollowUser,
} from '../lib/api';
import { expectNoBareText } from '../testUtils/expectNoBareText';
import { PersonProfileScreen } from './PersonProfileScreen';

jest.mock('../auth/AuthProvider', () => ({ useAuth: jest.fn() }));
jest.mock('../lib/api', () => ({
  getPersonExercise: jest.fn(),
  getPersonProfile: jest.fn(),
  getPersonWorkouts: jest.fn(),
  listFollowRequests: jest.fn(),
  sendFollowRequest: jest.fn(),
  unfollowUser: jest.fn(),
  respondToFollowRequest: jest.fn(),
  getSocialSummary: jest.fn().mockResolvedValue({}),
  likeWorkout: jest.fn(),
  unlikeWorkout: jest.fn(),
  reportUser: jest.fn(),
  blockUser: jest.fn(),
}));
jest.mock('../progress/useProgressTheme', () => ({
  useProgressTheme: () => ({
    theme: { accent: '#D99A50', onAccent: '#000000', accentBg: '#332211' },
    weightUnit: 'kg',
  }),
}));

const mockNavigate = jest.fn();
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const navigation: any = {
  navigate: mockNavigate,
  push: jest.fn(),
  goBack: jest.fn(),
  addListener: jest.fn((event: string, cb: () => void) => {
    if (event === 'focus') cb();
    return jest.fn();
  }),
};
const route = { params: { userId: 'sam' } } as never;

const sam = { id: 'sam', username: 'sam', displayName: 'Sam Lee', avatarUrl: null };

/** An exercise they've done, with its best set: 100 kg x 5, in 12 workouts. */
function lift(exerciseId: string, exerciseName: string, extra: object = {}) {
  return {
    exerciseId,
    exerciseName,
    photoUrl: null,
    gym: null,
    attachment: null,
    measurementType: 'weight_reps',
    weightKg: 100,
    reps: 5,
    durationSeconds: null,
    performedAt: '2026-11-01',
    workouts: 12,
    lastPerformedAt: '2026-11-10',
    ...extra,
  };
}

/** An achievement they've earned, as the API lists it. */
function earned(
  id: string,
  title: string,
  ap: number,
  level: number,
  levels: number,
  lastAwardedAt: string,
) {
  return {
    id,
    title,
    description: `${title}, done`,
    icon: 'activity',
    category: 'workouts',
    kind: levels > 1 ? 'levels' : 'single',
    level,
    levels,
    ap,
    firstAwardedAt: '2026-10-05T10:00:00Z',
    lastAwardedAt,
  };
}

function profile(extra: object = {}) {
  return {
    user: sam,
    isSelf: false,
    followStatus: 'accepted',
    followsYou: true,
    requestId: null,
    followerCount: 12,
    followingCount: 3,
    bio: 'Building strength. Chasing progress.',
    mutuals: {
      count: 4,
      people: [
        { id: 'jo', username: 'jo', displayName: 'Jo Park', avatarUrl: null },
        { id: 'al', username: 'al', displayName: 'Al Kim', avatarUrl: null },
      ],
    },
    canSeeActivity: true,
    stats: {
      workouts: 120,
      lastThirtyDays: 9,
      totalVolumeKg: 19400,
      prCount: 24,
      bestMonthWorkouts: 14,
      totalSets: 1500,
      totalReps: 12000,
      trainingMinutes: 6000,
      oneRepMaxCount: 2,
      exerciseCount: 20,
      bestSessionVolumeKg: 5000,
      bodyweightReps: 0,
      timedSeconds: 0,
      groupWorkouts: 1,
      committedMonths: 1,
      strongWeeks: 12,
      likesReceived: 30,
      likesGiven: 8,
    },
    exercises: [lift('ex-row', 'Seated Row', { gym: 'Downtown', attachment: 'V-handle' })],
    rank: { points: 2250, awards: 14 },
    achievements: [
      earned('guns-blazin', "Guns Blazin'", 60, 2, 8, '2026-11-09T10:00:00Z'),
      earned('first-steps', 'First Steps', 25, 1, 1, '2026-11-02T10:00:00Z'),
    ],
    ...extra,
  };
}

const workoutItem = {
  kind: 'workout' as const,
  id: 'workout-w1',
  timestamp: '2026-11-10T10:00:00Z',
  author: sam,
  workout: {
    id: 'w1',
    name: 'Pull Day',
    splitDayName: null,
    muscleGroups: ['back'],
    durationMinutes: 50,
    exerciseCount: 3,
    completedSetCount: 9,
    totalVolumeKg: 3000,
    completedExerciseCount: 3,
    topSets: [],
  },
};

function renderScreen() {
  return render(<PersonProfileScreen navigation={navigation} route={route} />);
}

beforeEach(() => {
  (useAuth as jest.Mock).mockReturnValue({
    user: { id: 'me' },
    session: { access_token: 'token-1' },
  });
  (getPersonProfile as jest.Mock).mockReset().mockResolvedValue(profile());
  (getPersonWorkouts as jest.Mock).mockReset().mockResolvedValue({
    items: [workoutItem],
    hasMore: false,
  });
  (listFollowRequests as jest.Mock).mockReset().mockResolvedValue([]);
  mockNavigate.mockClear();
});

/** Every testID on the page, top to bottom, joined -- to check what comes before what. */
function testIDsInOrder(): string {
  const ids: string[] = [];
  const walk = (node: unknown) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      node.forEach(walk);
      return;
    }
    const element = node as { props?: { testID?: unknown }; children?: unknown };
    if (typeof element.props?.testID === 'string') ids.push(element.props.testID);
    walk(element.children);
  };
  walk(screen.toJSON());
  return ids.join(' ');
}

describe('PersonProfileScreen', () => {
  it('shows who they are: full name, @username heading the page, workouts, bio, counts and mutual friends', async () => {
    (getPersonProfile as jest.Mock).mockResolvedValue(
      profile({ user: { ...sam, displayName: 'Sam' }, lastName: 'Lee' }),
    );
    renderScreen();

    // First and last name together.
    expect(await screen.findByTestId('person-profile-name')).toHaveTextContent('Sam Lee');
    expect(screen.getByTestId('person-profile-header')).toHaveTextContent(/@sam/);
    expect(screen.getByTestId('person-profile-subline')).toHaveTextContent('120 workouts');
    expect(screen.getByTestId('person-profile-identity')).not.toHaveTextContent(/@sam/);
    expect(screen.getByTestId('person-profile-bio')).toHaveTextContent(
      'Building strength. Chasing progress.',
    );
    // Their fitness goals aren't for their profile.
    expect(screen.queryByTestId('person-profile-goals')).toBeNull();
    // No "Follows you" line: the counts and the Following button say it.
    expect(screen.queryByTestId('person-profile-follows-you')).toBeNull();
    expect(screen.queryByText('Follows you')).toBeNull();
    // One line: "12 followers • 3 following" -- someone else's follow requests are never asked for.
    expect(screen.getByTestId('person-profile-counts')).toHaveTextContent(
      '12 followers•3 following',
    );
    expect(listFollowRequests).not.toHaveBeenCalled();
    expect(screen.getByTestId('person-profile-mutuals')).toHaveTextContent(/4 mutual friends/);
    expect(screen.getByTestId('person-profile-following')).toBeTruthy();
    expectNoBareText();
  });

  it('lists the mutual friends, each opening their profile', async () => {
    renderScreen();

    fireEvent.press(await screen.findByTestId('person-profile-mutuals'));

    expect(screen.getByTestId('person-profile-mutuals-sheet')).toHaveTextContent(
      /Mutual Friends.*People you follow who follow Sam Lee/,
    );
    fireEvent.press(screen.getByTestId('person-profile-mutual-jo'));
    expect(navigation.push).toHaveBeenCalledWith('PersonProfile', { userId: 'jo' });
  });

  it('has no mutual friends or bio line when there are none', async () => {
    (getPersonProfile as jest.Mock).mockResolvedValue(
      profile({ mutuals: { count: 0, people: [] }, bio: null }),
    );
    renderScreen();

    await screen.findByTestId('person-profile-name');
    expect(screen.queryByTestId('person-profile-mutuals')).toBeNull();
    expect(screen.queryByTestId('person-profile-bio')).toBeNull();
  });

  it('leaves their workouts out from under their name until you can see them', async () => {
    (getPersonProfile as jest.Mock).mockResolvedValue(
      profile({ followStatus: 'none', canSeeActivity: false, stats: null }),
    );
    renderScreen();

    expect(await screen.findByTestId('person-profile-name')).toHaveTextContent('Sam Lee');
    expect(screen.queryByTestId('person-profile-subline')).toBeNull();
  });

  it('shows the three figures as one strip, the photo in a ring that draws in', async () => {
    (getPersonProfile as jest.Mock).mockResolvedValue(profile({ followStatus: 'accepted' }));
    renderScreen();

    const strip = await screen.findByTestId('person-profile-tiles');
    expect(strip).toHaveTextContent(/Workouts.*Last 30 Days.*Total Volume/);
    // No count of 1 rep maxes (Harbir's call, 2026-12-03).
    expect(strip).not.toHaveTextContent(/1 Rep Max/);
    expect(screen.getByTestId('person-profile-avatar-ring')).toBeTruthy();
  });

  it('reads the profile again when pulled down', async () => {
    (getPersonProfile as jest.Mock).mockResolvedValue(profile({ followStatus: 'accepted' }));
    renderScreen();
    await screen.findByTestId('person-profile-name');
    (getPersonProfile as jest.Mock).mockClear();

    await act(async () => {
      screen.getByTestId('person-profile-scroll').props.refreshControl.props.onRefresh();
    });
    expect(getPersonProfile).toHaveBeenCalledTimes(1);
  });

  /** A page that comes into view once, as a real one does -- not again as its listener changes. */
  function inViewOnce() {
    let shown = false;
    return {
      ...navigation,
      addListener: jest.fn((event: string, cb: () => void) => {
        if (event === 'focus' && !shown) {
          shown = true;
          cb();
        }
        return jest.fn();
      }),
    };
  }

  it('tries again by itself once the sign-in token is refreshed, after a refused read', async () => {
    (getPersonProfile as jest.Mock)
      .mockRejectedValueOnce(new Error('Invalid or expired token'))
      .mockResolvedValue(profile({ followStatus: 'accepted' }));
    const page = inViewOnce();
    const { rerender } = render(<PersonProfileScreen navigation={page} route={route} />);
    expect(await screen.findByTestId('person-profile-error')).toHaveTextContent(
      /Invalid or expired token/,
    );

    (useAuth as jest.Mock).mockReturnValue({
      user: { id: 'me' },
      session: { access_token: 'token-2' },
    });
    rerender(<PersonProfileScreen navigation={page} route={route} />);
    expect(await screen.findByTestId('person-profile-name')).toBeTruthy();
    expect(getPersonProfile).toHaveBeenLastCalledWith('token-2', 'sam');
    expect(screen.queryByTestId('person-profile-error')).toBeNull();
  });

  it("doesn't read again on a new token when the last read was fine", async () => {
    (getPersonProfile as jest.Mock).mockResolvedValue(profile({ followStatus: 'accepted' }));
    const page = inViewOnce();
    const { rerender } = render(<PersonProfileScreen navigation={page} route={route} />);
    await screen.findByTestId('person-profile-name');
    (getPersonProfile as jest.Mock).mockClear();

    (useAuth as jest.Mock).mockReturnValue({
      user: { id: 'me' },
      session: { access_token: 'token-2' },
    });
    rerender(<PersonProfileScreen navigation={page} route={route} />);
    await act(async () => {});
    expect(getPersonProfile).not.toHaveBeenCalled();
  });

  it('offers someone you follow a live workout together, and nobody else', async () => {
    (getPersonProfile as jest.Mock).mockResolvedValue(profile({ followStatus: 'accepted' }));
    renderScreen();

    fireEvent.press(await screen.findByTestId('person-profile-work-out'));
    expect(mockNavigate).toHaveBeenCalledWith('GroupStart', { invite: 'sam' });
  });

  it("doesn't offer it to someone you don't follow", async () => {
    (getPersonProfile as jest.Mock).mockResolvedValue(
      profile({ followStatus: 'none', canSeeActivity: false, stats: null, exercises: null }),
    );
    (getPersonWorkouts as jest.Mock).mockRejectedValue(new Error('Follow them to see'));
    renderScreen();

    await screen.findByTestId('person-profile-follow');
    expect(screen.queryByTestId('person-profile-work-out')).toBeNull();
  });

  it('puts your follow requests between the counts on your own, opening them', async () => {
    (useAuth as jest.Mock).mockReturnValue({
      user: { id: 'sam' },
      session: { access_token: 'token-1' },
    });
    (getPersonProfile as jest.Mock).mockResolvedValue(
      profile({ isSelf: true, followStatus: 'none', followsYou: false }),
    );
    (listFollowRequests as jest.Mock).mockResolvedValue([{ followId: 'f1' }, { followId: 'f2' }]);
    renderScreen();

    expect(await screen.findByTestId('person-profile-counts')).toHaveTextContent(
      '12 followers•2 requests•3 following',
    );
    fireEvent.press(screen.getByTestId('person-profile-count-requests'));
    expect(mockNavigate).toHaveBeenCalledWith('FindPeople', { tab: 'requests' });
  });

  it('leaves the requests out of your own counts when there are none', async () => {
    (useAuth as jest.Mock).mockReturnValue({
      user: { id: 'sam' },
      session: { access_token: 'token-1' },
    });
    (getPersonProfile as jest.Mock).mockResolvedValue(
      profile({ isSelf: true, followStatus: 'none', followsYou: false }),
    );
    renderScreen();

    expect(await screen.findByTestId('person-profile-counts')).toHaveTextContent(
      '12 followers•3 following',
    );
    expect(listFollowRequests).toHaveBeenCalledWith('token-1');
    expect(screen.queryByTestId('person-profile-count-requests')).toBeNull();
  });

  it('shows the three figures, in your unit: workouts, the last 30 days and total volume', async () => {
    renderScreen();

    expect(await screen.findByTestId('person-profile-stat-workouts')).toHaveTextContent(/120/);
    expect(screen.getByTestId('person-profile-stat-recent')).toHaveTextContent(/9.*Last 30 Days/);
    expect(screen.queryByTestId('person-profile-stat-prs')).toBeNull();
    expect(screen.getByTestId('person-profile-stat-volume')).toHaveTextContent(
      /19\.4K kg.*Total Volume/,
    );
  });

  it('opens on Stats, with Achievements last', async () => {
    renderScreen();

    expect(await screen.findByTestId('person-profile-stats')).toBeTruthy();
    expect(screen.queryByTestId('person-profile-achievements')).toBeNull();
    const tabs = screen
      .getAllByTestId(/^person-profile-tab-/)
      .map((tab) => String(tab.props.testID).replace('person-profile-tab-', ''));
    expect(tabs).toEqual(['stats', 'workouts', 'prs', 'achievements']);
  });

  it("lists only what they've earned under Achievements, the latest first", async () => {
    renderScreen();

    fireEvent.press(await screen.findByTestId('person-profile-tab-achievements'));
    expect(screen.getByTestId('person-profile-achievements')).toHaveTextContent(
      /Achievements.*2 earned/,
    );
    expect(screen.getByTestId('person-profile-tab-achievements')).toHaveTextContent(
      /Achievements$/,
    );
    expect(screen.getByTestId('person-profile-achievement-guns-blazin')).toHaveTextContent(
      /Guns Blazin'.*Guns Blazin', done.*Level 2 of 8 ·.*\+60/,
    );
    expect(screen.getByTestId('person-profile-achievement-first-steps')).toHaveTextContent(
      /First Steps.*Unlocked ·.*\+25/,
    );
    // Never one still ahead, and never theirs to see all of.
    expect(screen.queryByTestId('person-profile-achievement-iron-regular')).toBeNull();
    expect(screen.queryByTestId('profile-all-achievements')).toBeNull();
    // Their workouts are under Workouts.
    expect(screen.queryByTestId('person-profile-workout-w1')).toBeNull();
  });

  it('says so when they have earned none yet', async () => {
    (getPersonProfile as jest.Mock).mockResolvedValue(profile({ achievements: [] }));
    renderScreen();

    fireEvent.press(await screen.findByTestId('person-profile-tab-achievements'));
    expect(screen.getByTestId('person-profile-no-achievements')).toBeTruthy();
  });

  it('shows their lifetime rank at the top right -- its emblem alone -- opening every rank', async () => {
    renderScreen();

    const rank = await screen.findByTestId('person-profile-rank');
    expect(rank.props.accessibilityLabel).toMatch(/rank: Gold V, 2,250 AP\. See every rank$/);
    // In the row with their photo and name, catching its glint; no row of its own.
    expect(
      within(screen.getByTestId('person-profile-identity')).getByTestId('person-profile-rank'),
    ).toBeTruthy();
    expect(screen.getByTestId('person-profile-rank-glint')).toBeTruthy();
    expect(screen.queryByText(/AP to Gold IV/)).toBeNull();
    fireEvent.press(rank);
    expect(mockNavigate).toHaveBeenCalledWith('RankProgression', { points: 2250, name: 'Sam' });
  });

  it('shows no rank for someone who hides it', async () => {
    (getPersonProfile as jest.Mock).mockResolvedValue(profile({ rank: null }));
    renderScreen();

    await screen.findByTestId('person-profile-name');
    expect(screen.queryByTestId('person-profile-rank')).toBeNull();
  });

  it('shows every exercise under PRs, each opening its top sets; every workout; and Stats', async () => {
    (getPersonWorkouts as jest.Mock).mockResolvedValue({ items: [workoutItem], hasMore: true });
    (getPersonProfile as jest.Mock).mockResolvedValue(
      profile({
        exercises: [
          lift('ex-row', 'Seated Row', { gym: 'Downtown', attachment: 'V-handle' }),
          lift('ex-push', 'Push-Up', {
            measurementType: 'bodyweight',
            weightKg: null,
            reps: 25,
            workouts: 1,
          }),
          lift('ex-plank', 'Plank', {
            measurementType: 'timed',
            weightKg: null,
            reps: null,
            durationSeconds: 90,
          }),
        ],
      }),
    );
    renderScreen();

    fireEvent.press(await screen.findByTestId('person-profile-tab-prs'));
    expect(screen.getByTestId('person-profile-lift-ex-row')).toHaveTextContent(
      /Seated Row.*12 workouts · Downtown · V-handle.*100 kg × 5/,
    );
    expect(screen.getByTestId('person-profile-lift-ex-push')).toHaveTextContent(
      /Push-Up.*1 workout.*25 reps/,
    );
    expect(screen.getByTestId('person-profile-lift-ex-plank')).toHaveTextContent(/Plank.*1:30/);
    // A few exercises need no search.
    expect(screen.queryByTestId('person-profile-lift-search')).toBeNull();
    fireEvent.press(screen.getByTestId('person-profile-lift-ex-row'));
    expect(mockNavigate).toHaveBeenCalledWith('PersonExercise', {
      userId: 'sam',
      exerciseId: 'ex-row',
      name: 'Seated Row',
    });

    fireEvent.press(screen.getByTestId('person-profile-tab-workouts'));
    expect(screen.getByTestId('person-profile-workout-w1')).toHaveTextContent(/Pull Day/);
    expect(screen.getByTestId('person-profile-load-more')).toBeTruthy();

    fireEvent.press(screen.getByTestId('person-profile-tab-stats'));
    expect(screen.getByTestId('person-profile-stats-month')).toHaveTextContent(/14.*Busiest Month/);
    expect(screen.getByTestId('person-profile-stats-ap')).toHaveTextContent(
      /2,250.*Achievement Points/,
    );
    // Only what the strip on top doesn't already say.
    expect(screen.getByTestId('person-profile-stats')).not.toHaveTextContent(/Last 30 Days/);
    expect(screen.getByTestId('person-profile-stats')).not.toHaveTextContent(/Total Volume/);
  });

  it("shows a friend's workout figures in full on Stats, as their own Stats tab does", async () => {
    (getPersonProfile as jest.Mock).mockResolvedValue(
      profile({
        training: {
          thisWeek: { workouts: 3, sets: 42, volumeKg: 10250.4 },
          totalSets: 1500,
          totalMinutes: 125,
          muscleGroups: [
            { group: 'back', sets: 410 },
            { group: 'chest', sets: 1 },
          ],
        },
      }),
    );
    renderScreen();
    await screen.findByTestId('person-profile-name');

    // Stats is where a profile opens.
    expect(screen.getByTestId('person-profile-training')).toBeTruthy();
    expect(screen.getByTestId('person-profile-this-week-workouts')).toHaveTextContent(/^3/);
    expect(screen.getByTestId('person-profile-this-week-sets')).toHaveTextContent(/^42/);
    expect(screen.getByTestId('person-profile-this-week-volume')).toHaveTextContent(
      /10,250.*Volume \(kg\)/,
    );
    expect(screen.getByTestId('person-profile-stat-tile-sets')).toHaveTextContent(/1,500/);
    expect(screen.getByTestId('person-profile-stat-tile-time')).toHaveTextContent(/Training Time/);
    expect(screen.getByTestId('person-profile-muscle-group-back')).toHaveTextContent(
      /Back.*410 sets/,
    );
    expect(screen.getByTestId('person-profile-muscle-group-chest')).toHaveTextContent(
      /Chest.*1 set$/,
    );
    // Workout figures only: nothing about food.
    expect(screen.queryByText(/Calories|Protein/)).toBeNull();
  });

  it('shows the Beta Tester badge beside their name -- on a private profile too', async () => {
    (getPersonProfile as jest.Mock).mockResolvedValue(
      profile({ betaTester: true, isPublic: false, canSeeActivity: false, followStatus: 'none' }),
    );
    renderScreen();
    await screen.findByTestId('person-profile-name');

    expect(screen.getByTestId('person-profile-beta-badge')).toHaveTextContent(/Beta Tester$/);
    expect(screen.getByTestId('person-profile-beta-badge').props.accessibilityLabel).toBe(
      'Beta tester: had Progresso before it was released',
    );
    // Beside the private badge, both under who they are.
    expect(screen.getByTestId('person-profile-private-badge')).toBeTruthy();
  });

  it("shows the creator's Creator of Progresso badge in place of Beta Tester, filled in the accent", async () => {
    (getPersonProfile as jest.Mock).mockResolvedValue(profile({ betaTester: true, creator: true }));
    renderScreen();
    await screen.findByTestId('person-profile-name');

    const badge = screen.getByTestId('person-profile-creator-badge');
    expect(badge).toHaveTextContent(/Creator of Progresso$/);
    expect(badge.props.accessibilityLabel).toBe('Creator of Progresso');
    expect(StyleSheet.flatten(badge.props.style).backgroundColor).toBeTruthy();
    // In its place: no Beta Tester badge beside it.
    expect(screen.queryByTestId('person-profile-beta-badge')).toBeNull();
  });

  it('wears the frame of the highest rank they reached, their title under their name in its colour', async () => {
    (getPersonProfile as jest.Mock).mockResolvedValue(
      profile({ user: { ...sam, rankPeak: 4_200 }, title: 'Record Breaker' }),
    );
    renderScreen();
    await screen.findByTestId('person-profile-name');

    // Platinum (from 4,000 AP), round the picture in place of the accent ring.
    expect(screen.getByTestId('person-profile-frame-platinum')).toBeTruthy();
    expect(screen.queryByTestId('person-profile-avatar-ring')).toBeNull();
    const title = screen.getByTestId('person-profile-title');
    expect(title).toHaveTextContent('Record Breaker');
    expect(title.props.accessibilityLabel).toBe('Title: Record Breaker');
    expect(StyleSheet.flatten(title.props.style).color).toBe('#7FDCCF');
  });

  it("keeps the accent ring, and no title, where you can't see their rank or they picked none", async () => {
    (getPersonProfile as jest.Mock).mockResolvedValue(profile({ title: null }));
    renderScreen();
    await screen.findByTestId('person-profile-name');

    expect(screen.getByTestId('person-profile-avatar-ring')).toBeTruthy();
    expect(screen.queryByTestId('person-profile-frame')).toBeNull();
    expect(screen.queryByTestId('person-profile-title')).toBeNull();
  });

  it('has no badge for someone who joined after the beta, or from an API before it', async () => {
    (getPersonProfile as jest.Mock).mockResolvedValue(profile({ betaTester: false }));
    const view = renderScreen();
    await screen.findByTestId('person-profile-name');
    expect(screen.queryByTestId('person-profile-beta-badge')).toBeNull();
    view.unmount();

    (getPersonProfile as jest.Mock).mockResolvedValue(profile());
    renderScreen();
    await screen.findByTestId('person-profile-name');
    expect(screen.queryByTestId('person-profile-beta-badge')).toBeNull();
  });

  it('names their busiest month, and how many workouts were in it', async () => {
    (getPersonProfile as jest.Mock).mockResolvedValue(
      profile({
        training: {
          thisWeek: { workouts: 0, sets: 0, volumeKg: 0 },
          totalSets: 10,
          totalMinutes: 60,
          muscleGroups: [],
          bestMonth: { month: '2026-10', workouts: 14 },
        },
      }),
    );
    renderScreen();
    await screen.findByTestId('person-profile-name');

    expect(screen.getByTestId('person-profile-stats-month')).toHaveTextContent(
      /Oct 2026.*Busiest Month · 14 workouts/,
    );
  });

  it("says when a friend hasn't trained a muscle group yet, and shows nothing more for an older API", async () => {
    (getPersonProfile as jest.Mock).mockResolvedValue(
      profile({
        training: {
          thisWeek: { workouts: 0, sets: 0, volumeKg: 0 },
          totalSets: 0,
          totalMinutes: 0,
          muscleGroups: [],
        },
      }),
    );
    const view = renderScreen();
    await screen.findByTestId('person-profile-name');
    expect(screen.getByTestId('person-profile-training')).toHaveTextContent(
      /Their most-trained muscle groups will appear here\./,
    );
    view.unmount();

    // An API from before these figures: the strip alone, as before.
    (getPersonProfile as jest.Mock).mockResolvedValue(profile());
    renderScreen();
    await screen.findByTestId('person-profile-name');
    expect(screen.getByTestId('person-profile-stats-month')).toBeTruthy();
    expect(screen.queryByTestId('person-profile-training')).toBeNull();
  });

  it('searches their exercises once there are more than a few', async () => {
    (getPersonProfile as jest.Mock).mockResolvedValue(
      profile({
        exercises: [
          'Bench Press',
          'Incline Press',
          'Squat',
          'Deadlift',
          'Seated Row',
          'Lat Pulldown',
          'Leg Press',
        ].map((name, index) => lift(`ex-${index}`, name, index === 6 ? { gym: 'Downtown' } : {})),
      }),
    );
    renderScreen();
    fireEvent.press(await screen.findByTestId('person-profile-tab-prs'));

    fireEvent.changeText(screen.getByTestId('person-profile-lift-search'), 'press');
    expect(screen.getByTestId('person-profile-lift-ex-0')).toBeTruthy();
    expect(screen.getByTestId('person-profile-lift-ex-1')).toBeTruthy();
    expect(screen.getByTestId('person-profile-lift-ex-6')).toBeTruthy();
    expect(screen.queryByTestId('person-profile-lift-ex-2')).toBeNull();

    // The gym counts as part of the name.
    fireEvent.changeText(screen.getByTestId('person-profile-lift-search'), 'downtown');
    expect(screen.getByTestId('person-profile-lift-ex-6')).toBeTruthy();
    expect(screen.queryByTestId('person-profile-lift-ex-0')).toBeNull();

    fireEvent.changeText(screen.getByTestId('person-profile-lift-search'), 'zercher');
    expect(screen.getByTestId('person-profile-lift-none')).toHaveTextContent(
      'No exercise matches "zercher".',
    );
  });

  it('shares their profile', async () => {
    const share = jest
      .spyOn(Share, 'share')
      .mockResolvedValue({ action: 'sharedAction', activityType: undefined });
    renderScreen();

    fireEvent.press(await screen.findByTestId('person-profile-share'));

    expect(share).toHaveBeenCalledWith({ message: 'Check out Sam Lee on Progresso (@sam).' });
    share.mockRestore();
  });

  it('keeps Edit Profile and Share off your own page, behind the header "..."', async () => {
    const share = jest
      .spyOn(Share, 'share')
      .mockResolvedValue({ action: 'sharedAction', activityType: undefined });
    (getPersonProfile as jest.Mock).mockResolvedValue(
      profile({ isSelf: true, followStatus: 'none', followsYou: false }),
    );
    renderScreen();

    await screen.findByTestId('person-profile-name');
    expect(screen.queryByTestId('person-profile-follow')).toBeNull();
    expect(screen.queryByTestId('person-profile-share')).toBeNull();
    expect(screen.queryByTestId('person-profile-more')).toBeNull();

    fireEvent.press(screen.getByTestId('person-profile-own-menu'));
    fireEvent.press(screen.getByTestId('own-profile-sheet-edit'));
    expect(mockNavigate).toHaveBeenCalledWith('SettingsPersonalInfo');

    fireEvent.press(screen.getByTestId('person-profile-own-menu'));
    fireEvent.press(screen.getByTestId('own-profile-sheet-share'));
    expect(share).toHaveBeenCalledWith({ message: 'Follow me on Progresso: @sam' });
    share.mockRestore();
  });

  it('shows their montage under the buttons, above their rank', async () => {
    (getPersonProfile as jest.Mock).mockResolvedValue(
      profile({
        montage: [
          {
            id: 'm1',
            kind: 'photo',
            url: 'https://cdn.test/m1',
            width: 10,
            height: 10,
            durationSeconds: null,
          },
        ],
      }),
    );
    renderScreen();

    expect(await screen.findByTestId('person-profile-montage')).toHaveProp(
      'accessibilityLabel',
      "Sam's montage: 1 photo",
    );
    const page = testIDsInOrder();
    expect(page.indexOf('person-profile-share')).toBeLessThan(
      page.indexOf('person-profile-montage'),
    );
    // The rank is at the top, beside who they are.
    expect(page.indexOf('person-profile-rank')).toBeLessThan(
      page.indexOf('person-profile-montage'),
    );
  });

  it('plays their montage full screen when it is tapped -- one photo is enough to show it', async () => {
    (getPersonProfile as jest.Mock).mockResolvedValue(
      profile({
        montage: [
          {
            id: 'm1',
            kind: 'photo',
            url: 'https://cdn.test/m1',
            width: 10,
            height: 10,
            durationSeconds: null,
          },
        ],
      }),
    );
    renderScreen();

    fireEvent.press(await screen.findByTestId('person-profile-montage'));
    expect(await screen.findByTestId('person-profile-montage-viewer-title')).toHaveTextContent(
      "Sam's montage",
    );
    expect(screen.getByTestId('person-profile-montage-viewer-position')).toHaveTextContent(
      '1 of 1',
    );
    fireEvent.press(screen.getByTestId('person-profile-montage-viewer-close'));
    expect(screen.queryByTestId('person-profile-montage-viewer')).toBeNull();
  });

  it("shows no montage of someone who hasn't added to it, or whose activity you can't see", async () => {
    (getPersonProfile as jest.Mock).mockResolvedValue(profile({ montage: [] }));
    const { unmount } = renderScreen();
    await screen.findByTestId('person-profile-name');
    expect(screen.queryByTestId('person-profile-montage')).toBeNull();
    unmount();

    (getPersonProfile as jest.Mock).mockResolvedValue(
      profile({ canSeeActivity: false, followStatus: 'none', montage: null }),
    );
    renderScreen();
    await screen.findByTestId('person-profile-name');
    expect(screen.queryByTestId('person-profile-montage')).toBeNull();
  });

  it('offers nothing about your montage on your own profile: it is added to from Edit Profile', async () => {
    (getPersonProfile as jest.Mock).mockResolvedValue(
      profile({ isSelf: true, followStatus: 'none', followsYou: false, montage: [] }),
    );
    const { unmount } = renderScreen();
    await screen.findByTestId('person-profile-name');
    expect(screen.queryByTestId('person-profile-montage')).toBeNull();
    expect(screen.queryByText(/add photos or videos/i)).toBeNull();
    unmount();

    (getPersonProfile as jest.Mock).mockResolvedValue(
      profile({
        isSelf: true,
        followStatus: 'none',
        followsYou: false,
        montage: [
          {
            id: 'm1',
            kind: 'photo',
            url: 'https://cdn.test/m1',
            width: 10,
            height: 10,
            durationSeconds: null,
          },
        ],
      }),
    );
    renderScreen();
    const montage = await screen.findByTestId('person-profile-montage');
    expect(montage).toHaveProp('accessibilityLabel', 'Your montage: 1 photo');
    fireEvent.press(montage);
    expect(mockNavigate).not.toHaveBeenCalledWith('ProfileMontage');
  });

  it('opens their workouts read-only, and who follows them', async () => {
    renderScreen();

    fireEvent.press(await screen.findByTestId('person-profile-tab-workouts'));
    fireEvent.press(screen.getByTestId('person-profile-workout-w1'));
    expect(mockNavigate).toHaveBeenCalledWith('WorkoutDetail', {
      workoutId: 'w1',
      authorId: 'sam',
    });

    fireEvent.press(screen.getByTestId('person-profile-count-followers'));
    expect(mockNavigate).toHaveBeenCalledWith('FollowList', {
      userId: 'sam',
      which: 'followers',
      name: 'Sam Lee',
    });
  });

  it('shows only who they are until they accept, with Follow sending the request', async () => {
    (getPersonProfile as jest.Mock).mockResolvedValue(
      profile({
        followStatus: 'none',
        followsYou: false,
        isPublic: false,
        canSeeActivity: false,
        bio: null,
        rank: null,
        stats: null,
        exercises: null,
        achievements: null,
      }),
    );
    // Asked for alongside the profile, and refused until they accept.
    (getPersonWorkouts as jest.Mock).mockRejectedValue(new Error('Follow them to see'));
    (sendFollowRequest as jest.Mock).mockResolvedValue({ status: 'pending' });
    renderScreen();

    expect(await screen.findByTestId('person-profile-private')).toHaveTextContent(
      "Sam's profile is private",
    );
    // Said under their name too.
    expect(screen.getByTestId('person-profile-private-badge')).toHaveTextContent(/Private Profile/);
    expect(screen.queryByTestId('person-profile-error')).toBeNull();
    expect(screen.queryByTestId('person-profile-tiles')).toBeNull();
    expect(screen.queryByTestId('person-profile-tab')).toBeNull();
    // A private profile keeps its rank for the people it accepts, too.
    expect(screen.queryByTestId('person-profile-rank')).toBeNull();

    await act(async () => {
      fireEvent.press(screen.getByTestId('person-profile-follow'));
    });
    expect(sendFollowRequest).toHaveBeenCalledWith('token-1', 'sam');
    expect(getPersonProfile).toHaveBeenCalledTimes(2);
  });

  it('asks before unfollowing', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation((_t, _m, buttons) => {
      buttons?.find((b) => b.text === 'Unfollow')?.onPress?.();
    });
    (unfollowUser as jest.Mock).mockResolvedValue({ success: true });
    renderScreen();

    await screen.findByTestId('person-profile-count-following');
    fireEvent.press(screen.getByTestId('person-profile-following'));

    expect(alert).toHaveBeenCalledWith('Unfollow Sam?', expect.any(String), expect.any(Array));
    await waitFor(() => expect(unfollowUser).toHaveBeenCalledWith('token-1', 'sam'));
    alert.mockRestore();
  });

  it('answers their request to follow you from their profile', async () => {
    (getPersonProfile as jest.Mock).mockResolvedValue(profile({ requestId: 'f9' }));
    (respondToFollowRequest as jest.Mock).mockResolvedValue({ success: true });
    renderScreen();

    expect(await screen.findByTestId('person-profile-request')).toHaveTextContent(
      /Sam wants to follow you/,
    );
    await act(async () => {
      fireEvent.press(screen.getByTestId('person-profile-request-accept'));
    });
    expect(respondToFollowRequest).toHaveBeenCalledWith('token-1', 'f9', 'accept');
  });

  it('keeps Report and Block behind the "..." -- never on your own profile', async () => {
    renderScreen();

    fireEvent.press(await screen.findByTestId('person-profile-more'));
    expect(screen.getByTestId('person-actions-block')).toHaveTextContent(/Block Sam Lee/);
  });

  it("keeps its placeholders until their workouts' likes are in, then shows it all", async () => {
    let answer: (value: unknown) => void = () => undefined;
    (getSocialSummary as jest.Mock).mockReturnValueOnce(
      new Promise((resolve) => {
        answer = resolve;
      }),
    );
    renderScreen();

    await waitFor(() => expect(getSocialSummary).toHaveBeenCalled());
    expect(screen.getByTestId('person-profile-loading')).toBeTruthy();
    expect(screen.queryByTestId('person-profile-name')).toBeNull();

    await act(async () => {
      answer({ w1: { likeCount: 4, commentCount: 0, likedByMe: false } });
    });
    expect(screen.getByTestId('person-profile-name')).toHaveTextContent('Sam Lee');
  });

  it('says yours, not theirs, with no heaviest lifts on your own', async () => {
    (getPersonProfile as jest.Mock).mockResolvedValue(
      profile({ isSelf: true, followStatus: 'none', followsYou: false, exercises: [] }),
    );
    renderScreen();

    fireEvent.press(await screen.findByTestId('person-profile-tab-prs'));
    expect(screen.getByTestId('person-profile-no-lifts')).toBeTruthy();
    expect(screen.getByText(/^Your best set on each exercise shows here/)).toBeTruthy();
  });

  it('opens their photo full screen, to see it properly', async () => {
    const photo = 'https://project.supabase.co/storage/v1/object/public/avatars/sam/avatar.jpg';
    (getPersonProfile as jest.Mock).mockResolvedValue(
      profile({ user: { ...sam, avatarUrl: photo } }),
    );
    renderScreen();

    const zoom = await screen.findByTestId('person-profile-photo-zoom');
    expect(zoom.props.accessibilityLabel).toBe('View Sam Lee photo');
    fireEvent.press(zoom);
    expect(screen.getByTestId('person-profile-photo-lightbox')).toBeTruthy();

    fireEvent.press(screen.getByTestId('person-profile-photo-lightbox-close'));
    expect(screen.queryByTestId('person-profile-photo-lightbox')).toBeNull();
  });

  it('has nothing to open with no photo', async () => {
    renderScreen();

    await screen.findByTestId('person-profile-name');
    expect(screen.queryByTestId('person-profile-photo-zoom')).toBeNull();
  });

  it('says so when the profile cannot be read', async () => {
    (getPersonProfile as jest.Mock).mockRejectedValue(new Error('User not found'));
    renderScreen();

    expect(await screen.findByTestId('person-profile-error')).toHaveTextContent(/User not found/);
  });
});

describe('the trophy case', () => {
  const montage = [
    {
      id: 'm1',
      kind: 'photo',
      url: 'https://cdn.test/m1',
      width: 10,
      height: 10,
      durationSeconds: null,
    },
  ];

  it('shows the 1RMs they typed under their montage, on a podium, the heaviest first', async () => {
    (getPersonProfile as jest.Mock).mockResolvedValue(
      profile({
        montage,
        trophies: [
          { lift: 'squat', weightKg: 180 },
          { lift: 'bench', weightKg: 140 },
          { lift: 'deadlift', weightKg: 230 },
        ],
      }),
    );
    renderScreen();

    expect(await screen.findByTestId('person-profile-trophy-case')).toHaveTextContent(
      /Trophy Case/,
    );
    const page = testIDsInOrder();
    expect(page.indexOf('person-profile-montage')).toBeLessThan(
      page.indexOf('person-profile-trophy-case'),
    );
    // Second, first, third, as on a podium -- and their total.
    expect(page).toMatch(/trophy-case-squat .*trophy-case-deadlift .*trophy-case-bench /);
    expect(screen.getByTestId('person-profile-trophy-case-squat')).toHaveTextContent(/180.*Squat/);
    expect(screen.getByTestId('person-profile-trophy-case-deadlift-sweep')).toBeTruthy();
    expect(screen.getByTestId('person-profile-trophy-case-deadlift').props.accessibilityLabel).toBe(
      'Deadlift, first place: one rep max 230 kg',
    );
    expect(screen.getByTestId('person-profile-trophy-case-total')).toHaveTextContent(/550.*kg/);
    // Typed, never worked out from what's logged -- and no longer on the PRs tab.
    expect(getPersonExercise).not.toHaveBeenCalled();
    fireEvent.press(screen.getByTestId('person-profile-tab-prs'));
    expect(screen.queryByTestId('person-profile-showcase')).toBeNull();
  });

  it('sits right under followers and following with no montage, and holds only what was typed', async () => {
    (getPersonProfile as jest.Mock).mockResolvedValue(
      profile({ trophies: [{ lift: 'bench', weightKg: 100 }] }),
    );
    renderScreen();

    await screen.findByTestId('person-profile-trophy-case');
    const page = testIDsInOrder();
    const counts = page.indexOf('person-profile-counts');
    const trophies = page.indexOf('person-profile-trophy-case');
    expect(counts).toBeLessThan(trophies);
    // Above the buttons, which come next when there's no montage.
    expect(trophies).toBeLessThan(page.indexOf('person-profile-following'));
    expect(screen.getByTestId('person-profile-trophy-case-bench')).toHaveTextContent(/100/);
    expect(screen.queryByTestId('person-profile-trophy-case-squat')).toBeNull();
  });

  it('has no case with nothing typed, or from an API before it', async () => {
    (getPersonProfile as jest.Mock).mockResolvedValue(profile({ trophies: [] }));
    const view = renderScreen();
    await screen.findByTestId('person-profile-name');
    expect(screen.queryByTestId('person-profile-trophy-case')).toBeNull();
    view.unmount();

    (getPersonProfile as jest.Mock).mockResolvedValue(profile());
    renderScreen();
    await screen.findByTestId('person-profile-name');
    expect(screen.queryByTestId('person-profile-trophy-case')).toBeNull();
  });
});
