import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { useAuth } from '../auth/AuthProvider';
import { updateMyProfile } from '../lib/api';
import { ProfileProvider } from '../profile/ProfileProvider';
import { fetchMyProfile } from '../profile/profileQueries';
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

const mockUseAuth = useAuth as jest.Mock;
const mockFetchMyProfile = fetchMyProfile as jest.Mock;
const mockFetchWorkoutSplits = fetchWorkoutSplits as jest.Mock;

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
    { id: 'split-1', name: 'PPL - Hypertrophy', dayCount: 3 },
    { id: 'split-2', name: 'Upper/Lower', dayCount: 4 },
  ]);
  mockNavigate.mockClear();
  mockGoBack.mockClear();
});

// Simplified (Harbir's call, 2026-12-04): Find Your Split, their splits as rows, Create Split and
// Browse All Splits -- no tabs, no cards of actions, no ready-made splits on the page.
describe('WorkoutSplitsScreen', () => {
  it('reads top to bottom: Find Your Split, My Splits, then Browse All Splits -- no tabs', async () => {
    renderScreen();
    await screen.findByTestId('workout-splits-split-split-1');

    expect(screen.getByTestId('workout-splits-find')).toHaveTextContent(
      /Find Your Split.*Answer 4 quick questions and Progresso recommends a split for you\..*Find My Split/,
    );
    expect(screen.getByTestId('workout-splits-heading-mine')).toHaveTextContent('My Splits');
    expect(screen.getByTestId('workout-splits-browse-all')).toHaveTextContent(
      /Browse All Splits.*Programs and ready-made splits/,
    );
    expect(screen.queryByTestId('workout-splits-tabs')).toBeNull();
    expect(screen.queryByTestId('workout-splits-presets')).toBeNull();
  });

  it('lists the active split first, marked Active, each with how many days it has', async () => {
    renderScreen();
    const active = await screen.findByTestId('workout-splits-split-split-2');
    expect(active).toHaveTextContent(/Upper\/Lower.*4 days.*Active/);
    expect(screen.getByTestId('workout-splits-split-split-1')).toHaveTextContent(
      /PPL - Hypertrophy.*3 days/,
    );
    expect(screen.getByTestId('workout-splits-split-split-1')).not.toHaveTextContent(/Active/);

    const rows = within(screen.getByTestId('workout-splits-mine')).getAllByTestId(
      /^workout-splits-split-split-\d$/,
    );
    expect(rows.map((row) => row.props.testID)).toEqual([
      'workout-splits-split-split-2',
      'workout-splits-split-split-1',
    ]);
    expect(
      screen.getByRole('button', { name: /Upper\/Lower, 4 days, your active split/ }),
    ).toBeTruthy();
  });

  it('opens a split on its own page, where it is edited, duplicated or deleted', async () => {
    renderScreen();
    fireEvent.press(await screen.findByTestId('workout-splits-split-split-1'));

    expect(mockNavigate).toHaveBeenCalledWith('WorkoutSplitView', { splitId: 'split-1' });
    // None of that on the list itself.
    expect(screen.queryByText('Duplicate')).toBeNull();
    expect(screen.queryByText('Delete')).toBeNull();
  });

  it('goes to Find My Split, Create Split and Browse All Splits', async () => {
    renderScreen();
    fireEvent.press(await screen.findByTestId('workout-splits-find-start'));
    expect(mockNavigate).toHaveBeenCalledWith('FindSplit');

    fireEvent.press(screen.getByTestId('workout-splits-create'));
    expect(mockNavigate).toHaveBeenCalledWith('WorkoutSplitForm', {});

    fireEvent.press(screen.getByTestId('workout-splits-browse-all'));
    expect(mockNavigate).toHaveBeenCalledWith('BrowseSplits');
  });

  it('says there are none yet, keeping Create Split, with no splits', async () => {
    mockFetchWorkoutSplits.mockResolvedValue([]);
    renderScreen();

    expect(await screen.findByTestId('workout-splits-empty')).toHaveTextContent(
      'No splits yet. Find one above, or create your own.',
    );
    expect(screen.getByTestId('workout-splits-create')).toBeTruthy();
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
