import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { useAuth } from '../auth/AuthProvider';
import { fetchMyTrophyLifts, saveMyTrophyLifts } from '../social/trophyQueries';
import { expectNoBareText } from '../testUtils/expectNoBareText';
import { ProfileTrophyCaseScreen } from './ProfileTrophyCaseScreen';

jest.mock('../auth/AuthProvider', () => ({ useAuth: jest.fn() }));
jest.mock('../social/trophyQueries', () => ({
  fetchMyTrophyLifts: jest.fn(),
  saveMyTrophyLifts: jest.fn(),
}));
let mockUnit: 'kg' | 'lb' = 'lb';
jest.mock('../progress/useProgressTheme', () => ({
  useProgressTheme: () => ({
    theme: { accent: '#D99A50', onAccent: '#000000', accentBg: '#332211' },
    weightUnit: mockUnit,
  }),
}));

const mockGoBack = jest.fn();
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const navigation: any = { navigate: jest.fn(), goBack: mockGoBack };
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const route: any = { key: 'ProfileTrophyCase', name: 'ProfileTrophyCase' };

function renderScreen() {
  return render(<ProfileTrophyCaseScreen navigation={navigation} route={route} />);
}

beforeEach(() => {
  mockUnit = 'lb';
  (useAuth as jest.Mock).mockReturnValue({ user: { id: 'me' } });
  (fetchMyTrophyLifts as jest.Mock).mockReset().mockResolvedValue([
    { lift: 'bench', weightKg: 142.88 },
    { lift: 'deadlift', weightKg: 226.8 },
  ]);
  (saveMyTrophyLifts as jest.Mock).mockReset().mockResolvedValue(undefined);
});

describe('ProfileTrophyCaseScreen', () => {
  it('opens on what you typed before, in your unit, with the case as your profile shows it', async () => {
    renderScreen();

    expect(await screen.findByTestId('profile-trophy-case-bench')).toBeTruthy();
    expect(fetchMyTrophyLifts).toHaveBeenCalledWith('me');
    expect(screen.getByTestId('profile-trophy-case-squat').props.value).toBe('');
    expect(screen.getByTestId('profile-trophy-case-bench').props.value).toBe('315');
    expect(screen.getByTestId('profile-trophy-case-deadlift').props.value).toBe('500');
    expect(screen.getByTestId('profile-trophy-case-preview-bench')).toHaveTextContent(/315.*lb/);
    expect(screen.queryByTestId('profile-trophy-case-preview-squat')).toBeNull();
    expectNoBareText();
  });

  it('saves what you type in kilograms, an emptied lift coming off', async () => {
    renderScreen();
    const squat = await screen.findByTestId('profile-trophy-case-squat');
    fireEvent.changeText(squat, '405');
    fireEvent.changeText(screen.getByTestId('profile-trophy-case-deadlift'), '');
    // The case above follows what's typed.
    expect(screen.getByTestId('profile-trophy-case-preview-squat')).toHaveTextContent(/405/);
    expect(screen.queryByTestId('profile-trophy-case-preview-deadlift')).toBeNull();

    await act(async () => {
      fireEvent.press(screen.getByTestId('profile-trophy-case-save'));
    });

    expect(saveMyTrophyLifts).toHaveBeenCalledWith(
      'me',
      { squat: 183.7, bench: 142.88, deadlift: null },
      // Never placed: each kept where it shows -- by weight until one's moved.
      { squat: 1, bench: 2, deadlift: null },
    );
    expect(await screen.findByText('Saved')).toBeTruthy();
    // It stays on the page, as Edit Profile does.
    expect(mockGoBack).not.toHaveBeenCalled();
  });

  it('puts each lift where you choose, never by weight -- the lift there swapping places', async () => {
    mockUnit = 'kg';
    (fetchMyTrophyLifts as jest.Mock).mockResolvedValue([
      { lift: 'squat', weightKg: 180, place: null },
      { lift: 'bench', weightKg: 140, place: null },
      { lift: 'deadlift', weightKg: 220, place: null },
    ]);
    renderScreen();
    // By weight until moved: the deadlift in the middle, the squat left, the bench right.
    expect(await screen.findByTestId('profile-trophy-case-bench-place')).toBeTruthy();
    expect(
      screen.getByTestId('profile-trophy-case-bench-place-3').props.accessibilityState,
    ).toMatchObject({ selected: true });

    // The bench to the middle: the deadlift takes the right, where the bench was.
    fireEvent.press(screen.getByTestId('profile-trophy-case-bench-place-1'));
    expect(
      screen.getByTestId('profile-trophy-case-deadlift-place-3').props.accessibilityState,
    ).toMatchObject({ selected: true });
    // The case above follows: the bench on the top step.
    expect(
      screen.getByTestId('profile-trophy-case-preview-bench').props.accessibilityLabel,
    ).toMatch(/first place/);

    await act(async () => {
      fireEvent.press(screen.getByTestId('profile-trophy-case-save'));
    });
    expect(saveMyTrophyLifts).toHaveBeenCalledWith(
      'me',
      { squat: 180, bench: 140, deadlift: 220 },
      { squat: 2, bench: 1, deadlift: 3 },
    );
  });

  it('places just one or two, wherever they go', async () => {
    (fetchMyTrophyLifts as jest.Mock).mockResolvedValue([
      { lift: 'squat', weightKg: 180, place: 3 },
    ]);
    renderScreen();
    expect(
      (await screen.findByTestId('profile-trophy-case-squat-place-3')).props.accessibilityState,
    ).toMatchObject({ selected: true });
    // A lift with nothing typed has nowhere to stand.
    expect(screen.queryByTestId('profile-trophy-case-bench-place')).toBeNull();
    expect(
      screen.getByTestId('profile-trophy-case-preview-squat').props.accessibilityLabel,
    ).toMatch(/third place/);
  });

  it("says what's wrong with a weight, and won't save until it's right", async () => {
    mockUnit = 'kg';
    renderScreen();
    const squat = await screen.findByTestId('profile-trophy-case-squat');
    fireEvent.changeText(squat, '900');

    expect(screen.getByTestId('profile-trophy-case-squat-error')).toHaveTextContent(
      'Enter 700 kg or less.',
    );
    expect(screen.getByTestId('profile-trophy-case-save')).toBeDisabled();
    fireEvent.press(screen.getByTestId('profile-trophy-case-save'));
    expect(saveMyTrophyLifts).not.toHaveBeenCalled();
  });

  it("says so when it can't be read, and reads it again on Try Again", async () => {
    (fetchMyTrophyLifts as jest.Mock).mockRejectedValueOnce(new Error('Network request failed'));
    renderScreen();

    expect(await screen.findByTestId('profile-trophy-case-error')).toBeTruthy();
    fireEvent.press(screen.getByTestId('profile-trophy-case-error-retry'));
    expect(await screen.findByTestId('profile-trophy-case-bench')).toBeTruthy();
  });

  it("says so when it can't be saved, keeping what's typed", async () => {
    (saveMyTrophyLifts as jest.Mock).mockRejectedValueOnce(new Error('Network request failed'));
    renderScreen();
    const squat = await screen.findByTestId('profile-trophy-case-squat');
    fireEvent.changeText(squat, '405');

    await act(async () => {
      fireEvent.press(screen.getByTestId('profile-trophy-case-save'));
    });

    await waitFor(() =>
      expect(screen.getByTestId('profile-trophy-case-save-error')).toHaveTextContent(
        'Network request failed',
      ),
    );
    expect(screen.getByDisplayValue('405')).toBeTruthy();
  });
});
