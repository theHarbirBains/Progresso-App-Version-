import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { useAuth } from '../auth/AuthProvider';
import { updateMyProfile } from '../lib/api';
import { ProfileProvider } from '../profile/ProfileProvider';
import { fetchMyProfile } from '../profile/profileQueries';
import { fetchNextWorkoutDay } from '../workouts/nextWorkoutQueries';
import { fetchWorkoutSplits } from '../workouts/workoutSplitQueries';
import { WorkoutSplitsScreen } from './WorkoutSplitsScreen';

jest.mock('../auth/AuthProvider', () => ({
  useAuth: jest.fn(),
}));

jest.mock('../lib/api', () => ({
  updateMyProfile: jest.fn(),
}));

jest.mock('../profile/profileQueries', () => ({
  fetchMyProfile: jest.fn(),
}));

jest.mock('../workouts/workoutSplitQueries', () => ({
  fetchWorkoutSplits: jest.fn(),
}));

jest.mock('../workouts/nextWorkoutQueries', () => ({
  fetchNextWorkoutDay: jest.fn(),
}));

const mockUseAuth = useAuth as jest.Mock;
const mockFetchMyProfile = fetchMyProfile as jest.Mock;
const mockFetchWorkoutSplits = fetchWorkoutSplits as jest.Mock;
const mockFetchNextWorkoutDay = fetchNextWorkoutDay as jest.Mock;

const mockNavigate = jest.fn();
const mockGoBack = jest.fn();
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const navigation: any = {
  navigate: mockNavigate,
  goBack: mockGoBack,
  addListener: jest.fn((event: string, cb: () => void) => {
    if (event === 'focus') cb();
    return jest.fn();
  }),
};

/** The complete splits in the sideways row, in order. */
function fitCards(): string[] {
  return within(screen.getByTestId('workout-splits-fits'))
    .getAllByTestId(/^workout-splits-fits-.+-.+$/)
    .map((card) => card.props.testID);
}

function renderScreen() {
  return render(
    <ProfileProvider>
      <WorkoutSplitsScreen navigation={navigation} route={{} as never} />
    </ProfileProvider>,
  );
}

const baseProfile = {
  id: 'user-1',
  email: 'a@example.com',
  role: 'user',
  displayName: null,
  username: null,
  weightUnit: 'kg' as const,
  workoutAccentColor: null,
  nutritionAccentColor: null,
  activeWorkoutSplitId: 'split-2',
};

beforeEach(() => {
  mockUseAuth.mockReturnValue({
    user: { id: 'user-1' },
    session: { access_token: 'token-123' },
  });
  mockFetchMyProfile.mockReset().mockResolvedValue(baseProfile);
  (updateMyProfile as jest.Mock).mockReset().mockResolvedValue(baseProfile);
  mockFetchWorkoutSplits.mockReset().mockResolvedValue([
    {
      id: 'split-1',
      name: 'PPL - Hypertrophy',
      dayCount: 3,
      dayNames: ['Push', 'Pull', 'Legs'],
    },
    {
      id: 'split-2',
      name: 'Upper/Lower',
      dayCount: 4,
      dayNames: ['Upper', 'Lower', 'Upper', 'Lower'],
    },
    { id: 'split-3', name: 'Old Split', dayCount: 2 },
  ]);
  mockFetchNextWorkoutDay.mockReset().mockResolvedValue(null);
  mockNavigate.mockClear();
  mockGoBack.mockClear();
});

// A better first page (Harbir's call, 2026-12-04), then filled out and on one screen: the active
// split leads with every day and the one up next, then Find a New Split (Find My Split, the complete
// splits for a days a week), then their other splits and Create Split -- no tabs, no ready-made
// splits.
describe('WorkoutSplitsScreen', () => {
  it('leads with the active split and its days, then Find a New Split, then the others', async () => {
    renderScreen();
    const active = await screen.findByTestId('workout-splits-active');

    expect(active).toHaveTextContent(
      /^Upper\/Lower.*Your active split.*Upper.*Lower.*Upper.*Lower$/,
    );
    expect(
      screen.getByRole('button', {
        name: 'Upper/Lower, your active split. Days: Upper, Lower, Upper, Lower',
      }),
    ).toBeTruthy();
    expect(screen.getByTestId('workout-splits-heading-new')).toHaveTextContent('Find a New Split');
    expect(screen.getByTestId('workout-splits-find-start')).toHaveTextContent(
      /Find My Split.*A few questions, then the split for you\./,
    );
    // The complete splits for a days a week, on Browse Splits' own switch -- with no days a week
    // saved, the fewest -- sideways, with See All.
    expect(screen.queryByTestId('workout-splits-browse-all')).toBeNull();
    expect(screen.queryByTestId('workout-splits-heading-fits')).toBeNull();
    expect(
      screen
        .getAllByTestId(/^workout-splits-days-\d$/)
        .map((option) => [option.props.testID, option.props.accessibilityLabel]),
    ).toEqual([
      ['workout-splits-days-2', '2 days a week'],
      ['workout-splits-days-3', '3 days a week'],
      ['workout-splits-days-4', '4 days a week'],
      ['workout-splits-days-5', '5 days a week'],
      ['workout-splits-days-6', '6 days a week'],
    ]);
    expect(screen.getByTestId('workout-splits-days-2').props.accessibilityState).toMatchObject({
      selected: true,
    });
    expect(fitCards()).toEqual([
      'workout-splits-fits-upper-lower-2-day',
      'workout-splits-fits-full-body-ab-2-day',
      'workout-splits-fits-full-body-strength-hypertrophy-2-day',
      'workout-splits-fits-push-pull-2-day',
    ]);
    // Its days on one line in their short form.
    expect(
      screen.getByTestId('workout-splits-fits-full-body-strength-hypertrophy-2-day'),
    ).toHaveTextContent(
      /^Full Body.*Strength & Hypertrophy.*One day to move some serious weight\..*Full Body A · Full Body B$/,
    );
    // Another days a week, in place.
    fireEvent.press(screen.getByTestId('workout-splits-days-5'));
    expect(fitCards()).toHaveLength(5);
    expect(screen.getByTestId('workout-splits-days-5').props.accessibilityState).toMatchObject({
      selected: true,
    });
    expect(screen.getByTestId('workout-splits-heading-mine')).toHaveTextContent('Other Splits');
    expect(screen.queryByTestId('workout-splits-tabs')).toBeNull();
    expect(screen.queryByTestId('workout-splits-presets')).toBeNull();
  });

  it("lights the active split's day up next, and says it", async () => {
    mockFetchNextWorkoutDay.mockResolvedValue({
      plan: {
        splitId: 'split-2',
        splitName: 'Upper/Lower',
        day: { id: 'day-2', name: 'Lower', orderIndex: 2, muscleGroups: [] },
        previousDayName: 'Upper',
      },
      position: 1,
    });
    renderScreen();
    // On the active split's line, so the page fits on one screen.
    expect(await screen.findByTestId('workout-splits-up-next')).toHaveTextContent(
      /Up next: Lower$/,
    );
    expect(screen.getByTestId('workout-splits-active')).toHaveTextContent(
      /Your active split · Up next: Lower/,
    );
    expect(mockFetchNextWorkoutDay).toHaveBeenCalledWith('user-1', 'split-2');
    // The chips are decorative to VoiceOver (the card names the days and the day up next).
    expect(
      screen.getByTestId('workout-splits-active-days-current', { includeHiddenElements: true }),
    ).toHaveTextContent('Lower');
    expect(
      screen.getByRole('button', {
        name: 'Upper/Lower, your active split. Days: Upper, Lower, Upper, Lower. Up next: Lower',
      }),
    ).toBeTruthy();
  });

  it('leaves out the day up next where it cannot be read', async () => {
    mockFetchNextWorkoutDay.mockRejectedValue(new Error('offline'));
    renderScreen();
    await screen.findByTestId('workout-splits-active');
    expect(screen.queryByTestId('workout-splits-up-next')).toBeNull();
    expect(
      screen.queryByTestId('workout-splits-active-days-current', { includeHiddenElements: true }),
    ).toBeNull();
  });

  it("shows every day of the active split, a program's long day names in their short form", async () => {
    mockFetchWorkoutSplits.mockResolvedValue([
      {
        id: 'split-2',
        name: 'Upper / Lower (Chest & Arms Priority)',
        dayCount: 4,
        dayNames: [
          'Upper A – Chest & Triceps',
          'Lower A – Quad Focus',
          'Upper B – Back & Biceps',
          'Lower B – Hamstring Priority',
        ],
      },
    ]);
    mockFetchNextWorkoutDay.mockResolvedValue({
      plan: {
        splitId: 'split-2',
        splitName: 'Upper / Lower (Chest & Arms Priority)',
        day: { id: 'day-3', name: 'Upper B – Back & Biceps', orderIndex: 3, muscleGroups: [] },
        previousDayName: 'Lower A – Quad Focus',
      },
      position: 2,
    });
    renderScreen();
    expect(await screen.findByTestId('workout-splits-up-next')).toHaveTextContent(
      /Up next: Upper B$/,
    );
    const days = within(
      screen.getByTestId('workout-splits-active-days', { includeHiddenElements: true }),
    );
    expect(
      days
        .getAllByText(/^(Upper|Lower) [AB]$/, { includeHiddenElements: true })
        .map((chip) => chip.props.children),
    ).toEqual(['Upper A', 'Lower A', 'Upper B', 'Lower B']);
    expect(
      screen.getByTestId('workout-splits-active-days-current', { includeHiddenElements: true }),
    ).toHaveTextContent('Upper B');
    // VoiceOver hears them whole.
    expect(
      screen.getByRole('button', {
        name: /Days: Upper A – Chest & Triceps, Lower A – Quad Focus, Upper B – Back & Biceps, Lower B – Hamstring Priority\. Up next: Upper B – Back & Biceps$/,
      }),
    ).toBeTruthy();
  });

  it('opens the complete splits on their own days a week', async () => {
    mockFetchMyProfile.mockResolvedValue({ ...baseProfile, workoutFrequencyDays: 4 });
    renderScreen();
    await screen.findByTestId('workout-splits-active');
    expect(screen.getByTestId('workout-splits-days-4').props.accessibilityState).toMatchObject({
      selected: true,
    });
    expect(screen.getByTestId('workout-splits-fits-upper-lower-chest-quad-priority')).toBeTruthy();
    fireEvent.press(screen.getByTestId('workout-splits-fits-all'));
    expect(mockNavigate).toHaveBeenCalledWith('BrowseSplits', { days: 4 });
  });

  it('lists the other splits by their days, never the active one twice', async () => {
    renderScreen();
    await screen.findByTestId('workout-splits-active');

    const rows = within(screen.getByTestId('workout-splits-mine')).getAllByTestId(
      /^workout-splits-split-split-\d$/,
    );
    expect(rows.map((row) => row.props.testID)).toEqual([
      'workout-splits-split-split-1',
      'workout-splits-split-split-3',
    ]);
    // In one sideways row, however many there are, Create Split at its end -- the page fits on one
    // screen (Harbir's call, 2026-12-04).
    expect(
      within(screen.getByTestId('workout-splits-mine'))
        .getAllByTestId(/^workout-splits-(split-split-\d|create)$/)
        .map((card) => card.props.testID),
    ).toEqual([
      'workout-splits-split-split-1',
      'workout-splits-split-split-3',
      'workout-splits-create',
    ]);
    expect(screen.getByTestId('workout-splits-split-split-1')).toHaveTextContent(
      /PPL - Hypertrophy.*Push · Pull · Legs/,
    );
    // Its days' names unread: how many it has.
    expect(screen.getByTestId('workout-splits-split-split-3')).toHaveTextContent(
      /Old Split.*2 days/,
    );
  });

  it('says how many days the active split has where their names were not read', async () => {
    mockFetchWorkoutSplits.mockResolvedValue([{ id: 'split-2', name: 'Upper/Lower', dayCount: 4 }]);
    renderScreen();
    expect(await screen.findByTestId('workout-splits-active')).toHaveTextContent(
      /Upper\/Lower.*Your active split · 4 days/,
    );
    expect(screen.queryByTestId('workout-splits-active-days')).toBeNull();
  });

  it('opens a split on its own page, where it is edited, duplicated or deleted', async () => {
    renderScreen();
    fireEvent.press(await screen.findByTestId('workout-splits-active'));
    expect(mockNavigate).toHaveBeenCalledWith('WorkoutSplitView', { splitId: 'split-2' });

    fireEvent.press(screen.getByTestId('workout-splits-split-split-1'));
    expect(mockNavigate).toHaveBeenCalledWith('WorkoutSplitView', { splitId: 'split-1' });
    // None of that on the list itself.
    expect(screen.queryByText('Duplicate')).toBeNull();
    expect(screen.queryByText('Delete')).toBeNull();
  });

  it('goes to Find My Split, Browse Splits on a days a week, a program and Create Split', async () => {
    renderScreen();
    fireEvent.press(await screen.findByTestId('workout-splits-find-start'));
    expect(mockNavigate).toHaveBeenCalledWith('FindSplit');

    fireEvent.press(screen.getByTestId('workout-splits-fits-all'));
    expect(mockNavigate).toHaveBeenCalledWith('BrowseSplits', { days: 2 });

    // See All follows the days a week picked.
    fireEvent.press(screen.getByTestId('workout-splits-days-3'));
    fireEvent.press(screen.getByTestId('workout-splits-fits-all'));
    expect(mockNavigate).toHaveBeenCalledWith('BrowseSplits', { days: 3 });
    fireEvent.press(screen.getByTestId('workout-splits-days-2'));

    fireEvent.press(screen.getByTestId('workout-splits-fits-push-pull-2-day'));
    expect(mockNavigate).toHaveBeenCalledWith('ProgramDetail', {
      programId: 'push-pull',
      variationId: '2-day',
    });

    fireEvent.press(screen.getByTestId('workout-splits-create'));
    expect(mockNavigate).toHaveBeenCalledWith('WorkoutSplitForm', {});
  });

  it('starts with the ways to a split, and calls the list My Splits, with none active', async () => {
    mockFetchMyProfile.mockResolvedValue({ ...baseProfile, activeWorkoutSplitId: null });
    renderScreen();
    await screen.findByTestId('workout-splits-split-split-2');

    expect(screen.queryByTestId('workout-splits-active')).toBeNull();
    expect(screen.getByTestId('workout-splits-heading-mine')).toHaveTextContent('My Splits');
    expect(
      within(screen.getByTestId('workout-splits-mine')).getAllByTestId(
        /^workout-splits-split-split-\d$/,
      ),
    ).toHaveLength(3);
  });

  it('says there are none yet, keeping Create Split, with no splits', async () => {
    mockFetchWorkoutSplits.mockResolvedValue([]);
    renderScreen();

    expect(await screen.findByTestId('workout-splits-empty')).toHaveTextContent(
      'No splits yet. Find or browse one above, or create your own.',
    );
    expect(screen.getByTestId('workout-splits-create')).toBeTruthy();
    expect(screen.queryByTestId('workout-splits-active')).toBeNull();
  });

  it('has the title and Back on the shared header, and no menu button', async () => {
    renderScreen();
    expect(await screen.findByTestId('workout-splits-header')).toHaveTextContent(/Workout Splits/);
    fireEvent.press(screen.getByTestId('app-header-back'));
    expect(mockGoBack).toHaveBeenCalled();
    expect(screen.queryByTestId('workout-splits-open-menu')).toBeNull();
  });

  it('shows a load error without crashing', async () => {
    mockFetchWorkoutSplits.mockRejectedValue(new Error('network down'));
    renderScreen();

    expect(await screen.findByTestId('workout-splits-error')).toHaveTextContent('network down');
    // Never "No splits yet" for splits that couldn't be read.
    expect(screen.queryByTestId('workout-splits-empty')).toBeNull();
  });
});

// Returning to the page refreshes the list in place, never blanking it with a spinner.
describe('WorkoutSplitsScreen background refresh on focus', () => {
  it('does not show the full-screen loading indicator on a focus-triggered refresh', async () => {
    renderScreen();
    await screen.findByTestId('workout-splits-split-split-1');

    let resolve!: (value: unknown[]) => void;
    const refresh = new Promise<unknown[]>((r) => {
      resolve = r;
    });
    mockFetchWorkoutSplits.mockReturnValue(refresh);

    const calls = navigation.addListener.mock.calls;
    const [, focusCallback] = calls[calls.length - 1];
    act(() => {
      focusCallback();
    });

    expect(screen.queryByTestId('workout-splits-loading')).toBeNull();
    expect(screen.getByTestId('workout-splits-split-split-1')).toBeTruthy();

    await act(async () => {
      resolve([]);
      await refresh;
    });
  });
});
