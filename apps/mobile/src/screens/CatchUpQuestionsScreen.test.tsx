import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import type { ProfileResponse } from '../lib/api';
import { useHealthSetup } from '../health/data/useHealthSetup';
import { NO_DEVICES } from '../health/preview/healthCatalog';
import { useProfile } from '../profile/ProfileProvider';
import { CatchUpQuestionsScreen } from './CatchUpQuestionsScreen';
import { swipeRight } from '../testUtils/swipeRight';

jest.mock('../profile/ProfileProvider', () => ({ useProfile: jest.fn() }));
jest.mock('../health/data/useHealthSetup', () => ({ useHealthSetup: jest.fn() }));

const updateProfile = jest.fn();
const markQuestionsAsked = jest.fn();
const saveHealth = jest.fn();

const profile = {
  id: 'me',
  onboardingCompletedAt: '2026-01-01T00:00:00Z',
  trainingComfort: null,
  workoutFrequencyDays: null,
  averageWorkoutLength: null,
  questionsAsked: [],
  repRangeMin: 8,
  repRangeMax: 12,
  membershipTier: 'workouts',
  weightUnit: 'lb',
} as unknown as ProfileResponse;

/** Past onboarding's pause after a tapped answer. */
async function settle() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 300));
  });
}

beforeEach(() => {
  updateProfile.mockReset().mockResolvedValue(profile);
  markQuestionsAsked.mockReset().mockResolvedValue(undefined);
  saveHealth.mockReset().mockResolvedValue(undefined);
  jest.mocked(useHealthSetup).mockReturnValue({
    loaded: true,
    setup: null,
    error: null,
    retry: jest.fn(),
    save: saveHealth,
  });
  jest.mocked(useProfile).mockReturnValue({
    profile,
    loading: false,
    error: null,
    refetch: jest.fn(),
    updateProfile,
    markQuestionsAsked,
    syncActiveSplit: jest.fn(),
  });
});

describe('CatchUpQuestionsScreen', () => {
  it('asks each as onboarding does, moving on as one is tapped, then saves and notes them all', async () => {
    const onLater = jest.fn();
    render(
      <CatchUpQuestionsScreen
        questions={['trainingComfort', 'workoutFrequency', 'averageWorkoutLength']}
        onLater={onLater}
      />,
    );

    expect(screen.getByTestId('catch-up-section')).toHaveTextContent('Quick Questions · 1 of 3');
    expect(screen.getByTestId('catch-up-intro')).toHaveTextContent(
      /A few questions you haven't answered yet\./,
    );
    expect(screen.getByTestId('catch-up-title')).toHaveTextContent(
      'How confident are you in planning and progressing your workouts?',
    );
    fireEvent.press(screen.getByTestId('catch-up-training-comfort-plans_and_progresses'));
    await settle();

    expect(screen.getByTestId('catch-up-title')).toHaveTextContent(
      'How often do you usually want to train?',
    );
    expect(screen.queryByTestId('catch-up-intro')).toBeNull();
    // Skipped: nothing saved for it.
    fireEvent.press(screen.getByTestId('catch-up-skip'));

    expect(screen.getByTestId('catch-up-title')).toHaveTextContent(
      "What's your average workout length?",
    );
    fireEvent.press(screen.getByTestId('catch-up-workout-length-45_60'));
    await settle();

    await waitFor(() => expect(markQuestionsAsked).toHaveBeenCalled());
    expect(updateProfile).toHaveBeenCalledWith({
      trainingComfort: 'plans_and_progresses',
      averageWorkoutLength: '45_60',
      // The range every account starts with gives way to confidence's, as in onboarding.
      repRangeMin: 5,
      repRangeMax: 10,
    });
    expect(markQuestionsAsked).toHaveBeenCalledWith([
      'trainingComfort',
      'workoutFrequency',
      'averageWorkoutLength',
    ]);
    expect(onLater).not.toHaveBeenCalled();
  });

  it('goes back to change an answer', async () => {
    render(
      <CatchUpQuestionsScreen
        questions={['workoutFrequency', 'averageWorkoutLength']}
        onLater={jest.fn()}
      />,
    );
    expect(screen.getByTestId('catch-up-intro')).toHaveTextContent(
      /A few questions you haven't answered/,
    );
    expect(screen.queryByTestId('catch-up-back')).toBeNull();
    fireEvent.press(screen.getByTestId('catch-up-frequency-3'));
    await settle();

    fireEvent.press(screen.getByTestId('catch-up-back'));
    expect(screen.getByTestId('catch-up-title')).toHaveTextContent(
      'How often do you usually want to train?',
    );
    expect(screen.getByTestId('catch-up-frequency-3').props.accessibilityState).toMatchObject({
      selected: true,
    });
  });

  it('goes back a question with a swipe right', async () => {
    render(
      <CatchUpQuestionsScreen
        questions={['workoutFrequency', 'averageWorkoutLength']}
        onLater={jest.fn()}
      />,
    );
    expect(swipeRight('catch-up-swipe')).toBe(false);
    fireEvent.press(screen.getByTestId('catch-up-frequency-3'));
    await settle();

    expect(swipeRight('catch-up-swipe')).toBe(true);

    await waitFor(() =>
      expect(screen.getByTestId('catch-up-title')).toHaveTextContent(
        'How often do you usually want to train?',
      ),
    );
  });

  it('saves nothing but the questions asked when every one is skipped', async () => {
    render(<CatchUpQuestionsScreen questions={['averageWorkoutLength']} onLater={jest.fn()} />);
    expect(screen.getByTestId('catch-up-intro')).toHaveTextContent(
      /There's a question you haven't answered yet\./,
    );
    fireEvent.press(screen.getByTestId('catch-up-skip'));

    await waitFor(() => expect(markQuestionsAsked).toHaveBeenCalledWith(['averageWorkoutLength']));
    expect(updateProfile).not.toHaveBeenCalled();
  });

  it("says so when the answers can't be saved: Try Again, or Later into the app", async () => {
    markQuestionsAsked.mockRejectedValue(new Error('Network request failed'));
    const onLater = jest.fn();
    render(<CatchUpQuestionsScreen questions={['averageWorkoutLength']} onLater={onLater} />);
    fireEvent.press(screen.getByTestId('catch-up-workout-length-45_60'));
    await settle();

    expect(await screen.findByTestId('catch-up-error')).toHaveTextContent('Network request failed');
    fireEvent.press(screen.getByTestId('catch-up-retry'));
    await waitFor(() => expect(markQuestionsAsked).toHaveBeenCalledTimes(2));
    expect(updateProfile).toHaveBeenCalledTimes(2);
    expect(await screen.findByTestId('catch-up-error')).toBeTruthy();

    fireEvent.press(screen.getByTestId('catch-up-later'));
    expect(onLater).toHaveBeenCalled();
  });

  it('takes several picks, then Continue -- and Skip clears what was picked', async () => {
    render(
      <CatchUpQuestionsScreen
        questions={['fitnessGoal', 'trainingPriorities']}
        onLater={jest.fn()}
      />,
    );
    expect(screen.getByTestId('catch-up-title')).toHaveTextContent('What are your fitness goals?');
    expect(screen.getByTestId('catch-up-continue')).toBeDisabled();
    fireEvent.press(screen.getByTestId('catch-up-fitness-goal-build_muscle'));
    fireEvent.press(screen.getByTestId('catch-up-fitness-goal-get_stronger'));
    // Several can be picked: nothing moves on by itself.
    await settle();
    expect(screen.getByTestId('catch-up-title')).toHaveTextContent('What are your fitness goals?');
    fireEvent.press(screen.getByTestId('catch-up-continue'));

    expect(screen.getByTestId('catch-up-title')).toHaveTextContent(
      'What would you like to prioritize in the gym?',
    );
    fireEvent.press(screen.getByTestId('catch-up-priority-chest'));
    fireEvent.press(screen.getByTestId('catch-up-skip'));

    await waitFor(() =>
      expect(markQuestionsAsked).toHaveBeenCalledWith(['fitnessGoal', 'trainingPriorities']),
    );
    expect(updateProfile).toHaveBeenCalledWith({ fitnessGoals: ['build_muscle', 'get_stronger'] });
  });

  it('saves what they use for Health to its own place, and the rest to the profile', async () => {
    render(
      <CatchUpQuestionsScreen
        questions={['healthDevices', 'emailPreference']}
        onLater={jest.fn()}
      />,
    );
    expect(screen.getByTestId('catch-up-title')).toHaveTextContent('Do you use a fitness tracker?');
    fireEvent.press(screen.getByTestId('health-setup-appleWatch'));
    fireEvent.press(screen.getByTestId('catch-up-continue'));

    fireEvent.press(screen.getByTestId('catch-up-email-no'));
    await settle();

    await waitFor(() => expect(markQuestionsAsked).toHaveBeenCalled());
    expect(saveHealth).toHaveBeenCalledWith({ ...NO_DEVICES, appleWatch: true });
    expect(updateProfile).toHaveBeenCalledWith({ emailOptIn: false });
  });

  it("never lets Health's own save stop the rest from saving", async () => {
    saveHealth.mockRejectedValue(new Error('offline'));
    render(<CatchUpQuestionsScreen questions={['healthDevices']} onLater={jest.fn()} />);
    fireEvent.press(screen.getByTestId('health-setup-none'));
    fireEvent.press(screen.getByTestId('catch-up-continue'));

    await waitFor(() => expect(markQuestionsAsked).toHaveBeenCalledWith(['healthDevices']));
    expect(saveHealth).toHaveBeenCalledWith(NO_DEVICES);
    expect(screen.queryByTestId('catch-up-error')).toBeNull();
  });
});
