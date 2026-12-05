import { act, renderHook, waitFor } from '@testing-library/react-native';
import { useHealthSetup, type HealthSetup } from '../health/data/useHealthSetup';
import { NO_DEVICES } from '../health/preview/healthCatalog';
import { stepsAccess } from '../health/steps';
import type { ProfileResponse } from '../lib/api';
import { useProfile } from '../profile/ProfileProvider';
import { useCatchUpQuestions } from './useCatchUpQuestions';
import { resetWelcomeStageForTests, setWelcomeStage } from './welcomeStage';

jest.mock('../profile/ProfileProvider', () => ({ useProfile: jest.fn() }));
jest.mock('../health/data/useHealthSetup', () => ({ useHealthSetup: jest.fn() }));
jest.mock('../health/steps', () => ({ stepsAccess: jest.fn() }));

/** An account with every answer on the profile -- only Health's is in question. */
const profile = {
  id: 'me',
  onboardingCompletedAt: '2026-01-01T00:00:00Z',
  membershipTier: 'workouts',
  fitnessGoals: ['build_muscle'],
  trainingComfort: 'knows_basics',
  workoutFrequencyDays: 4,
  averageWorkoutLength: '45_60',
  trainingPriorities: ['chest'],
  equipmentAccess: 'full_gym',
  country: 'CA',
  gender: 'male',
  birthday: '1995-04-02',
  emailOptIn: true,
  referralSource: 'friend',
  questionsAsked: [],
} as unknown as ProfileResponse;

/** Past stepsAccess's answer, and what it sets. */
async function settle() {
  await act(async () => {
    await Promise.resolve();
  });
}

function health(state: Partial<HealthSetup>): HealthSetup {
  return { loaded: true, setup: null, error: null, retry: jest.fn(), save: jest.fn(), ...state };
}

beforeEach(() => {
  resetWelcomeStageForTests();
  jest.mocked(stepsAccess).mockReset().mockResolvedValue('notAsked');
  jest.mocked(useProfile).mockReturnValue({
    profile,
    loading: false,
  } as unknown as ReturnType<typeof useProfile>);
  jest.mocked(useHealthSetup).mockReturnValue(health({}));
});

describe('useCatchUpQuestions', () => {
  it('asks what they use for Health where Apple Health is here and nothing is set up', async () => {
    const { result } = renderHook(() => useCatchUpQuestions());
    await waitFor(() => expect(result.current).toEqual(['healthDevices']));
  });

  it('never asks it where Apple Health isn’t here, where it’s set up, or where it couldn’t be read', async () => {
    jest.mocked(stepsAccess).mockResolvedValue('unavailable');
    const away = renderHook(() => useCatchUpQuestions());
    await settle();
    expect(away.result.current).toEqual([]);

    jest.mocked(stepsAccess).mockResolvedValue('asked');
    jest.mocked(useHealthSetup).mockReturnValue(health({ setup: NO_DEVICES }));
    const setUp = renderHook(() => useCatchUpQuestions());
    await settle();
    expect(setUp.result.current).toEqual([]);

    jest.mocked(useHealthSetup).mockReturnValue(health({ error: 'offline' }));
    const failed = renderHook(() => useCatchUpQuestions());
    await settle();
    expect(failed.result.current).toEqual([]);
  });

  it('waits for what they use to be read, so every question waiting is asked at once', async () => {
    jest.mocked(useHealthSetup).mockReturnValue(health({ loaded: false }));
    const { result, rerender } = renderHook(() => useCatchUpQuestions());
    await settle();
    expect(result.current).toEqual([]);

    jest.mocked(useHealthSetup).mockReturnValue(health({}));
    rerender({});
    await waitFor(() => expect(result.current).toEqual(['healthDevices']));
  });

  it('asks nothing in the launch the account was made -- the next time the app opens', async () => {
    setWelcomeStage('saving');
    setWelcomeStage('none');
    const { result } = renderHook(() => useCatchUpQuestions());
    await settle();
    expect(result.current).toEqual([]);
  });
});
