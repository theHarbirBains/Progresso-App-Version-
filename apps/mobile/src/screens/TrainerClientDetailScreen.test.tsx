import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { useAuth } from '../auth/AuthProvider';
import { listTrainerClients, regenerateTrainerClaimCode } from '../lib/api';
import { fetchClientWorkoutFeed } from '../trainer/clientQueries';
import { TrainerClientDetailScreen } from './TrainerClientDetailScreen';

jest.mock('../auth/AuthProvider', () => ({
  useAuth: jest.fn(),
}));

jest.mock('../lib/api', () => ({
  endTrainerClient: jest.fn(),
  listTrainerClients: jest.fn(),
  regenerateTrainerClaimCode: jest.fn(),
  updateTrainerClientProfile: jest.fn(),
}));

jest.mock('../trainer/clientQueries', () => ({
  fetchClientWorkoutFeed: jest.fn(),
  fetchOpenLiveSession: jest.fn(async () => null),
}));

jest.mock('../lib/supabase', () => ({ supabase: { from: jest.fn() } }));
jest.mock('../trainer/clientSplit', () => ({
  fetchClientsNextDays: jest.fn(async () => new Map()),
}));

// Progress's Muscles and Cardio have their own tests; here, that they're the client's.
jest.mock('../progress/MuscleActivitySection', () => {
  const { Text } = jest.requireActual('react-native');
  return {
    MuscleActivitySection: ({ ownerId }: { ownerId?: string }) => (
      <Text testID="client-muscles">{`muscles of ${ownerId}`}</Text>
    ),
  };
});
jest.mock('../progress/CardioProgressSection', () => {
  const { Text } = jest.requireActual('react-native');
  return {
    CardioProgressSection: ({
      ownerId,
      onOpenWorkout,
    }: {
      ownerId?: string;
      onOpenWorkout: (id: string) => void;
    }) => (
      <Text testID="client-cardio" onPress={() => onOpenWorkout('cw9')}>
        {`cardio of ${ownerId}`}
      </Text>
    ),
  };
});

jest.mock('../workouts/workoutQueries', () => ({
  deleteWorkout: jest.fn().mockResolvedValue(undefined),
  updateSet: jest.fn().mockResolvedValue({}),
}));

jest.mock('../progress/useProgressTheme', () => ({
  useProgressTheme: () => ({ weightUnit: 'kg', theme: { accent: '#3DDC97', onAccent: '#000000' } }),
}));

// The client-scoped Progress tab's own whole-history reads (see
// TrainerClientDetailScreen's load()) -- real modules import lib/supabase.ts,
// which throws outside a configured environment, same reason every other
// Supabase-backed query module is mocked in this suite.
jest.mock('../workouts/allExerciseHistoryQueries', () => ({
  // groupByExercise is really exerciseHistoryGrouping.ts's own pure,
  // dependency-free function (allExerciseHistoryQueries.ts only re-exports
  // it) -- required directly from there so this mock never pulls in the
  // real fetchAllExerciseHistory's own lib/supabase.ts import.
  groupByExercise: jest.requireActual('../workouts/exerciseHistoryGrouping').groupByExercise,
  fetchAllExerciseHistory: jest.fn().mockResolvedValue([]),
}));

jest.mock('../progress/progressStatsQueries', () => ({
  fetchAllCompletedWorkouts: jest.fn().mockResolvedValue([]),
  // A workout with cardio's total time: none unless a test says.
  fetchWorkoutCardioTimes: jest.fn(async () => new Map()),
}));

jest.mock('../workouts/prSummaryQueries', () => ({
  fetchAllExerciseRecords: jest.fn().mockResolvedValue([]),
  fetchAllRepPRs: jest.fn().mockResolvedValue([]),
  fetchAllOneRepMaxes: jest.fn().mockResolvedValue([]),
}));

// The Split tab has its own tests (trainer/ClientSplitSection.test.tsx).
jest.mock('../trainer/ClientSplitSection', () => {
  const { Text, View } = jest.requireActual('react-native');
  return {
    ClientSplitSection: ({
      client,
      onEdit,
      onCreate,
    }: {
      client: { id: string; name: string };
      onEdit: (splitId: string) => void;
      onCreate: () => void;
    }) => (
      <View testID="client-split-section">
        <Text>{client.name}</Text>
        <Text testID="client-split-edit" onPress={() => onEdit('split-1')}>
          Edit
        </Text>
        <Text testID="client-split-create" onPress={onCreate}>
          Create
        </Text>
      </View>
    ),
  };
});

const mockUseAuth = useAuth as jest.Mock;
const mockListTrainerClients = listTrainerClients as jest.Mock;
const mockRegenerate = regenerateTrainerClaimCode as jest.Mock;
const mockFetchWorkouts = fetchClientWorkoutFeed as jest.Mock;

const mockNavigate = jest.fn();
const mockGoBack = jest.fn();
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const navigation: any = {
  navigate: mockNavigate,
  goBack: mockGoBack,
  // The page loads on focus -- which, as in the app, comes once as it opens.
  addListener: jest.fn((event: string, cb: () => void) => {
    if (event === 'focus') cb();
    return () => undefined;
  }),
};

const client = {
  clientId: 'client-1',
  status: 'active',
  source: 'managed',
  displayName: 'Sam',
  birthday: null,
  heightValue: 180,
  heightUnit: 'cm',
  weightValue: 80,
  weightUnit: 'kg',
};

function workout(id: string, name: string) {
  return {
    id,
    name,
    performedAt: '2026-10-01T09:00:00.000Z',
    completedAt: '2026-10-01T10:00:00.000Z',
    durationMinutes: 60,
    exerciseCount: 2,
    completedExerciseCount: 2,
    completedSetCount: 6,
    totalVolumeKg: 1500,
    muscleGroups: [],
    splitDayName: null,
    topSets: [
      {
        exerciseId: 'e1',
        exerciseName: 'Barbell Back Squat',
        photoUrl: null,
        weightKg: 100,
        reps: 5,
      },
    ],
  };
}

/** Opens one of the page's tabs (it opens on Stats). */
function openTab(key: 'overview' | 'workouts' | 'progress' | 'split') {
  fireEvent.press(screen.getByTestId(`trainer-client-tabs-${key}`));
}

function renderDetail() {
  return render(
    <TrainerClientDetailScreen
      navigation={navigation}
      route={{ params: { clientId: 'client-1', clientName: 'Sam' } } as never}
    />,
  );
}

beforeEach(() => {
  mockUseAuth.mockReturnValue({ session: { access_token: 'token-123' } });
  mockListTrainerClients.mockReset().mockResolvedValue([client]);
  mockFetchWorkouts.mockReset().mockResolvedValue({
    workouts: [workout('w1', 'Leg Day')],
    hasMore: false,
  });
  // A weighted exercise's PR is its true 1RM.
  jest
    .mocked(jest.requireMock('../workouts/prSummaryQueries').fetchAllOneRepMaxes)
    .mockResolvedValue([
      {
        exerciseId: 'ex-squat',
        exerciseName: 'Barbell Back Squat',
        weightKg: 100,
        sourceSetId: 'set-orm',
        achievedAt: '2026-09-01T09:00:00.000Z',
      },
    ]);
  mockNavigate.mockClear();
  mockGoBack.mockClear();
});

describe('TrainerClientDetailScreen', () => {
  it("shows the client's profile, body and overview, with their 1 rep maxes", async () => {
    mockListTrainerClients.mockResolvedValue([
      { ...client, clientSince: '2026-03-04T12:00:00.000Z' },
    ]);
    renderDetail();

    // On Progresso: no saying so -- how long they've been your client instead.
    const profile = await screen.findByTestId('trainer-client-profile');
    expect(profile).not.toHaveTextContent(/Managed account/);
    expect(screen.getByTestId('trainer-client-status')).toHaveTextContent(
      'Your client since Mar 4, 2026',
    );
    expect(screen.getByTestId('trainer-client-height-value')).toHaveTextContent(/5 ft 11 in/);
    expect(screen.getByTestId('trainer-client-weight-value')).toHaveTextContent(/176.4 lb/);
    // Opens on Overview, with their true 1RMs in it.
    expect(screen.getByTestId('client-overview')).toBeTruthy();
    expect(screen.getByTestId('trainer-client-record-ex-squat')).toHaveTextContent(
      /Barbell Back Squat/,
    );
    expect(screen.queryByTestId('trainer-client-tabs-records')).toBeNull();
    expect(mockFetchWorkouts).toHaveBeenCalledWith('client-1', 0);
  });

  it('says a tracked client is not on Progresso yet', async () => {
    mockListTrainerClients.mockResolvedValue([{ ...client, awaitingClaim: true }]);
    renderDetail();
    expect(await screen.findByTestId('trainer-client-status')).toHaveTextContent(
      'Not on Progresso yet',
    );
  });

  it('changes their height and weight from their page, keeping their own unit', async () => {
    const { updateTrainerClientProfile } = jest.requireMock('../lib/api') as {
      updateTrainerClientProfile: jest.Mock;
    };
    updateTrainerClientProfile.mockResolvedValue({ ok: true });
    renderDetail();

    fireEvent.press(await screen.findByTestId('trainer-client-body-edit'));
    fireEvent.changeText(screen.getByTestId('trainer-client-body-weight'), '180');
    fireEvent.changeText(screen.getByTestId('trainer-client-body-feet'), '6');
    fireEvent.changeText(screen.getByTestId('trainer-client-body-inches'), '0');
    await act(async () => {
      fireEvent.press(screen.getByTestId('trainer-client-body-save'));
    });

    // Sam keeps kg: 180 lb is 81.6 kg; 6 ft is 183 cm.
    expect(updateTrainerClientProfile).toHaveBeenCalledWith('token-123', 'client-1', {
      heightValue: 183,
      weightValue: 81.6,
    });
  });

  it('has a Split tab for a client you train: editing and making their split, as theirs', async () => {
    renderDetail();
    await screen.findByTestId('trainer-client-profile');
    openTab('split');

    expect(screen.getByTestId('client-split-section')).toHaveTextContent(/Sam/);
    fireEvent.press(screen.getByTestId('client-split-edit'));
    expect(mockNavigate).toHaveBeenCalledWith('WorkoutSplitForm', {
      splitId: 'split-1',
      forClient: { id: 'client-1', name: 'Sam' },
    });
    fireEvent.press(screen.getByTestId('client-split-create'));
    expect(mockNavigate).toHaveBeenCalledWith('WorkoutSplitForm', {
      activateOnCreate: true,
      forClient: { id: 'client-1', name: 'Sam' },
    });
  });

  it('has no Split tab for a client who has not accepted yet', async () => {
    mockListTrainerClients.mockResolvedValue([{ ...client, status: 'pending', source: 'linked' }]);
    renderDetail();
    await screen.findByTestId('trainer-client-profile');
    expect(screen.queryByTestId('trainer-client-tabs-split')).toBeNull();
  });

  it('shows each workout as a feed card, with its stats and top sets', async () => {
    renderDetail();
    await screen.findByTestId('trainer-client-profile');
    openTab('workouts');

    const card = await screen.findByTestId('trainer-client-workout-w1');
    expect(card).toHaveTextContent(/Leg Day/);
    expect(screen.getByTestId('trainer-client-workout-w1-duration')).toHaveTextContent(/1h/);
    expect(screen.getByTestId('trainer-client-workout-w1-exercises')).toHaveTextContent(/2/);
    expect(screen.getByTestId('trainer-client-workout-w1-sets')).toHaveTextContent(/6/);
    expect(screen.getByTestId('trainer-client-workout-w1-top-sets')).toHaveTextContent(
      /Barbell Back Squat/,
    );
  });

  it('loads the next page of workouts on Load More', async () => {
    mockFetchWorkouts
      .mockResolvedValueOnce({ workouts: [workout('w1', 'Leg Day')], hasMore: true })
      .mockResolvedValueOnce({ workouts: [workout('w2', 'Push')], hasMore: false });
    renderDetail();
    await screen.findByTestId('trainer-client-profile');
    openTab('workouts');

    fireEvent.press(await screen.findByTestId('trainer-client-workouts-more'));

    expect(await screen.findByTestId('trainer-client-workout-w2')).toHaveTextContent(/Push/);
    expect(mockFetchWorkouts).toHaveBeenLastCalledWith('client-1', 1);
    expect(screen.queryByTestId('trainer-client-workouts-more')).toBeNull();
  });

  it('shows a client stored in pounds as the same pounds, not converted twice', async () => {
    mockListTrainerClients.mockResolvedValue([{ ...client, weightValue: 175, weightUnit: 'lb' }]);
    renderDetail();

    expect(await screen.findByTestId('trainer-client-weight-value')).toHaveTextContent(/175 lb/);
  });

  it('opens the logger for this client, on the trainer route that saves through the trainer API', async () => {
    renderDetail();

    fireEvent.press(await screen.findByTestId('trainer-client-log-workout'));
    expect(mockNavigate).toHaveBeenCalledWith('TrainerLogWorkout', {
      clientId: 'client-1',
      clientName: 'Sam',
    });
  });

  it("opens the client's rep ranges from the menu, for any active client", async () => {
    mockListTrainerClients.mockResolvedValue([{ ...client, source: 'linked' }]);
    renderDetail();

    fireEvent.press(await screen.findByTestId('trainer-client-manage'));
    fireEvent.press(await screen.findByTestId('trainer-client-rep-ranges'));

    expect(mockNavigate).toHaveBeenCalledWith('TrainerClientRepRanges', {
      clientId: 'client-1',
      clientName: 'Sam',
    });
  });

  it('starts a group workout with them ticked, from the menu', async () => {
    renderDetail();

    fireEvent.press(await screen.findByTestId('trainer-client-manage'));
    fireEvent.press(await screen.findByTestId('trainer-client-group'));
    expect(mockNavigate).toHaveBeenCalledWith('TrainerGroupStart', { clientIds: ['client-1'] });
  });

  it('offers editing only for a managed client, from the menu', async () => {
    mockListTrainerClients.mockResolvedValue([{ ...client, source: 'linked' }]);
    renderDetail();

    fireEvent.press(await screen.findByTestId('trainer-client-manage'));
    expect(screen.queryByTestId('trainer-client-edit')).toBeNull();
  });

  it('gives a tracked client a claim code to hand over', async () => {
    mockListTrainerClients.mockResolvedValue([{ ...client, awaitingClaim: true }]);
    mockRegenerate.mockResolvedValue({
      claimCode: 'WXYZ-6789',
      expiresAt: '2026-11-01T00:00:00.000Z',
    });
    renderDetail();

    fireEvent.press(await screen.findByTestId('trainer-client-manage'));
    fireEvent.press(await screen.findByTestId('trainer-client-claim-code'));

    await waitFor(() =>
      expect(mockNavigate).toHaveBeenCalledWith('TrainerClaimCode', {
        code: 'WXYZ-6789',
        clientId: 'client-1',
        clientName: 'Sam',
      }),
    );
    expect(mockRegenerate).toHaveBeenCalledWith('token-123', 'client-1');
  });

  // Harbir's call, 2026-12-04: on the page, never asking the client -- the link is their say-so.
  it('starts their live workout from the page: Start Workout on their split', async () => {
    renderDetail();

    fireEvent.press(await screen.findByTestId('trainer-client-start-workout'));
    expect(mockNavigate).toHaveBeenCalledWith('NewWorkout', {
      client: { id: 'client-1', name: 'Sam' },
    });
    // Not behind the menu any more.
    fireEvent.press(screen.getByTestId('trainer-client-manage'));
    expect(screen.queryByTestId('trainer-client-start-live')).toBeNull();
  });

  it('picks the live workout going back up, in place of Start', async () => {
    const { fetchOpenLiveSession } = jest.requireMock('../trainer/clientQueries') as {
      fetchOpenLiveSession: jest.Mock;
    };
    fetchOpenLiveSession.mockResolvedValueOnce({
      id: 'live-1',
      name: 'Push',
      startedAt: '2026-12-04T09:00:00Z',
    });
    renderDetail();

    fireEvent.press(await screen.findByTestId('trainer-client-resume-live'));
    expect(screen.queryByTestId('trainer-client-start-workout')).toBeNull();
    expect(mockNavigate).toHaveBeenCalledWith('TrainerLiveWorkout', {
      workoutId: 'live-1',
      clientId: 'client-1',
      clientName: 'Sam',
    });
  });

  it('says so when the client is no longer linked, and shows none of their data', async () => {
    mockListTrainerClients.mockResolvedValue([]);
    renderDetail();

    expect(await screen.findByTestId('trainer-client-detail-gone')).toBeTruthy();
    await waitFor(() => expect(mockFetchWorkouts).not.toHaveBeenCalled());
  });

  it('opens one of this client workouts, where it can be edited or deleted', async () => {
    renderDetail();
    await screen.findByTestId('trainer-client-profile');
    openTab('workouts');

    fireEvent.press(await screen.findByTestId('trainer-client-workout-w1'));
    expect(mockNavigate).toHaveBeenCalledWith('WorkoutDetail', {
      workoutId: 'w1',
      clientId: 'client-1',
      clientName: 'Sam',
    });
  });

  it('leads with their picture in its frame, their username, next split day and week', async () => {
    mockListTrainerClients.mockResolvedValue([
      { ...client, username: 'sam_lifts', avatarUrl: 'https://img/sam.jpg', rankPeak: 2400 },
    ]);
    const { fetchClientsNextDays } = jest.requireMock('../trainer/clientSplit') as {
      fetchClientsNextDays: jest.Mock;
    };
    fetchClientsNextDays.mockResolvedValueOnce(new Map([['client-1', { day: { name: 'Push' } }]]));
    const { fetchAllCompletedWorkouts } = jest.requireMock('../progress/progressStatsQueries') as {
      fetchAllCompletedWorkouts: jest.Mock;
    };
    const now = new Date();
    fetchAllCompletedWorkouts.mockResolvedValueOnce([
      { id: 'a', name: 'Push', performedAt: now.toISOString(), completedAt: now.toISOString() },
    ]);
    renderDetail();

    const hidden = { includeHiddenElements: true };
    expect(await screen.findByTestId('trainer-client-avatar-frame-gold', hidden)).toBeTruthy();
    expect(screen.getByTestId('trainer-client-username')).toHaveTextContent('@sam_lifts');
    expect(await screen.findByTestId('trainer-client-next')).toHaveTextContent(/Next: Push/);
    expect(screen.getByTestId('trainer-client-last-trained')).toHaveTextContent(
      '1 workout this week · Last trained today',
    );
    // Trainer mode's week starts on Sunday: today is its getDay()-th day.
    const today = new Date().getDay();
    expect(screen.getByTestId(`trainer-client-week-days-${today}-trained`)).toBeTruthy();
  });

  it("shows the client's Muscles and Cardio on their page, opening a cardio workout as theirs", async () => {
    renderDetail();
    await screen.findByTestId('trainer-client-profile');
    openTab('progress');

    fireEvent.press(screen.getByTestId('trainer-client-progress-tabs-Muscles'));
    expect(screen.getByTestId('client-muscles')).toHaveTextContent('muscles of client-1');
    fireEvent.press(screen.getByTestId('trainer-client-progress-tabs-Cardio'));
    fireEvent.press(screen.getByTestId('client-cardio'));
    expect(mockNavigate).toHaveBeenCalledWith('WorkoutDetail', {
      workoutId: 'cw9',
      clientId: 'client-1',
      clientName: 'Sam',
    });
  });
});

describe('TrainerClientDetailScreen -- Progress tab', () => {
  it("shows the client's own lifetime stats, the same Progress section the client themselves sees", async () => {
    const { fetchAllCompletedWorkouts } = jest.requireMock('../progress/progressStatsQueries') as {
      fetchAllCompletedWorkouts: jest.Mock;
    };
    const { fetchAllExerciseHistory } = jest.requireMock(
      '../workouts/allExerciseHistoryQueries',
    ) as { fetchAllExerciseHistory: jest.Mock };
    const { fetchAllRepPRs, fetchAllOneRepMaxes } = jest.requireMock(
      '../workouts/prSummaryQueries',
    ) as { fetchAllRepPRs: jest.Mock; fetchAllOneRepMaxes: jest.Mock };

    fetchAllCompletedWorkouts.mockResolvedValue([
      {
        id: 'cw1',
        name: 'Leg Day',
        performedAt: '2026-09-01T09:00:00.000Z',
        completedAt: '2026-09-01T10:00:00.000Z',
        workoutSplitDayId: null,
      },
      {
        id: 'cw2',
        name: 'Push Day',
        performedAt: '2026-09-03T09:00:00.000Z',
        completedAt: '2026-09-03T10:00:00.000Z',
        workoutSplitDayId: null,
      },
    ]);
    function set(id: string) {
      return {
        weightKg: 100,
        reps: 5,
        performedAt: '2026-09-01T09:00:00.000Z',
        workoutExerciseId: id,
        exerciseId: 'squat',
        exerciseName: 'Barbell Back Squat',
        muscleGroup: 'quadriceps' as const,
        movementType: 'bilateral' as const,
      };
    }
    fetchAllExerciseHistory.mockResolvedValue([set('s1'), set('s2'), set('s3')]);
    fetchAllRepPRs.mockResolvedValue([
      {
        exerciseId: 'ex-squat',
        exerciseName: 'Barbell Back Squat',
        muscleGroup: 'quadriceps',
        reps: 5,
        bestWeightKg: 100,
        sourceSetId: 'set-pr1',
        achievedAt: '2026-09-01T09:00:00.000Z',
      },
    ]);
    fetchAllOneRepMaxes.mockResolvedValue([
      {
        exerciseId: 'ex-squat',
        exerciseName: 'Barbell Back Squat',
        weightKg: 110,
        sourceSetId: 'set-orm1',
        achievedAt: '2026-09-01T09:00:00.000Z',
      },
    ]);

    renderDetail();
    await screen.findByTestId('trainer-client-profile');
    openTab('progress');

    // The lifetime counts are All Time's (never repeated on Overview).
    fireEvent.press(await screen.findByTestId('trainer-client-progress-tabs-AllTime'));
    // The workouts are All Time's one big figure.
    expect(await screen.findByTestId('progress-all-time-stat-workouts')).toHaveTextContent('2');
    expect(screen.getByTestId('progress-all-time-stat-sets-value')).toHaveTextContent('3');
    // Its true 1RM -- a rep-count best is never a PR.
    expect(screen.getByTestId('progress-all-time-stat-prs')).toHaveTextContent(/Record/);
    expect(screen.getByTestId('progress-all-time-stat-prs-value')).toHaveTextContent('1');

    expect(fetchAllCompletedWorkouts).toHaveBeenCalledWith('client-1');
    expect(fetchAllExerciseHistory).toHaveBeenCalledWith('client-1');
    expect(fetchAllOneRepMaxes).toHaveBeenCalledWith('client-1');
    // Progress's tabs, less Nutrition (a trainer doesn't see a client's food) and Steps and Health
    // (on the client's phone only -- here they'd be the trainer's own); no Strength.
    for (const section of ['TopSets', 'Muscles', 'Cardio', 'AllTime']) {
      expect(screen.getByTestId(`trainer-client-progress-tabs-${section}`)).toBeTruthy();
    }
    // Overview's records are on the page's own Overview.
    for (const missing of ['Overview', 'Strength', 'Nutrition', 'Steps', 'Health']) {
      expect(screen.queryByTestId(`trainer-client-progress-tabs-${missing}`)).toBeNull();
    }
  });
});

describe("TrainerClientDetailScreen -- fixing a client's top set", () => {
  const { fetchAllExerciseHistory } = jest.requireMock('../workouts/allExerciseHistoryQueries') as {
    fetchAllExerciseHistory: jest.Mock;
  };
  const { updateSet } = jest.requireMock('../workouts/workoutQueries') as {
    updateSet: jest.Mock;
  };
  const squat = {
    setId: 'client-set-1',
    weightKg: 100,
    reps: 5,
    performedAt: '2026-09-01T09:00:00.000Z',
    workoutExerciseId: 'we1',
    exerciseId: 'squat',
    exerciseName: 'Barbell Back Squat',
    muscleGroup: 'quadriceps' as const,
    movementType: 'bilateral' as const,
  };

  async function openTopSets() {
    renderDetail();
    await screen.findByTestId('trainer-client-profile');
    openTab('progress');
    fireEvent.press(await screen.findByTestId('trainer-client-progress-tabs-TopSets'));
  }

  it("saves the fix to the client's set and reads their page again", async () => {
    fetchAllExerciseHistory.mockResolvedValue([squat]);
    await openTopSets();

    fireEvent.press(await screen.findByTestId('progress-topset-row-squat-edit'));
    fireEvent.changeText(screen.getByTestId('edit-top-set-reps'), '3');
    fetchAllExerciseHistory.mockClear();
    await act(async () => {
      fireEvent.press(screen.getByTestId('edit-top-set-save'));
    });

    // Lb on a client's page: 100 kg shows as 220.5 lb -- left as shown, it stays exactly 100 kg.
    expect(updateSet).toHaveBeenCalledWith('client-set-1', { weightKg: 100, reps: 3 });
    expect(fetchAllExerciseHistory).toHaveBeenCalledWith('client-1');
  });

  it("never opens the trainer's own exercise page from a client's top set", async () => {
    fetchAllExerciseHistory.mockResolvedValue([squat]);
    await openTopSets();

    fireEvent.press(await screen.findByTestId('progress-topset-row-squat'));
    expect(mockNavigate).not.toHaveBeenCalledWith('ProgressExerciseDetail', expect.anything());
  });

  it('offers no edit once the link has ended', async () => {
    mockListTrainerClients.mockResolvedValue([{ ...client, status: 'ended' }]);
    fetchAllExerciseHistory.mockResolvedValue([squat]);
    await openTopSets();

    expect(await screen.findByTestId('progress-topset-row-squat')).toBeTruthy();
    expect(screen.queryByTestId('progress-topset-row-squat-edit')).toBeNull();
  });
});
