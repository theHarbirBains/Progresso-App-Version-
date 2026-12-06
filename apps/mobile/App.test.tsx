import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import App from './App';
import { fetchMyProfile } from './src/profile/profileQueries';
import { fetchWorkoutHistory } from './src/workouts/workoutQueries';
import { STEP_ORDER } from './src/onboarding/onboardingDraft';
import { resetWelcomeStageForTests, setWelcomeStage } from './src/onboarding/welcomeStage';

interface MockAuthHandles {
  signInWithPassword: jest.Mock;
  signUp: jest.Mock;
  signOut: jest.Mock;
  resetPasswordForEmail: jest.Mock;
  updateUser: jest.Mock;
  signInWithOAuth: jest.Mock;
  triggerUrl: (url: string) => void;
  /** The app opens with a session already kept (a returning user). */
  startSignedIn: () => void;
  reset: () => void;
}

// No native SDK involved in tests: wrapApp is the identity function, and
// setUser/clearUser calls are asserted directly instead of going through
// the real @sentry/react-native module.
// Google and Apple are off for now (auth/socialSignIn.ts); the OAuth tests here turn them on.
// "Let's get you started!" opens straight onto onboarding's first question here.
jest.mock('./src/onboarding/GetStartedIntro', () => {
  const { useEffect } = jest.requireActual('react');
  return {
    GetStartedIntro: ({ onReveal, onFinish }: { onReveal: () => void; onFinish: () => void }) => {
      useEffect(() => {
        onReveal();
        onFinish();
        // Once, as it opens -- like the real one.
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, []);
      return null;
    },
  };
});

jest.mock('./src/auth/socialSignIn', () => ({ socialSignInEnabled: () => true }));

jest.mock('./src/lib/sentry', () => ({
  initSentry: jest.fn(),
  wrapApp: (component: unknown) => component,
  setSentryUser: jest.fn(),
  clearSentryUser: jest.fn(),
  recordQuietFailure: jest.fn(),
}));

// AccountSettingsScreen's own profile fetch/save is covered by its own
// dedicated test file — mocked here purely so the sign-in/sign-out flow
// tests don't depend on it. onboardingCompletedAt is set (non-null) so
// these established test users land straight on Dashboard, matching a real
// pre-existing account that finished onboarding before this feature
// existed; the fresh-signup path (which DOES need onboarding) is covered
// separately below and in OnboardingScreen.test.tsx.
jest.mock('./src/lib/api', () => ({
  updateMyProfile: jest.fn(),
  // Your follower and following counts, on the You tab.
  getPersonProfile: jest.fn().mockResolvedValue({ followerCount: 4, followingCount: 2 }),
}));

jest.mock('./src/profile/profileQueries', () => ({
  fetchMyProfile: jest.fn().mockResolvedValue({
    id: 'user-1',
    displayName: null,
    username: null,
    weightUnit: 'kg',
    onboardingCompletedAt: '2020-01-01T00:00:00.000Z',
    pushNotificationsOptIn: false,
    phoneNumber: '+16045551234',
  }),
}));

// FeedScreen is now the post-sign-in landing screen. Its own data
// behavior is covered by feedQueries.test.ts -- mocked here purely so
// the auth-flow tests aren't exercising (or failing on) direct Supabase
// reads that have nothing to do with authentication.
jest.mock('./src/workouts/workoutQueries', () => ({
  fetchActiveWorkout: jest.fn().mockResolvedValue(null),
  fetchWorkoutsForDateRange: jest.fn().mockResolvedValue([]),
  fetchWorkoutHistory: jest.fn().mockResolvedValue({ rows: [], hasMore: false }),
}));
jest.mock('./src/workouts/prSummaryQueries', () => ({
  fetchAllRepPRs: jest.fn().mockResolvedValue([]),
  fetchAllOneRepMaxes: jest.fn().mockResolvedValue([]),
}));
jest.mock('./src/progress/progressStatsQueries', () => ({
  fetchAllCompletedWorkouts: jest.fn().mockResolvedValue([]),
}));
jest.mock('./src/workouts/allExerciseHistoryQueries', () => ({
  fetchAllExerciseHistory: jest.fn().mockResolvedValue([]),
}));
jest.mock('./src/nutrition/foodLogQueries', () => ({
  fetchTodaysFoodLogs: jest.fn().mockResolvedValue([]),
  fetchWeeklyFoodLogs: jest.fn().mockResolvedValue([]),
  fetchFoodLogsForMonth: jest.fn().mockResolvedValue([]),
  fetchFoodLogsForDay: jest.fn().mockResolvedValue([]),
  fetchFoodLogsForRange: jest.fn().mockResolvedValue([]),
  fetchIntakeForRange: jest.fn().mockResolvedValue([]),
}));
jest.mock('./src/nutrition/nutritionGoalQueries', () => ({
  fetchNutritionGoals: jest.fn().mockResolvedValue({
    calories: null,
    proteinG: null,
    carbsG: null,
    fatG: null,
  }),
}));

// ShareWorkoutScreen's native capture/share/save modules have no jest-expo
// auto-mock and are irrelevant to the auth-flow tests below -- mocked here
// purely so importing App.tsx (which statically imports every screen for
// the navigator) doesn't attempt to load real native modules. Their actual
// behavior is covered by ShareWorkoutScreen.test.tsx.
jest.mock('react-native-view-shot', () => ({
  captureRef: jest.fn(),
}));
jest.mock('expo-sharing', () => ({
  isAvailableAsync: jest.fn(),
  shareAsync: jest.fn(),
}));
jest.mock('expo-media-library', () => ({
  getPermissionsAsync: jest.fn(),
  requestPermissionsAsync: jest.fn(),
  saveToLibraryAsync: jest.fn(),
}));

jest.mock('expo-linking', () => ({
  getInitialURL: jest.fn().mockResolvedValue(null),
  addEventListener: jest.fn().mockReturnValue({ remove: jest.fn() }),
  createURL: jest.fn((path: string) => `progresso://${path}`),
}));

// oauth.ts calls maybeCompleteAuthSession() at module load time, so this
// must be mocked before anything imports it (transitively, via
// AuthProvider) or every test in this file fails at import time.
jest.mock('expo-web-browser', () => ({
  maybeCompleteAuthSession: jest.fn(),
  openAuthSessionAsync: jest.fn().mockResolvedValue({
    type: 'success',
    url: 'progresso://auth-callback#access_token=a&refresh_token=b',
  }),
}));

// babel-plugin-jest-hoist's out-of-scope check for jest.mock() factories
// misfires on TS `type`/`interface` declarations placed inside the factory
// (even local ones), so this stays untyped/`any` rather than referencing a
// named type. Typed access happens afterwards, through jest.requireMock().
/* eslint-disable @typescript-eslint/no-explicit-any */
jest.mock('./src/lib/supabase', () => {
  let currentSession: any = null;
  let authChangeCallback: any;

  const mockSignInWithPassword = jest.fn(async ({ email, password }: any) => {
    if (password === 'wrong-password') {
      return {
        data: { session: null, user: null },
        error: { message: 'Invalid login credentials' },
      };
    }
    currentSession = { user: { id: 'user-1', email }, access_token: 'access-token-1' };
    if (authChangeCallback) authChangeCallback('SIGNED_IN', currentSession);
    return { data: { session: currentSession, user: currentSession.user }, error: null };
  });

  const mockSignUp = jest.fn(async ({ email }: any) => {
    // Simulates a project that requires email confirmation: no session yet.
    return { data: { session: null, user: { id: 'user-2', email } }, error: null };
  });

  const mockSignOut = jest.fn(async () => {
    currentSession = null;
    if (authChangeCallback) authChangeCallback('SIGNED_OUT', null);
    return { error: null };
  });

  const mockResetPasswordForEmail = jest.fn(async (email: string) => {
    if (email === 'errors@example.com') {
      return { data: null, error: { message: 'Something went wrong' } };
    }
    return { data: {}, error: null };
  });

  const mockUpdateUser = jest.fn(async ({ password }: { password: string }) => {
    if (password === 'rejected-password') {
      return { data: null, error: { message: 'Password is too weak' } };
    }
    return { data: { user: currentSession?.user }, error: null };
  });

  const mockSignInWithOAuth = jest.fn(async () => ({
    data: { url: 'https://provider.example.com/authorize', provider: 'google' },
    error: null,
  }));

  const mockSetSession = jest.fn(async ({ access_token }: { access_token: string }) => {
    currentSession = { user: { id: 'oauth-user', email: 'oauth@example.com' }, access_token };
    if (authChangeCallback) authChangeCallback('SIGNED_IN', currentSession);
    return { data: { session: currentSession }, error: null };
  });

  const handles = {
    signInWithPassword: mockSignInWithPassword,
    signUp: mockSignUp,
    signOut: mockSignOut,
    resetPasswordForEmail: mockResetPasswordForEmail,
    updateUser: mockUpdateUser,
    signInWithOAuth: mockSignInWithOAuth,
    triggerUrl: (url: string) => {
      authChangeCallback?.('PASSWORD_RECOVERY', currentSession);
      void url;
    },
    startSignedIn: () => {
      currentSession = {
        user: { id: 'user-1', email: 'athlete@example.com' },
        access_token: 'access-token-1',
      };
    },
    reset: () => {
      currentSession = null;
      authChangeCallback = undefined;
      mockSignInWithPassword.mockClear();
      mockSignUp.mockClear();
      mockSignOut.mockClear();
      mockResetPasswordForEmail.mockClear();
      mockUpdateUser.mockClear();
      mockSignInWithOAuth.mockClear();
      mockSetSession.mockClear();
    },
  };

  return {
    supabase: {
      auth: {
        getSession: async () => ({ data: { session: currentSession } }),
        onAuthStateChange: (callback: any) => {
          authChangeCallback = callback;
          return { data: { subscription: { unsubscribe: jest.fn() } } };
        },
        signInWithPassword: mockSignInWithPassword,
        signUp: mockSignUp,
        signOut: mockSignOut,
        resetPasswordForEmail: mockResetPasswordForEmail,
        updateUser: mockUpdateUser,
        signInWithOAuth: mockSignInWithOAuth,
        setSession: mockSetSession,
      },
    },
    __mockAuth: handles,
  };
});
/* eslint-enable @typescript-eslint/no-explicit-any */

const { __mockAuth: mockAuth } = jest.requireMock('./src/lib/supabase') as {
  __mockAuth: MockAuthHandles;
};
const mockSentry = jest.requireMock('./src/lib/sentry') as {
  setSentryUser: jest.Mock;
  clearSentryUser: jest.Mock;
};
const mockFetchMyProfile = fetchMyProfile as jest.Mock;

beforeEach(async () => {
  mockAuth.reset();
  mockSentry.setSentryUser.mockClear();
  mockSentry.clearSentryUser.mockClear();
  await AsyncStorage.clear();
});

describe('Authentication flow', () => {
  it('shows the sign-in screen once the initial session check completes', async () => {
    render(<App />);
    // Longer timeout than the other tests: this is the first test in the
    // file, so it also pays for one-time module/transform warm-up.
    expect(await screen.findByTestId('sign-in-email', {}, { timeout: 5000 })).toBeTruthy();
  });

  it('signs in and shows the feed', async () => {
    render(<App />);
    await screen.findByTestId('sign-in-email');

    fireEvent.changeText(screen.getByTestId('sign-in-email'), 'athlete@example.com');
    fireEvent.changeText(screen.getByTestId('sign-in-password'), 'correct-password');
    fireEvent.press(screen.getByTestId('sign-in-submit'));

    expect(await screen.findByTestId('feed-screen')).toBeTruthy();
    expect(mockAuth.signInWithPassword).toHaveBeenCalledWith({
      email: 'athlete@example.com',
      password: 'correct-password',
    });

    // Sentry gets the user id only — never the email or the password.
    expect(mockSentry.setSentryUser).toHaveBeenCalledWith('user-1');
    expect(mockSentry.setSentryUser).not.toHaveBeenCalledWith(
      expect.objectContaining({ email: expect.anything() }),
    );
    for (const call of mockSentry.setSentryUser.mock.calls) {
      expect(JSON.stringify(call)).not.toContain('correct-password');
      expect(JSON.stringify(call)).not.toContain('athlete@example.com');
    }
  });

  // Root's own onboarding check used to fetch the profile a second time,
  // racing ProfileProvider's already-in-flight fetch of the exact same
  // data -- doubling this request on every cold start, and showing a
  // second, unbranded loading screen behind LaunchScreen's branded one
  // while it resolved. Root now reads ProfileProvider's shared cache
  // instead.
  it('fetches the profile only once on sign-in, not twice', async () => {
    mockFetchMyProfile.mockClear();
    render(<App />);
    await screen.findByTestId('sign-in-email');

    fireEvent.changeText(screen.getByTestId('sign-in-email'), 'athlete@example.com');
    fireEvent.changeText(screen.getByTestId('sign-in-password'), 'correct-password');
    fireEvent.press(screen.getByTestId('sign-in-submit'));

    expect(await screen.findByTestId('feed-screen')).toBeTruthy();
    expect(mockFetchMyProfile).toHaveBeenCalledTimes(1);
  });

  it('welcomes a new account before the app -- a photo, then friends -- and waits while it saves', async () => {
    setWelcomeStage('saving');
    // A question skipped in onboarding: asked again the next time the app opens, never now.
    mockFetchMyProfile.mockResolvedValueOnce({
      id: 'user-1',
      displayName: 'Sam',
      username: 'sam',
      weightUnit: 'kg',
      onboardingCompletedAt: '2020-01-01T00:00:00.000Z',
      pushNotificationsOptIn: false,
      phoneNumber: '+16045551234',
      equipmentAccess: null,
      questionsAsked: [],
    });
    try {
      render(<App />);
      await screen.findByTestId('sign-in-email');
      fireEvent.changeText(screen.getByTestId('sign-in-email'), 'athlete@example.com');
      fireEvent.changeText(screen.getByTestId('sign-in-password'), 'correct-password');
      fireEvent.press(screen.getByTestId('sign-in-submit'));

      expect(await screen.findByTestId('welcome-saving')).toBeTruthy();
      await act(async () => setWelcomeStage('welcome'));
      expect(await screen.findByTestId('welcome-photo')).toBeTruthy();
      expect(screen.queryByTestId('feed-screen')).toBeNull();

      fireEvent.press(screen.getByTestId('welcome-photo-skip'));
      fireEvent.press(await screen.findByTestId('welcome-done'));
      expect(await screen.findByTestId('feed-screen')).toBeTruthy();
      expect(screen.queryByTestId('catch-up-screen')).toBeNull();
    } finally {
      setWelcomeStage('none');
      resetWelcomeStageForTests();
    }
  });

  it('asks once for a phone number before the app, of an account from before it was asked', async () => {
    mockFetchMyProfile.mockResolvedValueOnce({
      id: 'user-1',
      displayName: null,
      username: null,
      weightUnit: 'kg',
      country: 'CA',
      onboardingCompletedAt: '2020-01-01T00:00:00.000Z',
      pushNotificationsOptIn: false,
      phoneNumber: null,
    });
    render(<App />);
    await screen.findByTestId('sign-in-email');

    fireEvent.changeText(screen.getByTestId('sign-in-email'), 'athlete@example.com');
    fireEvent.changeText(screen.getByTestId('sign-in-password'), 'correct-password');
    fireEvent.press(screen.getByTestId('sign-in-submit'));

    expect(await screen.findByTestId('add-phone-number-input')).toBeTruthy();
    expect(screen.queryByTestId('feed-screen')).toBeNull();
  });

  it('asks once, before the app, the training basics an older account never had', async () => {
    mockFetchMyProfile.mockResolvedValueOnce({
      id: 'user-1',
      displayName: 'Sam',
      username: 'sam',
      weightUnit: 'kg',
      country: 'CA',
      onboardingCompletedAt: '2020-01-01T00:00:00.000Z',
      pushNotificationsOptIn: false,
      phoneNumber: '+16045551234',
      trainingComfort: null,
      workoutFrequencyDays: 4,
      averageWorkoutLength: null,
      // Every other answer onboarding asks for.
      fitnessGoals: ['build_muscle'],
      trainingPriorities: ['chest'],
      equipmentAccess: 'full_gym',
      gender: 'male',
      birthday: '1995-04-02',
      emailOptIn: false,
      referralSource: 'friend',
      questionsAsked: [],
      repRangeMin: 8,
      repRangeMax: 12,
    });
    render(<App />);
    await screen.findByTestId('sign-in-email');

    fireEvent.changeText(screen.getByTestId('sign-in-email'), 'athlete@example.com');
    fireEvent.changeText(screen.getByTestId('sign-in-password'), 'correct-password');
    fireEvent.press(screen.getByTestId('sign-in-submit'));

    // The one it has no answer to (how confident they are); days a week it has, and how long a
    // workout runs isn't asked any more (Harbir, 2026-12-06).
    expect(await screen.findByTestId('catch-up-screen')).toBeTruthy();
    expect(screen.getByTestId('catch-up-section')).toHaveTextContent('Quick Questions · 1 of 1');
    expect(screen.queryByTestId('feed-screen')).toBeNull();
  });

  it('shows an error message on invalid credentials and does not sign in', async () => {
    render(<App />);
    await screen.findByTestId('sign-in-email');

    fireEvent.changeText(screen.getByTestId('sign-in-email'), 'athlete@example.com');
    fireEvent.changeText(screen.getByTestId('sign-in-password'), 'wrong-password');
    fireEvent.press(screen.getByTestId('sign-in-submit'));

    expect(await screen.findByTestId('sign-in-error')).toBeTruthy();
    expect(screen.queryByTestId('feed-screen')).toBeNull();
  });

  it('switching to sign-up enters onboarding at the first step, pre-auth', async () => {
    render(<App />);
    await screen.findByTestId('sign-in-email');

    fireEvent.press(screen.getByTestId('sign-in-switch'));

    // Purpose first: what they're here for.
    expect(await screen.findByTestId('onboarding-step-fitness-goal')).toBeTruthy();
    // Onboarding is the one flow that never shows the bottom navigation.
    expect(screen.queryByTestId('app-bottom-nav')).toBeNull();
  });

  it('creating the account at the end of onboarding shows the email-confirmation message (this mock always requires it), keeping the draft for later', async () => {
    // Seeds a fully-answered draft so this test reaches createAccount
    // directly instead of re-walking every question -- the full
    // step-by-step flow itself is covered by OnboardingScreen.test.tsx.
    await AsyncStorage.setItem(
      '@progresso/onboardingDraft',
      JSON.stringify({
        stepIndex: STEP_ORDER.indexOf('createAccount'),
        draft: {
          referralSource: 'tiktok',
          country: 'CA',
          gender: 'male',
          birthday: '2000-06-15',
          weightValue: 80,
          weightUnit: 'kg',
          heightValue: 180,
          heightUnit: 'cm',
          fitnessGoal: 'build_muscle',
          membershipTier: 'everything',
          activityLevel: 'moderately_active',
          skippedNutritionTargets: true,
          howItWorksSeen: true,
          summarySeen: true,
          trainingComfort: 'knows_basics',
          workoutFrequencyDays: 4,
          averageWorkoutLength: '45_60',
          trainingPriorities: ['glutes'],
          equipmentAccess: 'full_gym',
          homeEquipmentSkipped: true,
          trainingExclusions: [],
          selectedSplitPresetId: 'ppl',
          appleHealthPreference: 'not_now',
          emailOptIn: true,
          pushNotificationsOptIn: false,
          hasTrainerCode: false,
        },
      }),
    );

    render(<App />);
    await screen.findByTestId('sign-in-email');
    fireEvent.press(screen.getByTestId('sign-in-switch'));

    await screen.findByTestId('onboarding-step-create-account');
    fireEvent.changeText(screen.getByTestId('onboarding-create-account-display-name'), 'Harbir');
    fireEvent.changeText(screen.getByTestId('onboarding-create-account-last-name'), 'Bains');
    fireEvent.changeText(screen.getByTestId('onboarding-create-account-username'), 'harbirb');
    fireEvent.changeText(screen.getByTestId('onboarding-create-account-email'), 'new@example.com');
    fireEvent.changeText(screen.getByTestId('onboarding-create-account-phone'), '604 555 1234');
    fireEvent.changeText(screen.getByTestId('onboarding-create-account-password'), 'password123');
    fireEvent.changeText(
      screen.getByTestId('onboarding-create-account-confirm-password'),
      'password123',
    );
    await act(async () => {
      fireEvent.press(screen.getByTestId('onboarding-create-account-submit'));
    });

    expect(await screen.findByTestId('onboarding-step-create-account-confirmation')).toBeTruthy();
    expect(mockAuth.signUp).toHaveBeenCalledWith({
      email: 'new@example.com',
      password: 'password123',
      options: { emailRedirectTo: 'progresso://confirm-email' },
    });
    expect(await AsyncStorage.getItem('@progresso/onboardingDraft')).not.toBeNull();
    expect(screen.queryByTestId('feed-screen')).toBeNull();

    fireEvent.press(screen.getByTestId('onboarding-create-account-back-to-sign-in'));
    expect(await screen.findByTestId('sign-in-email')).toBeTruthy();
  });

  it('signs out and returns to the sign-in screen', async () => {
    render(<App />);
    await screen.findByTestId('sign-in-email');
    fireEvent.changeText(screen.getByTestId('sign-in-email'), 'athlete@example.com');
    fireEvent.changeText(screen.getByTestId('sign-in-password'), 'correct-password');
    fireEvent.press(screen.getByTestId('sign-in-submit'));
    await screen.findByTestId('feed-screen');
    // The bottom nav appears once the navigator is ready, which is a moment after its first
    // screen: the navigator first checks whether a link opened the app (navigation/linking.ts).
    await screen.findByTestId('app-bottom-nav');

    // Sign out lives on SettingsAccountSecurityScreen, reached via the You
    // tab's own settings affordance, then the Account & Security subpage.
    fireEvent.press(screen.getByTestId('bottom-nav-you'));
    // Settings is in the side menu, opened from the left of You's header.
    fireEvent.press(await screen.findByTestId('profile-header-menu'));
    fireEvent.press(await screen.findByTestId('side-menu-AccountSettings'));
    fireEvent.press(await screen.findByTestId('settings-category-account-security'));
    await screen.findByTestId('sign-out-button');
    fireEvent.press(screen.getByTestId('sign-out-button'));

    expect(await screen.findByTestId('sign-in-email')).toBeTruthy();
    expect(mockAuth.signOut).toHaveBeenCalled();
    expect(mockSentry.clearSentryUser).toHaveBeenCalled();
  });
});

describe('Opening the app signed in', () => {
  const launchHeld = () => screen.getByTestId('launch-screen').props.pointerEvents === 'auto';

  it('keeps the launch mark over Feed until its first page is in, then lets it go', async () => {
    mockAuth.startSignedIn();
    let finishReading: (page: { rows: never[]; hasMore: boolean }) => void = () => {};
    (fetchWorkoutHistory as jest.Mock).mockImplementationOnce(
      () => new Promise((resolve) => (finishReading = resolve)),
    );
    render(<App />);

    // Feed is there underneath, reading -- the mark stays over its placeholders.
    expect(await screen.findByTestId('feed-screen')).toBeTruthy();
    expect(launchHeld()).toBe(true);

    // Feed lets it go itself -- well before LAUNCH_HOLD_MS would.
    await act(async () => finishReading({ rows: [], hasMore: false }));
    await waitFor(() => expect(launchHeld()).toBe(false), { timeout: 1200 });
  });

  it('never waits on a page that does not come for more than a moment', async () => {
    mockAuth.startSignedIn();
    (fetchWorkoutHistory as jest.Mock).mockImplementationOnce(() => new Promise(() => {}));
    render(<App />);

    expect(await screen.findByTestId('feed-screen')).toBeTruthy();
    expect(launchHeld()).toBe(true);
    // LAUNCH_HOLD_MS at most: then Feed shows with its placeholders, as before.
    await waitFor(() => expect(launchHeld()).toBe(false), { timeout: 3000 });
    expect(screen.getByTestId('feed-loading')).toBeTruthy();
  });

  it('lets it go at once for a page with nothing to wait for (the phone number ask)', async () => {
    mockAuth.startSignedIn();
    mockFetchMyProfile.mockResolvedValueOnce({
      id: 'user-1',
      displayName: null,
      username: null,
      weightUnit: 'kg',
      onboardingCompletedAt: '2020-01-01T00:00:00.000Z',
      pushNotificationsOptIn: false,
      phoneNumber: null,
    });
    render(<App />);

    expect(await screen.findByTestId('add-phone-number-input')).toBeTruthy();
    await waitFor(() => expect(launchHeld()).toBe(false), { timeout: 1000 });
  });
});

describe('Password recovery flow', () => {
  it('requests a reset email and shows the confirmation message', async () => {
    render(<App />);
    await screen.findByTestId('sign-in-email');

    fireEvent.press(screen.getByTestId('sign-in-forgot-password'));
    fireEvent.changeText(await screen.findByTestId('forgot-password-email'), 'athlete@example.com');
    fireEvent.press(screen.getByTestId('forgot-password-submit'));

    expect(await screen.findByTestId('forgot-password-confirmation')).toBeTruthy();
    expect(mockAuth.resetPasswordForEmail).toHaveBeenCalledWith(
      'athlete@example.com',
      expect.objectContaining({ redirectTo: expect.any(String) }),
    );
  });

  it('shows an error when the reset request fails', async () => {
    render(<App />);
    await screen.findByTestId('sign-in-email');

    fireEvent.press(screen.getByTestId('sign-in-forgot-password'));
    fireEvent.changeText(await screen.findByTestId('forgot-password-email'), 'errors@example.com');
    fireEvent.press(screen.getByTestId('forgot-password-submit'));

    expect(await screen.findByTestId('forgot-password-error')).toBeTruthy();
  });

  it('can navigate back to sign in from the forgot-password screen', async () => {
    render(<App />);
    await screen.findByTestId('sign-in-email');

    fireEvent.press(screen.getByTestId('sign-in-forgot-password'));
    fireEvent.press(await screen.findByTestId('forgot-password-back'));

    expect(await screen.findByTestId('sign-in-email')).toBeTruthy();
  });

  it('shows the reset-password screen once a recovery session is established', async () => {
    render(<App />);
    await screen.findByTestId('sign-in-email');

    // Simulates the app receiving the password-reset deep link.
    await act(async () => {
      mockAuth.triggerUrl(
        'progresso://reset-password#access_token=a&refresh_token=b&type=recovery',
      );
    });

    expect(await screen.findByTestId('reset-password-new')).toBeTruthy();
  });

  it('updates the password and shows a success message', async () => {
    render(<App />);
    await screen.findByTestId('sign-in-email');
    await act(async () => {
      mockAuth.triggerUrl(
        'progresso://reset-password#access_token=a&refresh_token=b&type=recovery',
      );
    });
    await screen.findByTestId('reset-password-new');

    fireEvent.changeText(screen.getByTestId('reset-password-new'), 'new-password-123');
    fireEvent.changeText(screen.getByTestId('reset-password-confirm'), 'new-password-123');
    fireEvent.press(screen.getByTestId('reset-password-submit'));

    expect(await screen.findByTestId('reset-password-success')).toBeTruthy();
    expect(mockAuth.updateUser).toHaveBeenCalledWith({ password: 'new-password-123' });
  });

  it('rejects mismatched password confirmation without calling the API', async () => {
    render(<App />);
    await screen.findByTestId('sign-in-email');
    await act(async () => {
      mockAuth.triggerUrl(
        'progresso://reset-password#access_token=a&refresh_token=b&type=recovery',
      );
    });
    await screen.findByTestId('reset-password-new');

    fireEvent.changeText(screen.getByTestId('reset-password-new'), 'new-password-123');
    fireEvent.changeText(screen.getByTestId('reset-password-confirm'), 'different-password');
    fireEvent.press(screen.getByTestId('reset-password-submit'));

    expect(await screen.findByTestId('reset-password-error')).toBeTruthy();
    expect(mockAuth.updateUser).not.toHaveBeenCalled();
  });
});

describe('OAuth sign-in', () => {
  it('tapping "Continue with Google" starts the Supabase OAuth flow and completes sign-in', async () => {
    render(<App />);
    await screen.findByTestId('sign-in-email');

    await act(async () => {
      fireEvent.press(screen.getByTestId('sign-in-google'));
    });

    await waitFor(() => {
      expect(mockAuth.signInWithOAuth).toHaveBeenCalledWith(
        expect.objectContaining({ provider: 'google', options: expect.any(Object) }),
      );
    });

    // The mocked browser session resolves with a redirect URL carrying
    // tokens, which should establish a real session and sign the user in.
    expect(await screen.findByTestId('feed-screen')).toBeTruthy();
  });

  it('tapping "Continue with Apple" starts the Supabase OAuth flow', async () => {
    render(<App />);
    await screen.findByTestId('sign-in-email');

    await act(async () => {
      fireEvent.press(screen.getByTestId('sign-in-apple'));
    });

    await waitFor(() => {
      expect(mockAuth.signInWithOAuth).toHaveBeenCalledWith(
        expect.objectContaining({ provider: 'apple', options: expect.any(Object) }),
      );
    });
  });
});

describe('No side menu', () => {
  async function signIn() {
    render(<App />);
    await screen.findByTestId('sign-in-email');
    fireEvent.changeText(screen.getByTestId('sign-in-email'), 'athlete@example.com');
    fireEvent.changeText(screen.getByTestId('sign-in-password'), 'correct-password');
    fireEvent.press(screen.getByTestId('sign-in-submit'));
    await screen.findByTestId('feed-screen');
    await screen.findByTestId('app-bottom-nav');
  }

  it("has no menu button on the tabs' own pages -- the tab bar is the one way around", async () => {
    await signIn();
    expect(screen.queryByTestId('feed-open-menu')).toBeNull();

    fireEvent.press(screen.getByTestId('bottom-nav-train'));
    await screen.findByTestId('workout-history-header');
    expect(screen.queryByTestId('workout-history-open-menu')).toBeNull();
    expect(screen.queryByTestId('app-menu-panel')).toBeNull();
  });
});

describe('Train/Nutrition tab accents', () => {
  async function signIn() {
    render(<App />);
    await screen.findByTestId('sign-in-email');
    fireEvent.changeText(screen.getByTestId('sign-in-email'), 'athlete@example.com');
    fireEvent.changeText(screen.getByTestId('sign-in-password'), 'correct-password');
    fireEvent.press(screen.getByTestId('sign-in-submit'));
    await screen.findByTestId('feed-screen');
    await screen.findByTestId('app-bottom-nav');
  }

  // There is no Workout/Nutrition toggle any more -- Train and Nutrition are
  // just two of the five fixed bottom-nav tabs. Since the Warm Minimal
  // redesign, both modes share the same accent -- the default theme's (Golden
  // Hour Gym's amber) -- when active -- they're told apart by label and
  // icon, not by color -- rather than the earlier fixed blue/green or neutral white.
  it("colors the active Train and Nutrition tabs in the same accent, the default theme's", async () => {
    await signIn();
    expect(screen.getByTestId('bottom-nav-train')).toHaveTextContent(/Workouts/);

    fireEvent.press(screen.getByTestId('bottom-nav-train'));
    await screen.findByTestId('workout-history-header');
    let label = within(screen.getByTestId('bottom-nav-train')).getByText('Workouts');
    expect(StyleSheet.flatten(label.props.style).color).toBe('#D99A50');

    fireEvent.press(screen.getByTestId('bottom-nav-nutrition'));
    await screen.findByTestId('nutrition-today-header');
    label = within(screen.getByTestId('bottom-nav-nutrition')).getByText('Nutrition');
    expect(StyleSheet.flatten(label.props.style).color).toBe('#D99A50');
  });
});

describe('App background', () => {
  async function signIn() {
    render(<App />);
    await screen.findByTestId('sign-in-email');
    fireEvent.changeText(screen.getByTestId('sign-in-email'), 'athlete@example.com');
    fireEvent.changeText(screen.getByTestId('sign-in-password'), 'correct-password');
    fireEvent.press(screen.getByTestId('sign-in-submit'));
    await screen.findByTestId('feed-screen');
    await screen.findByTestId('app-bottom-nav');
  }

  // Every screen is the one plain ground, whatever the theme (a theme is only its accent) -- for anyone
  // who hasn't chosen -- and never a photo: the signed-out screens on AppBackgroundLayer, every
  // signed-in one on its own opaque ScreenBackdrop (see App.tsx's screenLayout).
  it("shows the theme's plain background before sign-in, with no photo", async () => {
    render(<App />);
    await screen.findByTestId('sign-in-email');

    expect(
      StyleSheet.flatten(screen.getByTestId('app-background-layer').props.style).backgroundColor,
    ).toBe('#12110F');
    expect(screen.queryByTestId('app-background-photo')).toBeNull();
  });

  it("gives every screen an opaque backdrop in the theme's plain colour, Feed included", async () => {
    await signIn();

    const backdrops = screen.getAllByTestId('screen-backdrop');
    expect(backdrops.length).toBeGreaterThan(0);
    for (const backdrop of backdrops) {
      expect(StyleSheet.flatten(backdrop.props.style).backgroundColor).toBe('#12110F');
    }
    expect(screen.queryByTestId('screen-backdrop-photo')).toBeNull();

    fireEvent.press(screen.getByTestId('bottom-nav-nutrition'));
    await screen.findByTestId('nutrition-today-header');
    const nutrition = screen.getAllByTestId('screen-backdrop');
    expect(StyleSheet.flatten(nutrition[nutrition.length - 1].props.style).backgroundColor).toBe(
      '#12110F',
    );
  });
});

describe('Persistent bottom navigation', () => {
  async function signIn() {
    render(<App />);
    await screen.findByTestId('sign-in-email');
    fireEvent.changeText(screen.getByTestId('sign-in-email'), 'athlete@example.com');
    fireEvent.changeText(screen.getByTestId('sign-in-password'), 'correct-password');
    fireEvent.press(screen.getByTestId('sign-in-submit'));
    await screen.findByTestId('feed-screen');
    await screen.findByTestId('app-bottom-nav');
  }

  // There is exactly one bottom navigation in the app, a sibling of the
  // navigator, mounted once -- it shows up on Feed like every other screen,
  // with Feed active.
  it('renders the shared bottom nav on Feed, with Feed active, and only one instance', async () => {
    await signIn();

    expect(screen.getByTestId('app-bottom-nav')).toBeTruthy();
    expect(screen.getByTestId('bottom-nav-feed').props.accessibilityState.selected).toBe(true);
    expect(screen.getAllByTestId('bottom-nav-feed')).toHaveLength(1);
  });

  it('does not show the bottom nav on the sign-in screen (it renders outside the navigator)', async () => {
    render(<App />);
    await screen.findByTestId('sign-in-email');

    expect(screen.queryByTestId('app-bottom-nav')).toBeNull();
  });

  it('opens the side menu from the left of a tab, over the whole app, and goes where it says', async () => {
    await signIn();

    fireEvent.press(screen.getByTestId('feed-header-menu'));
    expect(await screen.findByTestId('side-menu')).toBeTruthy();
    expect(screen.getByTestId('side-menu-ExerciseLibrary')).toBeTruthy();
    expect(screen.getByTestId('side-menu-AccountSettings')).toBeTruthy();

    // Workouts and Progress are tabs, so they're not in it too.
    expect(screen.queryByTestId('side-menu-WorkoutHistory')).toBeNull();
    expect(screen.queryByTestId('side-menu-ProgressOverview')).toBeNull();
    fireEvent.press(screen.getByTestId('side-menu-close'));

    // From the Workouts tab's own menu button too; the close puts it away.
    fireEvent.press(screen.getByTestId('bottom-nav-train'));
    fireEvent.press(await screen.findByTestId('workout-history-header-menu'));
    expect(await screen.findByTestId('side-menu-AccountSettings')).toBeTruthy();
    fireEvent.press(screen.getByTestId('side-menu-close'));
    fireEvent.press(screen.getByTestId('workout-history-header-menu'));

    // A page of its own, pushed over the tab.
    fireEvent.press(await screen.findByTestId('side-menu-ExerciseLibrary'));
    expect(await screen.findByTestId('exercise-library-header')).toBeTruthy();
  });

  it('navigates to Train/Nutrition directly from the shared bar, no toggle involved', async () => {
    await signIn();
    fireEvent.press(screen.getByTestId('bottom-nav-train'));
    expect(await screen.findByTestId('workout-history-header')).toBeTruthy();

    fireEvent.press(screen.getByTestId('bottom-nav-nutrition'));

    expect(await screen.findByTestId('nutrition-today-header')).toBeTruthy();
  });

  // The whole point of this architecture: navigating off Feed must not make
  // the bottom nav disappear, and it must be the SAME instance (a sibling of
  // the navigator), not something each screen has to render itself.
  it('shows the global bottom nav, with You active, after navigating to a secondary screen', async () => {
    await signIn();
    fireEvent.press(screen.getByTestId('bottom-nav-you'));
    await screen.findByTestId('profile-scroll');

    expect(screen.getByTestId('app-bottom-nav')).toBeTruthy();
    expect(screen.getByTestId('bottom-nav-you').props.accessibilityState.selected).toBe(true);
  });

  // AccountSettings is reached from Profile (a secondary/nested screen, not
  // one of the 5 tabs itself) -- it must keep You's tab highlighted rather
  // than showing no active tab.
  it("keeps a secondary screen's parent tab active, and the bar itself visible, on a screen nested under it", async () => {
    await signIn();
    fireEvent.press(screen.getByTestId('bottom-nav-you'));
    await screen.findByTestId('profile-scroll');

    // Settings is in the side menu, opened from the left of You's header.
    fireEvent.press(screen.getByTestId('profile-header-menu'));
    fireEvent.press(await screen.findByTestId('side-menu-AccountSettings'));
    await screen.findByTestId('settings-screen');
    fireEvent.press(screen.getByTestId('settings-category-account-security'));

    expect(await screen.findByTestId('sign-out-button')).toBeTruthy();
    expect(screen.getByTestId('app-bottom-nav')).toBeTruthy();
    expect(screen.getByTestId('bottom-nav-you').props.accessibilityState.selected).toBe(true);
  });

  it("navigates via the global bottom nav's tabs", async () => {
    await signIn();
    fireEvent.press(screen.getByTestId('bottom-nav-you'));
    await screen.findByTestId('profile-scroll');

    fireEvent.press(screen.getByTestId('bottom-nav-feed'));

    // Back on Feed: the same bar is still there with Feed now active,
    // proving the tab press actually navigated.
    await screen.findByTestId('feed-screen');
    expect(screen.getByTestId('app-bottom-nav')).toBeTruthy();
    expect(screen.getByTestId('bottom-nav-feed').props.accessibilityState.selected).toBe(true);
  });
});

describe('Bottom navigation backdrop', () => {
  function stripBackground() {
    let node = screen.getByTestId('app-bottom-nav').parent;
    for (let i = 0; i < 3 && node; i += 1) {
      const bg = StyleSheet.flatten(node.props.style)?.backgroundColor;
      if (bg) return bg;
      node = node.parent;
    }
    return undefined;
  }

  // There is no photograph anywhere any more, so the strip behind the bar is
  // always the opaque flat theme colour, on every screen.
  it('always sits on an opaque theme colour, never transparent', async () => {
    render(<App />);
    await screen.findByTestId('sign-in-email');
    fireEvent.changeText(screen.getByTestId('sign-in-email'), 'athlete@example.com');
    fireEvent.changeText(screen.getByTestId('sign-in-password'), 'correct-password');
    fireEvent.press(screen.getByTestId('sign-in-submit'));
    await screen.findByTestId('feed-screen');
    await screen.findByTestId('app-bottom-nav');
    expect(stripBackground()).toBeTruthy();

    fireEvent.press(screen.getByTestId('bottom-nav-train'));
    await screen.findByTestId('workout-history-header');
    expect(stripBackground()).toBeTruthy();
  });
});
