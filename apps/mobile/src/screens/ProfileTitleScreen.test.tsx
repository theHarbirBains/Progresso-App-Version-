import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import type { AchievementDefinition } from '../achievements/achievementQueries';
import { AchievementsContext, type AchievementsValue } from '../achievements/achievementsContext';
import { useAuth } from '../auth/AuthProvider';
import { useProfile } from '../profile/ProfileProvider';
import { fetchMyProfileTitle } from '../social/profileTitle';
import { expectNoBareText } from '../testUtils/expectNoBareText';
import { ProfileTitleScreen } from './ProfileTitleScreen';

jest.mock('../auth/AuthProvider', () => ({ useAuth: jest.fn() }));
jest.mock('../profile/ProfileProvider', () => ({ useProfile: jest.fn() }));
jest.mock('../lib/supabase', () => ({ supabase: {} }));
jest.mock('../social/profileTitle', () => ({
  ...jest.requireActual('../social/profileTitle'),
  fetchMyProfileTitle: jest.fn(),
}));
jest.mock('../progress/useProgressTheme', () => ({
  useProgressTheme: () => ({
    theme: { accent: '#D99A50', onAccent: '#000000', accentBg: '#332211' },
    weightUnit: 'lb',
  }),
}));

const definition = (
  id: string,
  title: string,
  visibility: 'public' | 'private' = 'public',
): AchievementDefinition =>
  ({
    id,
    category: visibility === 'private' ? 'nutrition' : 'workouts',
    kind: 'single',
    title,
    description: `${title}, earned`,
    icon: 'award',
    visibility,
    levels: [],
  }) as unknown as AchievementDefinition;

const definitions = [
  definition('first-steps', 'First Steps'),
  definition('record-breaker', 'Record Breaker'),
  definition('first-bite', 'First Bite', 'private'),
  definition('iron-regular', 'Iron Regular'),
];
const award = (achievementId: string) => ({
  achievementId,
  level: 1,
  ap: 25,
  awardedAt: '2026-11-01T10:00:00Z',
});

const updateProfile = jest.fn();
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const navigation: any = { navigate: jest.fn(), goBack: jest.fn() };
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const route: any = { key: 'ProfileTitle', name: 'ProfileTitle' };

function renderScreen(
  awards = [award('first-steps'), award('record-breaker'), award('first-bite')],
) {
  const value: AchievementsValue = {
    definitions,
    awards,
    progress: [],
    points: 75,
    peakPoints: 75,
    loading: false,
    error: null,
    evaluate: async () => undefined,
    unlocks: [],
    dismissUnlock: jest.fn(),
  };
  return render(
    <AchievementsContext.Provider value={value}>
      <ProfileTitleScreen navigation={navigation} route={route} />
    </AchievementsContext.Provider>,
  );
}

beforeEach(() => {
  (useAuth as jest.Mock).mockReturnValue({ user: { id: 'me' } });
  updateProfile.mockReset().mockResolvedValue({});
  (useProfile as jest.Mock).mockReturnValue({ updateProfile });
  (fetchMyProfileTitle as jest.Mock).mockReset().mockResolvedValue('first-steps');
});

describe('ProfileTitleScreen', () => {
  it("offers None and every public achievement you've earned, yours ticked", async () => {
    renderScreen();

    expect(await screen.findByTestId('profile-title-first-steps')).toBeTruthy();
    expect(fetchMyProfileTitle).toHaveBeenCalledWith('me');
    expect(screen.getByTestId('profile-title-none')).toBeTruthy();
    expect(screen.getByTestId('profile-title-record-breaker')).toBeTruthy();
    // Never one not earned, nor a nutrition one -- only ever yours to see.
    expect(screen.queryByTestId('profile-title-iron-regular')).toBeNull();
    expect(screen.queryByTestId('profile-title-first-bite')).toBeNull();
    expect(screen.getByLabelText('First Steps, selected')).toBeTruthy();
    expect(screen.getByLabelText('None')).toBeTruthy();
    expectNoBareText();
  });

  it('saves a title as it is tapped, and None as no title', async () => {
    renderScreen();
    fireEvent.press(await screen.findByTestId('profile-title-record-breaker'));

    expect(updateProfile).toHaveBeenCalledWith({ profileTitle: 'record-breaker' });
    await waitFor(() => expect(screen.getByLabelText('Record Breaker, selected')).toBeTruthy());

    fireEvent.press(screen.getByTestId('profile-title-none'));
    expect(updateProfile).toHaveBeenLastCalledWith({ profileTitle: null });
    await waitFor(() => expect(screen.getByLabelText('None, selected')).toBeTruthy());
  });

  it("goes back to what it was, and says so, when it can't be saved", async () => {
    updateProfile.mockRejectedValue(new Error("A title is an achievement you've earned"));
    renderScreen();
    fireEvent.press(await screen.findByTestId('profile-title-record-breaker'));

    expect(await screen.findByTestId('profile-title-save-error')).toHaveTextContent(
      "A title is an achievement you've earned",
    );
    expect(screen.getByLabelText('First Steps, selected')).toBeTruthy();
  });

  it('says how to get one with nothing earned yet', async () => {
    (fetchMyProfileTitle as jest.Mock).mockResolvedValue(null);
    renderScreen([]);

    expect(await screen.findByTestId('profile-title-empty')).toBeTruthy();
    expect(screen.getByLabelText('None, selected')).toBeTruthy();
  });

  it("offers Retry when your title can't be read", async () => {
    (fetchMyProfileTitle as jest.Mock).mockRejectedValueOnce(new Error('Offline'));
    renderScreen();

    fireEvent.press(await screen.findByTestId('profile-title-error-retry'));
    expect(await screen.findByTestId('profile-title-first-steps')).toBeTruthy();
  });
});
