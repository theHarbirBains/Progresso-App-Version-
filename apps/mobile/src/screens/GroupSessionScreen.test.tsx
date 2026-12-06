import { Alert } from 'react-native';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { useAuth } from '../auth/AuthProvider';
import { finishGroup, getGroup } from '../lib/api';
import { widgetShown } from '../testUtils/widgetShown';
import { homeWidgets } from '../widgets/homeWidgets';
import { refreshNextWorkout } from '../widgets/nextWorkoutRefresh';
import { endWorkoutActivities } from '../widgets/workoutActivity';
import { forgetCoachedMuscles, rememberCoachedMuscles } from '../workouts/coachedGroupMuscles';
import { GroupSessionScreen } from './GroupSessionScreen';

const { nextWorkoutWidget, workoutActivity } = homeWidgets();

jest.mock('../auth/AuthProvider', () => ({
  useAuth: jest.fn(),
}));

jest.mock('../lib/api', () => ({
  finishGroup: jest.fn(),
  getGroup: jest.fn(),
}));

jest.mock('../progress/useProgressTheme', () => ({
  useProgressTheme: () => ({
    theme: { accent: '#3DDC97', onAccent: '#000000' },
    weightUnit: 'kg',
    activeWorkoutSplitId: 'split-1',
  }),
}));

jest.mock('../widgets/nextWorkoutRefresh', () => ({ refreshNextWorkout: jest.fn() }));

const mockRefetchAllTimeStats = jest.fn();
jest.mock('../progress/AllTimeStatsProvider', () => ({
  useAllTimeStats: () => ({ refetch: mockRefetchAllTimeStats }),
}));

// Whether your own workout in the group had anything logged -- worth a share card.
const mockHasLoggedSets = jest.fn();
// Add Exercise's previous exercises (the editor is a stand-in here): none.
jest.mock('../workouts/previousExerciseQueries', () => ({
  fetchPreviousExercises: jest.fn().mockResolvedValue([]),
  fetchSplitDayMuscleGroups: jest.fn().mockResolvedValue([]),
}));
jest.mock('../workouts/groupWorkoutHistory', () => ({
  hasLoggedSets: (workoutId: string) => mockHasLoggedSets(workoutId),
  firstName: (name: string | null) => name?.split(' ')[0] || 'Member',
}));

// The group editor is covered on its own; here it is a marker listing the workouts it was given.
jest.mock('../workouts/GroupWorkoutEditor', () => {
  const { Text } = jest.requireActual('react-native');
  return {
    GroupWorkoutEditor: ({
      members,
      warmupsAndDrops,
      selectedPerson,
      previousExercises,
      previousPerson,
      testID,
    }: {
      members: { workoutId: string }[];
      warmupsAndDrops?: boolean;
      selectedPerson?: string;
      previousExercises?: { status: string; dayGroups: string[] };
      previousPerson?: { firstName: string } | null;
      testID: string;
    }) => (
      <Text testID={testID}>
        editor {members.map((m) => m.workoutId).join(',')}
        {warmupsAndDrops ? ' with warm-ups and drop sets' : ''}
        {selectedPerson ? ` showing ${selectedPerson}` : ''}
        {previousPerson ? ` last time for ${previousPerson.firstName}` : ''}
        {previousExercises?.dayGroups.length
          ? ` on ${previousExercises.dayGroups.join(' and ')}`
          : ''}
      </Text>
    ),
  };
});

const mockUseAuth = useAuth as jest.Mock;
const mockGetGroup = getGroup as jest.Mock;
const mockFinish = finishGroup as jest.Mock;

const mockGoBack = jest.fn();
const mockReset = jest.fn();
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const navigation: any = { navigate: jest.fn(), goBack: mockGoBack, reset: mockReset };

function group(overrides: Record<string, unknown> = {}) {
  return {
    id: 'g1',
    name: 'Thursday legs',
    status: 'live',
    hostId: 'me',
    startedAt: '2026-10-06T09:00:00.000Z',
    finishedAt: null,
    members: [
      {
        userId: 'me',
        displayName: 'Harbir',
        role: 'host',
        status: 'joined',
        isGuest: false,
        workoutId: 'w-me',
        workoutSplitDayId: null,
        workoutName: 'Thursday legs',
      },
      {
        userId: 'pat',
        displayName: 'Pat',
        role: 'member',
        status: 'joined',
        isGuest: true,
        workoutId: 'w-pat',
        workoutSplitDayId: 'day-1',
        workoutName: 'Push',
      },
      {
        userId: 'jo',
        displayName: 'Jo',
        role: 'member',
        status: 'invited',
        isGuest: false,
        workoutId: null,
        workoutSplitDayId: null,
        workoutName: null,
      },
    ],
    ...overrides,
  };
}

function renderScreen() {
  return render(
    <GroupSessionScreen navigation={navigation} route={{ params: { groupId: 'g1' } } as never} />,
  );
}

describe('GroupSessionScreen -- laid out like the solo live workout', () => {
  it('has the slim bar with Back, and the people pinned under it as tabs', async () => {
    mockGetGroup.mockResolvedValue(group());
    renderScreen();

    expect(await screen.findByTestId('group-session-header')).toHaveTextContent(/Thursday legs/);
    expect(screen.getByTestId('group-workout-tabs-me')).toHaveTextContent(/You$/);
    expect(screen.getByTestId('group-workout-tabs-pat')).toHaveTextContent(/Pat$/);
    expect(screen.getByTestId('group-workout')).toHaveTextContent(/showing me/);

    fireEvent.press(screen.getByTestId('group-workout-tabs-pat'));
    expect(screen.getByTestId('group-workout')).toHaveTextContent(/showing pat/);

    fireEvent.press(screen.getByTestId('group-session-header-back'));
    expect(mockGoBack).toHaveBeenCalled();
  });

  it('keeps the plain header once the group has finished', async () => {
    mockGetGroup.mockResolvedValue(group({ status: 'finished' }));
    renderScreen();

    expect(await screen.findByTestId('group-session-header')).toHaveTextContent(/Finished/);
    expect(screen.queryByTestId('group-workout-tabs-me')).toBeNull();
  });
});

const mockStartActivity = workoutActivity.start as jest.Mock;

beforeEach(async () => {
  await endWorkoutActivities();
  mockStartActivity.mockClear();
  (nextWorkoutWidget.updateTimeline as jest.Mock).mockClear();
  (refreshNextWorkout as jest.Mock).mockClear();
  mockReset.mockClear();
  mockGoBack.mockClear();
  mockUseAuth.mockReturnValue({ session: { access_token: 'token-1' }, user: { id: 'me' } });
  mockGetGroup.mockReset().mockResolvedValue(group());
  mockFinish.mockReset().mockResolvedValue({ ok: true });
  mockGoBack.mockClear();
});

describe('GroupSessionScreen', () => {
  it('gives the live workout every joined member’s workout, and shows the invited people as waiting', async () => {
    renderScreen();

    expect(await screen.findByTestId('group-workout')).toHaveTextContent(/w-me/);
    expect(screen.getByTestId('group-workout')).toHaveTextContent(/w-pat/);
    expect(screen.getByTestId('group-session-invited')).toHaveTextContent(/Jo/);
  });

  it('offers warm-ups and drop sets in the group workout, on every tab', async () => {
    renderScreen();

    expect(await screen.findByTestId('group-workout')).toHaveTextContent(
      /with warm-ups and drop sets/,
    );
  });

  it('offers no way to add anyone once the group has started', async () => {
    renderScreen();

    await screen.findByTestId('group-workout');
    expect(screen.queryByTestId('group-invite-username')).toBeNull();
    expect(screen.queryByTestId('group-guest-name')).toBeNull();
    expect(screen.queryByTestId('group-open-add-clients')).toBeNull();
    expect(screen.queryByTestId('group-day-day-2')).toBeNull();
  });

  it('a finished group shows that it has finished, with no Finish button', async () => {
    mockGetGroup.mockResolvedValue(
      group({ status: 'finished', finishedAt: '2026-10-06T10:00:00.000Z' }),
    );
    renderScreen();

    expect(await screen.findByTestId('group-session-finished')).toBeTruthy();
    expect(screen.queryByTestId('group-finish')).toBeNull();
  });

  it('finishes the group for everyone, once the person confirms', async () => {
    const alert = jest.spyOn(Alert, 'alert');
    renderScreen();

    fireEvent.press(await screen.findByTestId('group-finish'));
    const buttons = alert.mock.calls[0][2] ?? [];
    buttons.find((button) => button.text === 'Finish')?.onPress?.();

    await waitFor(() => expect(mockFinish).toHaveBeenCalledWith('token-1', 'g1'));
    alert.mockRestore();
  });

  it('puts the group on the Lock Screen and the Next Workout widget while you train in it', async () => {
    renderScreen();
    await screen.findByTestId('group-workout');

    expect(mockStartActivity).toHaveBeenCalledTimes(1);
    expect(mockStartActivity).toHaveBeenCalledWith(
      {
        title: 'Thursday legs',
        kind: 'Group workout',
        startedAt: Date.parse('2026-10-06T09:00:00.000Z'),
        accent: '#D99A50',
      },
      'progresso://groups/g1',
    );
    await waitFor(() =>
      expect(widgetShown(nextWorkoutWidget)).toMatchObject({
        eyebrow: 'Workout in Progress',
        title: 'Thursday legs',
        action: 'Resume',
        url: 'progresso://groups/g1',
      }),
    );
  });

  it('lands on your own share card once you finish a group you trained in, with your stats refreshed', async () => {
    const alert = jest.spyOn(Alert, 'alert');
    mockHasLoggedSets.mockResolvedValue(true);
    renderScreen();

    fireEvent.press(await screen.findByTestId('group-finish'));
    (alert.mock.calls[0][2] ?? []).find((button) => button.text === 'Finish')?.onPress?.();

    await waitFor(() =>
      expect(mockReset).toHaveBeenCalledWith({
        index: 1,
        routes: [
          { name: 'WorkoutHistory' },
          { name: 'ShareWorkout', params: { workoutId: 'w-me', justFinished: true } },
        ],
      }),
    );
    expect(mockHasLoggedSets).toHaveBeenCalledWith('w-me');
    expect(mockRefetchAllTimeStats).toHaveBeenCalled();
    expect(mockGoBack).not.toHaveBeenCalled();
    alert.mockRestore();
  });

  it('just goes back, with no share card, when you only coached and logged nothing yourself', async () => {
    const alert = jest.spyOn(Alert, 'alert');
    mockHasLoggedSets.mockResolvedValue(false);
    renderScreen();

    fireEvent.press(await screen.findByTestId('group-finish'));
    (alert.mock.calls[0][2] ?? []).find((button) => button.text === 'Finish')?.onPress?.();

    await waitFor(() => expect(mockGoBack).toHaveBeenCalled());
    expect(mockReset).not.toHaveBeenCalled();
    alert.mockRestore();
  });

  it('takes the card off the Lock Screen once the group is finished, and updates Next Workout', async () => {
    const alert = jest.spyOn(Alert, 'alert');
    mockHasLoggedSets.mockResolvedValue(false);
    renderScreen();
    fireEvent.press(await screen.findByTestId('group-finish'));
    const card = mockStartActivity.mock.results[0].value;
    (workoutActivity.getInstances as jest.Mock).mockReturnValueOnce([card]);
    (alert.mock.calls[0][2] ?? []).find((button) => button.text === 'Finish')?.onPress?.();

    await waitFor(() => expect(mockGoBack).toHaveBeenCalled());
    expect(card.end).toHaveBeenCalledWith('immediate');
    expect(refreshNextWorkout).toHaveBeenCalledWith('me', 'split-1');
    alert.mockRestore();
  });

  it('starts no card for a group that has already finished', async () => {
    mockGetGroup.mockResolvedValue(
      group({ status: 'finished', finishedAt: '2026-10-06T10:00:00.000Z' }),
    );
    renderScreen();

    await screen.findByTestId('group-session-finished');
    expect(mockStartActivity).not.toHaveBeenCalled();
  });
});

describe('GroupSessionScreen -- a trainer coaching their clients alone', () => {
  // The host, with no workout of their own: only the clients train.
  const coachingGroup = () =>
    group({
      members: [
        {
          userId: 'me',
          displayName: 'Coach',
          role: 'host',
          status: 'joined',
          isGuest: false,
          workoutId: null,
          workoutSplitDayId: null,
          workoutName: null,
        },
        {
          userId: 'sam',
          displayName: 'Sam Lee',
          role: 'member',
          status: 'joined',
          isGuest: false,
          workoutId: 'w-sam',
          workoutSplitDayId: null,
          workoutName: 'Bootcamp',
        },
        {
          userId: 'ana',
          displayName: 'Ana',
          role: 'member',
          status: 'joined',
          isGuest: false,
          workoutId: 'w-ana',
          workoutSplitDayId: null,
          workoutName: 'Bootcamp',
        },
      ],
    });

  it("runs the clients' workouts, a tab each, with no You", async () => {
    mockGetGroup.mockResolvedValue(coachingGroup());
    renderScreen();

    expect(await screen.findByTestId('group-workout')).toHaveTextContent(/editor w-sam,w-ana/);
    expect(screen.getByTestId('group-workout-tabs')).toHaveTextContent(/Sam/);
    expect(screen.getByTestId('group-workout-tabs')).not.toHaveTextContent(/You/);
    // Add Exercise offers a client's previous exercises, never the trainer's own.
    const { fetchPreviousExercises } = jest.requireMock('../workouts/previousExerciseQueries') as {
      fetchPreviousExercises: jest.Mock;
    };
    await waitFor(() => expect(fetchPreviousExercises).toHaveBeenCalledWith('sam'));
  });

  it("offers the client's last time on the muscle groups picked as it started", async () => {
    await rememberCoachedMuscles('g1', ['quads', 'abs']);
    mockGetGroup.mockResolvedValue(coachingGroup());
    renderScreen();

    await waitFor(() =>
      expect(screen.getByTestId('group-workout')).toHaveTextContent(
        /last time for Sam on core and quadriceps/,
      ),
    );
    await forgetCoachedMuscles('g1');
  });

  it('offers the last time of the client whose tab is shown', async () => {
    mockGetGroup.mockResolvedValue(coachingGroup());
    renderScreen();
    await screen.findByTestId('group-workout');
    const { fetchPreviousExercises } = jest.requireMock('../workouts/previousExerciseQueries') as {
      fetchPreviousExercises: jest.Mock;
    };
    fireEvent.press(screen.getByTestId('group-workout-tabs-ana'));
    await waitFor(() => expect(fetchPreviousExercises).toHaveBeenCalledWith('ana'));
    expect(screen.getByTestId('group-workout')).toHaveTextContent(/last time for Ana/);
  });

  it('cancels the group workout, by that name', async () => {
    mockGetGroup.mockResolvedValue(coachingGroup());
    renderScreen();
    expect(await screen.findByTestId('group-cancel')).toHaveTextContent(/Cancel Group Workout/);
  });
});
