import { GOOD_LIFT_HOLD_MS, GOOD_LIFT_STAGGER_MS } from '../onboarding/GoodLift';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { useAuth } from '../auth/AuthProvider';
import { useNutritionGoals } from '../nutrition/NutritionGoalsProvider';
import { useProfile } from '../profile/ProfileProvider';
import { useAvatarPhoto } from '../profile/useAvatarPhoto';
import { WelcomeScreen } from './WelcomeScreen';

jest.mock('../auth/AuthProvider', () => ({ useAuth: jest.fn() }));
jest.mock('../profile/ProfileProvider', () => ({ useProfile: jest.fn() }));
jest.mock('../nutrition/NutritionGoalsProvider', () => ({ useNutritionGoals: jest.fn() }));
jest.mock('../profile/useAvatarPhoto', () => ({ useAvatarPhoto: jest.fn() }));
const mockRefetchAllTimeStats = jest.fn(async () => true);
jest.mock('../progress/AllTimeStatsProvider', () => ({
  useAllTimeStats: () => ({ refetch: mockRefetchAllTimeStats }),
}));
const mockInvalidateExerciseCache = jest.fn();
jest.mock('../exercises/exerciseQueries', () => ({
  invalidateExerciseCache: (userId: string) => mockInvalidateExerciseCache(userId),
}));
const mockSearchUsers = jest.fn();
const mockSendFollowRequest = jest.fn();
jest.mock('../lib/api', () => ({
  ...jest.requireActual('../lib/api'),
  searchUsers: (...args: unknown[]) => mockSearchUsers(...args),
  sendFollowRequest: (...args: unknown[]) => mockSendFollowRequest(...args),
}));
// Health: what they said they use in onboarding, and connecting Apple Health.
let mockHealthSetup: Record<string, boolean> | null = null;
jest.mock('../health/data/useHealthSetup', () => ({
  useHealthSetup: () => ({ loaded: true, setup: mockHealthSetup, error: null }),
}));
const mockConnectAppleHealth = jest.fn();
jest.mock('../health/sync/appleHealthSyncStore', () => ({
  connectAppleHealth: () => mockConnectAppleHealth(),
}));
const mockConnectOura = jest.fn();
let mockOuraError: string | null = null;
jest.mock('../health/oura/ouraStore', () => ({
  connectOura: () => mockConnectOura(),
  ouraState: () => ({ error: mockOuraError }),
}));
const mockAskForIPhoneHealth = jest.fn();
jest.mock('../health/iphone/iphoneHealthRead', () => ({
  askForIPhoneHealth: () => mockAskForIPhoneHealth(),
}));
// The contacts part has its own tests (FindPeopleScreen's Suggested).
jest.mock('../social/ContactSuggestions', () => {
  const { Text } = jest.requireActual('react-native');
  return { ContactSuggestions: () => <Text testID="contact-suggestions">Contacts</Text> };
});

const refetchProfile = jest.fn();
const refetchGoals = jest.fn();
const choosePhoto = jest.fn();
let avatarUrl: string | null = null;

beforeEach(() => {
  avatarUrl = null;
  mockHealthSetup = null;
  mockOuraError = null;
  mockConnectOura.mockReset();
  mockConnectAppleHealth.mockReset().mockResolvedValue(true);
  mockAskForIPhoneHealth.mockReset().mockResolvedValue(undefined);
  refetchProfile.mockReset().mockResolvedValue(true);
  refetchGoals.mockReset().mockResolvedValue(true);
  choosePhoto.mockReset().mockResolvedValue(undefined);
  jest
    .mocked(useAuth)
    .mockReturnValue({ user: { id: 'user-1' }, session: { access_token: 'token-1' } } as never);
  mockSearchUsers.mockReset().mockResolvedValue([]);
  mockSendFollowRequest.mockReset().mockResolvedValue({ status: 'pending' });
  jest.mocked(useProfile).mockImplementation(
    () =>
      ({
        profile: { displayName: 'Harbir', username: 'harbir', avatarUrl },
        refetch: refetchProfile,
      }) as never,
  );
  jest.mocked(useNutritionGoals).mockReturnValue({ refetch: refetchGoals } as never);
  jest
    .mocked(useAvatarPhoto)
    .mockImplementation(() => ({ choosePhoto, saving: false, error: null }) as never);
});

describe('WelcomeScreen', () => {
  it('reads the profile, daily targets and history again, so the app opens on what onboarding saved', async () => {
    mockRefetchAllTimeStats.mockClear();
    mockInvalidateExerciseCache.mockClear();
    render(<WelcomeScreen onDone={jest.fn()} />);
    await act(async () => {});

    expect(refetchProfile).toHaveBeenCalledTimes(1);
    expect(refetchGoals).toHaveBeenCalledTimes(1);
    // A trainer's history claimed with their code moved after the account's first, empty read.
    expect(mockRefetchAllTimeStats).toHaveBeenCalledTimes(1);
    expect(mockInvalidateExerciseCache).toHaveBeenCalledWith('user-1');
  });

  it('rings the photo with a ring that draws in, as a profile does', () => {
    render(<WelcomeScreen onDone={jest.fn()} />);
    expect(screen.getByTestId('welcome-photo-ring')).toBeTruthy();
  });

  it('offers a profile photo first, which can wait', async () => {
    const onDone = jest.fn();
    render(<WelcomeScreen onDone={onDone} />);

    expect(screen.getByTestId('welcome-photo')).toBeTruthy();
    fireEvent.press(screen.getByTestId('welcome-photo-choose'));
    expect(choosePhoto).toHaveBeenCalledTimes(1);

    fireEvent.press(screen.getByTestId('welcome-photo-skip'));
    expect(screen.getByTestId('welcome-friends')).toBeTruthy();
    expect(onDone).not.toHaveBeenCalled();
  });

  it('moves on with Continue once a photo is chosen', () => {
    avatarUrl = 'https://example.test/me.jpg';
    render(<WelcomeScreen onDone={jest.fn()} />);

    expect(screen.queryByTestId('welcome-photo-skip')).toBeNull();
    fireEvent.press(screen.getByTestId('welcome-photo-continue'));
    expect(screen.getByTestId('welcome-friends')).toBeTruthy();
  });

  it('then the people in their contacts on Progresso, and Done opens the app', () => {
    const onDone = jest.fn();
    render(<WelcomeScreen onDone={onDone} />);
    fireEvent.press(screen.getByTestId('welcome-photo-skip'));

    expect(screen.getByTestId('contact-suggestions')).toBeTruthy();
    fireEvent.press(screen.getByTestId('welcome-done'));
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('finds friends by name or username too, each to follow -- the contacts again once cleared', async () => {
    mockSearchUsers.mockResolvedValue([
      {
        user: { id: 'user-2', username: 'sam', displayName: 'Sam Lee', avatarUrl: null },
        status: 'none',
      },
    ]);
    render(<WelcomeScreen onDone={jest.fn()} />);
    fireEvent.press(screen.getByTestId('welcome-photo-skip'));

    fireEvent.changeText(screen.getByTestId('welcome-friends-search'), 'sam');
    expect(screen.queryByTestId('contact-suggestions')).toBeNull();
    expect(await screen.findByTestId('welcome-friends-result-user-2')).toHaveTextContent(/Sam Lee/);
    expect(mockSearchUsers).toHaveBeenCalledWith('token-1', 'sam');

    fireEvent.press(screen.getByTestId('welcome-friends-result-user-2-follow'));
    await waitFor(() => expect(mockSendFollowRequest).toHaveBeenCalledWith('token-1', 'user-2'));

    // No one by that name: it says so.
    mockSearchUsers.mockResolvedValue([]);
    fireEvent.changeText(screen.getByTestId('welcome-friends-search'), 'zzz');
    expect(await screen.findByTestId('welcome-friends-search-empty')).toHaveTextContent(
      /No one found/,
    );

    fireEvent.changeText(screen.getByTestId('welcome-friends-search'), '');
    expect(screen.getByTestId('contact-suggestions')).toBeTruthy();
  });

  it('then Connect Apple Health for a watch they said they use -- syncing it, or Not Now', async () => {
    mockHealthSetup = { iphone: true, appleWatch: true, oura: false, otherWatch: false };
    const onDone = jest.fn();
    render(<WelcomeScreen onDone={onDone} />);
    fireEvent.press(screen.getByTestId('welcome-photo-skip'));
    fireEvent.press(screen.getByTestId('welcome-done'));

    expect(screen.getByTestId('welcome-health')).toBeTruthy();
    expect(screen.getByText(/sleep, heart and activity/)).toBeTruthy();
    fireEvent.press(screen.getByTestId('welcome-health-connect'));
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(mockConnectAppleHealth).toHaveBeenCalled();
    expect(mockAskForIPhoneHealth).not.toHaveBeenCalled();
  });

  it('asks Apple Health on the phone for just an iPhone, and says so when it can’t connect', async () => {
    mockHealthSetup = { iphone: true, appleWatch: false, oura: false, otherWatch: false };
    mockAskForIPhoneHealth.mockRejectedValue(new Error('No'));
    const onDone = jest.fn();
    render(<WelcomeScreen onDone={onDone} />);
    fireEvent.press(screen.getByTestId('welcome-photo-skip'));
    fireEvent.press(screen.getByTestId('welcome-done'));

    expect(screen.getByText(/never stored/)).toBeTruthy();
    fireEvent.press(screen.getByTestId('welcome-health-connect'));
    expect(await screen.findByTestId('welcome-health-error')).toHaveTextContent(/later in Health/);
    expect(onDone).not.toHaveBeenCalled();
    fireEvent.press(screen.getByTestId('welcome-health-skip'));
    expect(onDone).toHaveBeenCalled();
  });

  it('connects an Oura Ring through Oura’s own sign-in where a ring is all they use', async () => {
    mockHealthSetup = { iphone: false, appleWatch: false, oura: true, otherWatch: false };
    mockConnectOura.mockResolvedValue(true);
    const onDone = jest.fn();
    render(<WelcomeScreen onDone={onDone} />);
    fireEvent.press(screen.getByTestId('welcome-photo-skip'));
    fireEvent.press(screen.getByTestId('welcome-done'));

    expect(screen.getByText(/sign in to Oura and choose what to share/)).toBeTruthy();
    expect(screen.getByTestId('welcome-health-connect')).toHaveTextContent('Connect Oura');
    fireEvent.press(screen.getByTestId('welcome-health-connect'));
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(mockConnectOura).toHaveBeenCalled();
    expect(mockConnectAppleHealth).not.toHaveBeenCalled();
    expect(mockAskForIPhoneHealth).not.toHaveBeenCalled();
  });

  it('stays put, quietly, when they back out of Oura’s sign-in -- and says so when it fails', async () => {
    mockHealthSetup = { iphone: false, appleWatch: false, oura: true, otherWatch: false };
    mockConnectOura.mockResolvedValue(false);
    const onDone = jest.fn();
    render(<WelcomeScreen onDone={onDone} />);
    fireEvent.press(screen.getByTestId('welcome-photo-skip'));
    fireEvent.press(screen.getByTestId('welcome-done'));

    fireEvent.press(screen.getByTestId('welcome-health-connect'));
    await waitFor(() => expect(mockConnectOura).toHaveBeenCalledTimes(1));
    expect(screen.queryByTestId('welcome-health-error')).toBeNull();
    mockOuraError = 'Oura couldn’t be reached';
    fireEvent.press(screen.getByTestId('welcome-health-connect'));
    expect(await screen.findByTestId('welcome-health-error')).toHaveTextContent(/later in Health/);
    expect(onDone).not.toHaveBeenCalled();
  });

  it('opens on the good lift for a new account, then the photo', () => {
    jest.useFakeTimers();
    try {
      render(<WelcomeScreen goodLift onDone={jest.fn()} />);
      expect(screen.getByTestId('good-lift-title')).toHaveTextContent('Good lift.');
      expect(screen.queryByTestId('welcome-photo')).toBeNull();

      act(() => jest.advanceTimersByTime(GOOD_LIFT_STAGGER_MS * 2 + GOOD_LIFT_HOLD_MS));
      expect(screen.getByTestId('welcome-photo')).toBeTruthy();
    } finally {
      jest.useRealTimers();
    }
  });
});
