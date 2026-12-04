import { setWorkoutGym } from '../gyms/workoutGyms';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { applyPlanToWorkout, fetchDayPlan } from '../workouts/splitPlanQueries';
import { isGuided } from '../workouts/guidedWorkout';
import { useAuth } from '../auth/AuthProvider';
import { Card } from '../design/Card';
import { ProfileProvider } from '../profile/ProfileProvider';
import { createWorkout, setWorkoutSplitDay } from '../workouts/workoutQueries';
import { startLiveWorkout } from '../lib/api';
import { fetchClientSplit } from '../trainer/clientSplit';
import {
  fetchLastWorkoutSplitDayId,
  fetchWorkoutSplitDetail,
} from '../workouts/workoutSplitQueries';
import { NewWorkoutScreen } from './NewWorkoutScreen';
import { fetchMyProfile } from '../profile/profileQueries';

jest.mock('../auth/AuthProvider', () => ({
  useAuth: jest.fn(),
}));

jest.mock('../lib/api', () => ({
  updateMyProfile: jest.fn(),
  // A trainer starting their client's workout opens the session through the trainer API.
  startLiveWorkout: jest.fn(),
}));

// A client's split, as their trainer reads it.
jest.mock('../trainer/clientSplit', () => ({
  fetchClientSplit: jest.fn(),
}));

jest.mock('../profile/profileQueries', () => ({
  fetchMyProfile: jest.fn(),
}));

jest.mock('../workouts/splitPlanQueries', () => ({
  fetchDayPlan: jest.fn().mockResolvedValue([]),
  applyPlanToWorkout: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('../workouts/workoutQueries', () => ({
  createWorkout: jest.fn(),
  setWorkoutSplitDay: jest.fn(),
}));

jest.mock('../workouts/workoutSplitQueries', () => ({
  fetchWorkoutSplitDetail: jest.fn(),
  fetchLastWorkoutSplitDayId: jest.fn(),
}));

const mockUseAuth = useAuth as jest.Mock;
const mockFetchMyProfile = fetchMyProfile as jest.Mock;
const mockCreateWorkout = createWorkout as jest.Mock;
const mockFetchWorkoutSplitDetail = fetchWorkoutSplitDetail as jest.Mock;
const mockFetchLastWorkoutSplitDayId = fetchLastWorkoutSplitDayId as jest.Mock;

const mockNavigate = jest.fn();
const mockReplace = jest.fn();
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const navigation: any = {
  navigate: mockNavigate,
  goBack: jest.fn(),
  replace: mockReplace,
  addListener: jest.fn((event: string, cb: () => void) => {
    if (event === 'focus') cb();
    return jest.fn();
  }),
};
const route = {} as never;

// Deliberately not named Push/Pull/Legs/Upper/Lower -- proves nothing on
// screen is hardcoded, only ever rendered from the split data given here.
const splitDetail = {
  id: 'split-1',
  name: 'My Split',
  days: [
    { id: 'day-2', name: 'Recovery', orderIndex: 2, muscleGroups: ['abs' as const] },
    {
      id: 'day-1',
      name: 'Full Body',
      orderIndex: 1,
      muscleGroups: ['chest' as const, 'back' as const],
    },
    { id: 'day-3', name: 'Conditioning', orderIndex: 3, muscleGroups: [] },
  ],
};

function baseProfile(activeWorkoutSplitId: string | null) {
  return {
    id: 'user-1',
    email: 'a@example.com',
    role: 'user',
    displayName: null,
    username: null,
    weightUnit: 'kg',
    workoutAccentColor: null,
    nutritionAccentColor: null,
    activeWorkoutSplitId,
  };
}

beforeEach(() => {
  mockUseAuth.mockReturnValue({
    user: { id: 'user-1' },
    session: { access_token: 'token-123' },
  });
  mockFetchMyProfile.mockReset().mockResolvedValue(baseProfile('split-1'));
  mockFetchWorkoutSplitDetail.mockReset().mockResolvedValue(splitDetail);
  mockFetchLastWorkoutSplitDayId.mockReset().mockResolvedValue(null);
  mockCreateWorkout.mockReset().mockResolvedValue({
    type: 'created',
    workout: {
      id: 'w1',
      name: 'Full Body',
      performedAt: '2026-01-01T00:00:00Z',
      completedAt: null,
    },
  });
  mockNavigate.mockClear();
  mockReplace.mockClear();
});

function renderScreen() {
  return render(<NewWorkoutScreen navigation={navigation} route={route} />, {
    wrapper: ProfileProvider,
  });
}

const planned = (id: string, exerciseName: string, targetSets: number) => ({
  id,
  exerciseId: `ex-${id}`,
  exerciseName,
  muscleGroup: 'chest' as const,
  movementType: 'bilateral' as const,
  measurementType: 'weight_reps' as const,
  position: 1,
  targetSets,
});

describe('NewWorkoutScreen -- choose, then start', () => {
  beforeEach(() => {
    (fetchDayPlan as jest.Mock).mockReset().mockResolvedValue([]);
  });

  it("shows the next day as Today's Workout, from the split's own data", async () => {
    renderScreen();

    expect(await screen.findByTestId('start-workout-day-name')).toHaveTextContent('Full Body');
    // The day is named, never numbered (Harbir's call): no "Day 1 of 3".
    expect(screen.queryByTestId('start-workout-day-count')).toBeNull();
    expect(screen.getByTestId('start-workout-chosen')).not.toHaveTextContent(/Day \d/);
    expect(screen.getByTestId('start-workout-detail')).toHaveTextContent(/^Chest • Back$/);
    // The day up next, its lights not yet lit -- as on Feed.
    expect(screen.getByTestId('start-workout-up-next')).toHaveTextContent('Up next');
    expect(screen.getByTestId('start-workout-start')).toHaveTextContent('Start Full Body');
  });

  it("lists the day's planned exercises -- the first four, then how many more -- and nothing when none are planned", async () => {
    (fetchDayPlan as jest.Mock).mockImplementation(async (dayId: string) =>
      dayId === 'day-1'
        ? [
            planned('p1', 'Bench Press', 4),
            planned('p2', 'Barbell Row', 3),
            planned('p3', 'Squat', 1),
            planned('p4', 'Overhead Press', 3),
            planned('p5', 'Curl', 2),
            planned('p6', 'Plank', 2),
          ]
        : [],
    );
    renderScreen();

    const list = await screen.findByTestId('start-workout-plan');
    // As an attempt card: the day's totals, then a box per planned set for last time's figures.
    expect(list).toHaveTextContent(/^6 exercises · 15 sets\s*Last time, (kg|lb)/);
    expect(screen.getByTestId('start-workout-plan-0-box-3')).toBeTruthy();
    expect(list).toHaveTextContent(
      /Bench Press.*4 sets.*Barbell Row.*3 sets.*Squat.*1 set.*Overhead Press/,
    );
    expect(list).not.toHaveTextContent(/Curl/);
    expect(screen.getByTestId('start-workout-plan-more')).toHaveTextContent('+2 more');

    fireEvent.press(screen.getByTestId('start-workout-days-day-3'));
    await waitFor(() => expect(fetchDayPlan).toHaveBeenCalledWith('day-3'));
    expect(screen.queryByTestId('start-workout-plan')).toBeNull();
    expect(screen.getByTestId('start-workout-chosen')).not.toHaveTextContent(/planned/i);
  });

  it('starts nothing until Start: a chip chooses the day, and Start starts THAT day, tagged with it', async () => {
    renderScreen();
    await screen.findByTestId('start-workout-days');

    fireEvent.press(screen.getByTestId('start-workout-days-day-2'));

    expect(mockCreateWorkout).not.toHaveBeenCalled();
    expect(screen.getByTestId('start-workout-day-name')).toHaveTextContent('Recovery');
    // Not the day up next, so no "up next" line.
    expect(screen.queryByTestId('start-workout-up-next')).toBeNull();
    expect(screen.getByTestId('start-workout-days-day-2').props.accessibilityState).toMatchObject({
      selected: true,
    });

    fireEvent.press(screen.getByTestId('start-workout-start'));

    await waitFor(() =>
      expect(mockReplace).toHaveBeenCalledWith('ActiveWorkout', { workoutId: 'w1' }),
    );
    expect(mockCreateWorkout).toHaveBeenCalledWith('user-1', 'Recovery', 'day-2');
  });

  it('lists the days as rows by their names, never numbered, in split order -- the next one marked', async () => {
    renderScreen();

    const rows = await screen.findByTestId('start-workout-days');
    expect(rows).toHaveTextContent(/^Full Body.*Recovery.*Conditioning/);
    expect(rows).not.toHaveTextContent(/Day \d|0\d/);
    expect(screen.getByTestId('start-workout-days-day-1')).toHaveTextContent(/^Full Body.*Up next/);
    expect(screen.getByTestId('start-workout-days-day-2')).not.toHaveTextContent(/Up next/);
  });

  it('puts the day first, then Custom Workout, the days, and other ways to train', async () => {
    renderScreen();
    await screen.findByTestId('start-workout-days');

    const order = [
      'start-workout-chosen',
      'start-workout-custom',
      'start-workout-days',
      'start-workout-group',
    ];
    const seen: string[] = [];
    for (const node of screen.UNSAFE_root.findAll((n: { props: { testID?: string } }) =>
      order.includes(n.props.testID ?? ''),
    )) {
      if (seen[seen.length - 1] !== node.props.testID) seen.push(node.props.testID);
    }
    expect(seen).toEqual(order);
  });

  it("doesn't ask where you're training -- the gym is added on the workout's own page", async () => {
    jest.mocked(setWorkoutGym).mockClear();
    renderScreen();
    await screen.findByTestId('start-workout-days');

    expect(screen.queryByTestId('start-workout-gym-row')).toBeNull();
    expect(screen.queryByText("Where You're Training")).toBeNull();

    fireEvent.press(screen.getByTestId('start-workout-start'));
    await waitFor(() =>
      expect(mockReplace).toHaveBeenCalledWith('ActiveWorkout', { workoutId: 'w1' }),
    );
    expect(setWorkoutGym).not.toHaveBeenCalled();
  });

  it("puts the day's planned exercises into the workout it starts", async () => {
    const plan = [{ id: 'p1', exerciseId: 'bench', targetSets: 3, movementType: 'bilateral' }];
    (fetchDayPlan as jest.Mock).mockResolvedValue(plan);
    renderScreen();
    await screen.findByTestId('start-workout-plan');

    fireEvent.press(screen.getByTestId('start-workout-start'));

    await waitFor(() =>
      expect(mockReplace).toHaveBeenCalledWith('ActiveWorkout', { workoutId: 'w1', planned: true }),
    );
    // A guided workout: the plan's first exercise with one set ready, the rest in Up Next.
    expect(applyPlanToWorkout).toHaveBeenCalledWith('w1', [plan[0]], 1);
    await expect(isGuided('w1')).resolves.toBe(true);
  });

  it('still starts the workout when part of the plan could not be added, and says so', async () => {
    (fetchDayPlan as jest.Mock).mockResolvedValue([{ id: 'p1', exerciseId: 'bench' }]);
    (applyPlanToWorkout as jest.Mock).mockRejectedValueOnce(new Error('network down'));
    renderScreen();
    await screen.findByTestId('start-workout-day-name');

    fireEvent.press(screen.getByTestId('start-workout-start'));

    await waitFor(() =>
      expect(mockReplace).toHaveBeenCalledWith('ActiveWorkout', {
        workoutId: 'w1',
        planned: true,
        planError: expect.stringContaining('network down'),
      }),
    );
  });

  it('offers a Custom Workout as its own row under the card, named right in the card -- Start waits for a name -- and starts an untagged workout', async () => {
    renderScreen();
    expect(await screen.findByTestId('start-workout-custom')).toHaveTextContent(
      /Custom Workout.*Not part of your split/,
    );

    fireEvent.press(screen.getByTestId('start-workout-custom'));

    expect(screen.getByTestId('start-workout-day-name')).toHaveTextContent('Custom Workout');
    expect(screen.getByTestId('start-workout-custom')).toHaveProp(
      'accessibilityLabel',
      'Custom Workout, not part of your split, chosen',
    );
    // No day chip is chosen while it is.
    expect(screen.getByTestId('start-workout-days-day-1').props.accessibilityState).toMatchObject({
      selected: false,
    });
    expect(screen.getByTestId('start-workout-chosen')).toHaveTextContent(/Not part of your split/);
    expect(screen.queryByTestId('start-workout-day-count')).toBeNull();
    const start = screen.getByTestId('start-workout-start');
    expect(start).toHaveTextContent('Start Workout');
    expect(start.props.accessibilityState).toMatchObject({ disabled: true });

    fireEvent.changeText(screen.getByTestId('start-workout-custom-name'), '  Arms + Abs ');
    fireEvent.press(screen.getByTestId('start-workout-start'));

    await waitFor(() =>
      expect(mockCreateWorkout).toHaveBeenCalledWith('user-1', 'Arms + Abs', undefined),
    );
  });

  it('shows a resume option instead of creating a duplicate workout on conflict', async () => {
    mockCreateWorkout.mockResolvedValue({
      type: 'conflict',
      existingWorkout: {
        id: 'active-1',
        name: 'Leg Day',
        performedAt: '2026-01-01T00:00:00Z',
        completedAt: null,
      },
    });
    renderScreen();
    await screen.findByTestId('start-workout-day-name');

    fireEvent.press(screen.getByTestId('start-workout-start'));
    fireEvent.press(await screen.findByTestId('resume-instead'));

    expect(mockReplace).toHaveBeenCalledWith('ActiveWorkout', { workoutId: 'active-1' });
  });

  it('chooses the day after whichever split day was actually last completed', async () => {
    mockFetchLastWorkoutSplitDayId.mockResolvedValue('day-1');
    renderScreen();

    expect(await screen.findByTestId('start-workout-day-name')).toHaveTextContent('Recovery');
    expect(screen.getByTestId('start-workout-up-next')).toHaveTextContent('Up next');
    expect(screen.getByTestId('start-workout-detail')).toHaveTextContent(/after Full Body$/);
    expect(screen.getByTestId('start-workout-days-day-2').props.accessibilityState).toMatchObject({
      selected: true,
    });
  });

  it('offers training with friends', async () => {
    renderScreen();

    fireEvent.press(await screen.findByTestId('start-workout-group'));
    expect(mockNavigate).toHaveBeenCalledWith('GroupStart');
  });

  it('has no Log a Past Workout -- it is in the side menu, not part of getting ready', async () => {
    renderScreen();
    await screen.findByTestId('start-workout-days');

    expect(screen.queryByTestId('start-workout-log-past')).toBeNull();
    expect(screen.queryByText(/Log a Past Workout/)).toBeNull();
  });

  it("has one hero card, Today's Workout", async () => {
    renderScreen();
    await screen.findByTestId('start-workout-chosen');

    const heroes = screen.UNSAFE_queryAllByType(Card).filter((card) => card.props.hero);
    expect(heroes).toHaveLength(1);
    expect(heroes[0].props.testID).toBe('start-workout-chosen');
  });

  it('never renders exercise selection, Add Exercise, or Create Custom Exercise on this screen', async () => {
    renderScreen();
    await screen.findByTestId('start-workout-chosen');

    expect(screen.queryByTestId('new-workout-add-exercise')).toBeNull();
    expect(screen.queryByTestId('new-workout-create-custom')).toBeNull();
    expect(screen.queryByText(/Add Exercise/i)).toBeNull();
    expect(screen.queryByText(/Create Custom Exercise/i)).toBeNull();
  });

  it('has no back arrow in the header', async () => {
    renderScreen();
    await screen.findByTestId('start-workout-chosen');

    expect(screen.queryByTestId('app-header-back')).toBeNull();
    expect(screen.queryByTestId('workout-header-back')).toBeNull();
  });
});

describe('NewWorkoutScreen without an active split', () => {
  beforeEach(() => {
    mockFetchMyProfile.mockResolvedValue(baseProfile(null));
  });

  it("makes a Custom Workout today's workout, with Choose Your Workout Split below and no days", async () => {
    renderScreen();

    expect(await screen.findByTestId('new-workout-no-split')).toBeTruthy();
    expect(screen.getByTestId('start-workout-day-name')).toHaveTextContent('Custom Workout');
    // The card already is one: no row for it.
    expect(screen.queryByTestId('start-workout-custom')).toBeNull();
    expect(screen.getByTestId('start-workout-chosen')).toHaveTextContent(/Name it and start/);
    expect(screen.getByTestId('start-workout-chosen')).not.toHaveTextContent(/your split/);
    expect(screen.queryByTestId('start-workout-days')).toBeNull();
    expect(screen.getByTestId('start-workout-group')).toBeTruthy();
  });

  it('starts a different workout without a split', async () => {
    renderScreen();

    fireEvent.changeText(await screen.findByTestId('start-workout-custom-name'), 'Arms + Abs');
    fireEvent.press(screen.getByTestId('start-workout-start'));

    await waitFor(() =>
      expect(mockCreateWorkout).toHaveBeenCalledWith('user-1', 'Arms + Abs', undefined),
    );
    await waitFor(() =>
      expect(mockReplace).toHaveBeenCalledWith('ActiveWorkout', { workoutId: 'w1' }),
    );
    expect(mockFetchWorkoutSplitDetail).not.toHaveBeenCalled();
  });

  it('navigates to ChooseWorkoutSplit from its row', async () => {
    renderScreen();
    fireEvent.press(await screen.findByTestId('new-workout-choose-split'));

    expect(mockNavigate).toHaveBeenCalledWith('ChooseWorkoutSplit');
  });
});

// Regression coverage for a reported bug: returning to this screen briefly
// blanked it with a full-screen spinner before the refreshed data arrived.
// `load()` only sets `loading` true on the very first call now (see
// `hasLoadedOnce`) -- every later focus-triggered call is a silent
// background refresh.
describe('NewWorkoutScreen background refresh on focus', () => {
  function deferred<T>() {
    let resolve!: (value: T) => void;
    const promise = new Promise<T>((r) => {
      resolve = r;
    });
    return { promise, resolve };
  }

  it('does not show the full-screen loading indicator on a focus-triggered refresh', async () => {
    renderScreen();
    await screen.findByTestId('start-workout-chosen');

    const refresh = deferred<ReturnType<typeof baseProfile>>();
    mockFetchMyProfile.mockReturnValue(refresh.promise);

    const calls = navigation.addListener.mock.calls;
    const [, focusCallback] = calls[calls.length - 1];
    act(() => {
      focusCallback();
    });

    expect(screen.queryByTestId('new-workout-loading')).toBeNull();
    expect(screen.getByTestId('start-workout-chosen')).toBeTruthy();

    await act(async () => {
      refresh.resolve(baseProfile('split-1'));
      await refresh.promise;
    });
  });

  it("reads the chosen day's plan again when the page comes back into view", async () => {
    (fetchDayPlan as jest.Mock).mockReset().mockResolvedValue([]);
    renderScreen();
    await waitFor(() => expect(fetchDayPlan).toHaveBeenCalledTimes(1));

    const calls = navigation.addListener.mock.calls;
    const [, focusCallback] = calls[calls.length - 1];
    await act(async () => {
      focusCallback();
    });

    await waitFor(() => expect(fetchDayPlan).toHaveBeenCalledTimes(2));
  });
});

// Harbir's call, 2026-12-04: a trainer starts their client's live workout from the same page, on
// the client's split -- never asking the client.
describe('for a trainer’s client', () => {
  const clientRoute = { params: { client: { id: 'client-1', name: 'Pat Jones' } } } as never;

  function renderForClient() {
    return render(<NewWorkoutScreen navigation={navigation} route={clientRoute} />, {
      wrapper: ProfileProvider,
    });
  }

  beforeEach(() => {
    (fetchClientSplit as jest.Mock).mockReset().mockResolvedValue({
      detail: splitDetail,
      plans: new Map(),
      next: { day: splitDetail.days[1], previousDayName: null },
    });
    (startLiveWorkout as jest.Mock).mockReset().mockResolvedValue({ workoutId: 'live-1' });
    (setWorkoutSplitDay as jest.Mock).mockReset().mockImplementation(async (_id, day) => day);
    (fetchDayPlan as jest.Mock).mockResolvedValue([]);
  });

  it('shows the client’s split, never yours, and nothing that is only yours', async () => {
    renderForClient();

    expect(await screen.findByTestId('start-workout-day-name')).toHaveTextContent('Full Body');
    expect(fetchClientSplit).toHaveBeenCalledWith('client-1');
    expect(mockFetchWorkoutSplitDetail).not.toHaveBeenCalled();
    expect(screen.getByTestId('start-workout-header')).toHaveTextContent(
      /Choose Pat’s workout, then start\./,
    );
    expect(screen.getByTestId('start-workout-custom')).toHaveTextContent(/Not part of their split/);
    expect(screen.queryByTestId('start-workout-group')).toBeNull();
    expect(screen.queryByTestId('new-workout-choose-split')).toBeNull();
  });

  it('starts their split day as a live workout run by you, guided by its plan', async () => {
    const plan = [{ id: 'p1', exerciseId: 'bench', targetSets: 3, movementType: 'bilateral' }];
    (fetchDayPlan as jest.Mock).mockResolvedValue(plan);
    renderForClient();
    await screen.findByTestId('start-workout-day-name');

    fireEvent.press(screen.getByTestId('start-workout-start'));

    await waitFor(() =>
      expect(mockReplace).toHaveBeenCalledWith('TrainerLiveWorkout', {
        workoutId: 'live-1',
        planned: true,
        clientId: 'client-1',
        clientName: 'Pat Jones',
      }),
    );
    expect(startLiveWorkout).toHaveBeenCalledWith('token-123', 'client-1', 'Full Body');
    expect(setWorkoutSplitDay).toHaveBeenCalledWith('live-1', 'day-1');
    expect(applyPlanToWorkout).toHaveBeenCalledWith('live-1', [plan[0]], 1);
    expect(mockCreateWorkout).not.toHaveBeenCalled();
  });

  it('starts a custom workout for a client with no split', async () => {
    (fetchClientSplit as jest.Mock).mockResolvedValue(null);
    renderForClient();

    fireEvent.changeText(await screen.findByTestId('start-workout-custom-name'), 'Arms');
    fireEvent.press(screen.getByTestId('start-workout-start'));

    await waitFor(() =>
      expect(mockReplace).toHaveBeenCalledWith('TrainerLiveWorkout', {
        workoutId: 'live-1',
        clientId: 'client-1',
        clientName: 'Pat Jones',
      }),
    );
    expect(startLiveWorkout).toHaveBeenCalledWith('token-123', 'client-1', 'Arms');
    expect(setWorkoutSplitDay).not.toHaveBeenCalled();
  });

  it('starts it unguided when the day could not be saved on it', async () => {
    (fetchDayPlan as jest.Mock).mockResolvedValue([
      { id: 'p1', exerciseId: 'bench', targetSets: 3, movementType: 'bilateral' },
    ]);
    (setWorkoutSplitDay as jest.Mock).mockRejectedValue(new Error('offline'));
    (applyPlanToWorkout as jest.Mock).mockClear();
    renderForClient();
    await screen.findByTestId('start-workout-day-name');

    fireEvent.press(screen.getByTestId('start-workout-start'));

    await waitFor(() =>
      expect(mockReplace).toHaveBeenCalledWith('TrainerLiveWorkout', {
        workoutId: 'live-1',
        clientId: 'client-1',
        clientName: 'Pat Jones',
      }),
    );
    expect(applyPlanToWorkout).not.toHaveBeenCalled();
  });

  it('says why when their workout can’t be started', async () => {
    (startLiveWorkout as jest.Mock).mockRejectedValue(
      new Error('This client already has a live workout. Finish or cancel it first.'),
    );
    renderForClient();
    await screen.findByTestId('start-workout-day-name');

    fireEvent.press(screen.getByTestId('start-workout-start'));

    expect(await screen.findByTestId('start-workout-error')).toHaveTextContent(
      /already has a live workout/,
    );
    expect(mockReplace).not.toHaveBeenCalled();
  });
});
