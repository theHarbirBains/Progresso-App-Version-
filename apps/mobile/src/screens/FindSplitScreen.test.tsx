import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { useAuth } from '../auth/AuthProvider';
import { updateMyProfile } from '../lib/api';
import { ProfileProvider } from '../profile/ProfileProvider';
import { fetchMyProfile } from '../profile/profileQueries';
import { activateProgram } from '../programs/programActivation';
import { ProgramFigure } from '../programs/ProgramFigure';
import { materializeWorkoutSplitPreset } from '../workouts/workoutSplitQueries';
import { FindSplitScreen } from './FindSplitScreen';
import { swipeRight } from '../testUtils/swipeRight';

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
  materializeWorkoutSplitPreset: jest.fn(),
}));

jest.mock('../programs/programActivation', () => ({
  activateProgram: jest.fn(),
}));

const mockUpdateMyProfile = updateMyProfile as jest.Mock;
const mockMaterialize = materializeWorkoutSplitPreset as jest.Mock;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const navigation: any = {
  navigate: jest.fn(),
  goBack: jest.fn(),
  replace: jest.fn(),
  addListener: jest.fn(() => jest.fn()),
};

const baseProfile = {
  id: 'user-1',
  email: 'a@example.com',
  role: 'user',
  displayName: null,
  username: null,
  weightUnit: 'kg' as const,
  workoutAccentColor: null,
  nutritionAccentColor: null,
  activeWorkoutSplitId: null,
  gender: 'female',
  workoutFrequencyDays: null,
  fitnessGoals: [],
  trainingPriorities: [],
  trainingExclusions: [],
  trainingComfort: null,
  equipmentAccess: null,
};

// The profile as the server has it: a save hands back what it holds, changed.
let current: object = baseProfile;

async function renderScreen(profile: object = baseProfile) {
  current = profile;
  (fetchMyProfile as jest.Mock).mockResolvedValue(profile);
  render(
    <ProfileProvider>
      <FindSplitScreen navigation={navigation} route={{} as never} />
    </ProfileProvider>,
  );
  await waitFor(() => expect(fetchMyProfile).toHaveBeenCalled());
}

/** The two muscle questions: those to prioritize, then those they don't care about. */
async function answerMuscles(priorities: string[] = [], exclusions: string[] = []) {
  expect(await screen.findByText('Any muscle groups you want to prioritize?')).toBeTruthy();
  for (const area of priorities) fireEvent.press(screen.getByTestId(`find-split-priority-${area}`));
  fireEvent.press(screen.getByTestId('find-split-next'));
  expect(await screen.findByText('Any muscle groups you don’t care about?')).toBeTruthy();
  if (exclusions.length === 0) fireEvent.press(screen.getByTestId('find-split-exclusion-none'));
  for (const area of exclusions)
    fireEvent.press(screen.getByTestId(`find-split-exclusion-${area}`));
  fireEvent.press(screen.getByTestId('find-split-next'));
}

/** Answers all six, ending on the results. */
async function answerAll(days = 4) {
  fireEvent.press(await screen.findByTestId(`find-split-frequency-${days}`));
  expect(await screen.findByText('What are your fitness goals?')).toBeTruthy();
  fireEvent.press(screen.getByTestId('find-split-goals-build_muscle'));
  fireEvent.press(screen.getByTestId('find-split-next'));
  await answerMuscles();
  fireEvent.press(await screen.findByTestId('find-split-training-comfort-plans_and_progresses'));
  expect(await screen.findByText('Where do you train?')).toBeTruthy();
  fireEvent.press(screen.getByTestId('find-split-equipment-full_gym'));
  await screen.findByTestId('find-split-results');
}

beforeEach(() => {
  (useAuth as jest.Mock).mockReturnValue({
    user: { id: 'user-1' },
    session: { access_token: 'token-123' },
  });
  (fetchMyProfile as jest.Mock).mockReset();
  mockUpdateMyProfile.mockReset().mockImplementation((_token, input) => {
    current = { ...current, ...input };
    return Promise.resolve(current);
  });
  mockMaterialize.mockReset().mockResolvedValue({ id: 'split-new', name: 'Upper / Lower' });
  navigation.navigate.mockClear();
  navigation.goBack.mockClear();
  navigation.replace.mockClear();
});

describe('Find My Split', () => {
  it('asks its six questions, one at a time, saying how far along it is', async () => {
    await renderScreen();
    expect(await screen.findByTestId('find-split-title')).toHaveTextContent(
      'How often do you usually want to train?',
    );
    expect(screen.getByTestId('find-split-section')).toHaveTextContent(/Find My Split · 1 of 6/);
    // Nothing answered yet: Next waits for an answer.
    expect(screen.getByTestId('find-split-next')).toBeDisabled();
  });

  it('starts each question on their saved answer, so Next keeps it', async () => {
    await renderScreen({
      ...baseProfile,
      workoutFrequencyDays: 4,
      fitnessGoals: ['build_muscle'],
      trainingComfort: 'plans_and_progresses',
      equipmentAccess: 'full_gym',
    });
    await screen.findByTestId('find-split-title');
    for (let i = 0; i < 6; i += 1) {
      await waitFor(() => expect(screen.getByTestId('find-split-next')).toBeEnabled());
      fireEvent.press(screen.getByTestId('find-split-next'));
    }
    expect(await screen.findByTestId('find-split-name')).toHaveTextContent('Upper / Lower');
  });

  it('shows the ready-made split for their days, each day with what it trains, and saves the answers', async () => {
    await renderScreen();
    await answerAll();

    expect(screen.getByTestId('find-split-name')).toHaveTextContent('Upper / Lower');
    // No exercises are written for a ready-made split: they're added once it's theirs.
    expect(screen.getByTestId('find-split-week')).toHaveTextContent(
      'Add your own exercises to each day once it’s yours.',
    );
    expect(screen.queryByTestId('find-split-rest')).toBeNull();
    expect(screen.getByTestId('find-split-day-0')).toHaveTextContent(/Upper.*Chest/);
    expect(screen.getByTestId('find-split-day-1')).toHaveTextContent(/Lower.*Quads/);
    // Simply the one split: nothing else to choose between.
    expect(screen.queryByText('Also Fits')).toBeNull();
    expect(screen.queryByText('Full Body')).toBeNull();
    await waitFor(() =>
      expect(mockUpdateMyProfile).toHaveBeenCalledWith('token-123', {
        workoutFrequencyDays: 4,
        fitnessGoals: ['build_muscle'],
        trainingPriorities: [],
        trainingExclusions: [],
        trainingComfort: 'plans_and_progresses',
        equipmentAccess: 'full_gym',
      }),
    );
  });

  it('makes a ready-made split theirs and active, and opens it', async () => {
    await renderScreen();
    await answerAll();
    fireEvent.press(screen.getByTestId('find-split-use'));

    await waitFor(() =>
      expect(navigation.replace).toHaveBeenCalledWith('WorkoutSplitView', { splitId: 'split-new' }),
    );
    expect(mockMaterialize).toHaveBeenCalledWith(
      'user-1',
      expect.objectContaining({ id: 'upper-lower' }),
    );
    expect(mockUpdateMyProfile).toHaveBeenCalledWith('token-123', {
      activeWorkoutSplitId: 'split-new',
    });
  });

  it('shows a written program that fits: every exercise with its sets, reps and alternatives', async () => {
    await renderScreen({ ...baseProfile, gender: 'male' });
    fireEvent.press(await screen.findByTestId('find-split-frequency-3'));
    expect(await screen.findByText('What are your fitness goals?')).toBeTruthy();
    fireEvent.press(screen.getByTestId('find-split-goals-build_muscle'));
    fireEvent.press(screen.getByTestId('find-split-next'));
    await answerMuscles();
    fireEvent.press(await screen.findByTestId('find-split-training-comfort-plans_and_progresses'));
    fireEvent.press(await screen.findByTestId('find-split-equipment-full_gym'));

    expect(await screen.findByTestId('find-split-name')).toHaveTextContent('Push / Pull / Legs');
    expect(screen.getByTestId('find-split-week')).toHaveTextContent('3 days a week');
    // Rest between sets: whenever they feel ready (Harbir's call), never a set time.
    expect(screen.getByTestId('find-split-rest')).toHaveTextContent(
      'Do your next set whenever you feel ready, not after a set time.',
    );
    expect(screen.getByTestId('find-split-day-0')).toHaveTextContent(/^Push/);
    expect(screen.getByTestId('find-split-day-1')).toHaveTextContent(/^Pull/);
    expect(screen.getByTestId('find-split-day-2')).toHaveTextContent(/^Legs/);
    // The program's own exercises, as written: the Push day's second is the Pec Deck.
    expect(screen.getByTestId('find-split-day-0-exercise-1')).toHaveTextContent(
      /Pec Deck.*3 sets · 8–12 reps.*Alternatives: .+/,
    );
    // No figures on it.
    expect(screen.UNSAFE_queryAllByType(ProgramFigure)).toHaveLength(0);
  });

  it('makes a written program their split and active, then says so', async () => {
    jest.mocked(activateProgram).mockResolvedValue({ id: 'split-ppl', name: 'Push / Pull / Legs' });
    await renderScreen({ ...baseProfile, gender: 'male', repRangeMin: 8, repRangeMax: 12 });
    fireEvent.press(await screen.findByTestId('find-split-frequency-3'));
    expect(await screen.findByText('What are your fitness goals?')).toBeTruthy();
    fireEvent.press(screen.getByTestId('find-split-goals-build_muscle'));
    fireEvent.press(screen.getByTestId('find-split-next'));
    await answerMuscles();
    fireEvent.press(await screen.findByTestId('find-split-training-comfort-plans_and_progresses'));
    fireEvent.press(await screen.findByTestId('find-split-equipment-full_gym'));
    fireEvent.press(await screen.findByTestId('find-split-use'));

    await waitFor(() =>
      expect(navigation.replace).toHaveBeenCalledWith('ProgramAdded', {
        programId: 'push-pull-legs',
        variationId: '3-day',
        splitId: 'split-ppl',
      }),
    );
    expect(activateProgram).toHaveBeenCalledWith(
      'user-1',
      expect.objectContaining({ id: 'push-pull-legs' }),
      expect.objectContaining({ id: '3-day' }),
      expect.objectContaining({ repRange: { min: 8, max: 12 } }),
    );
    expect(mockUpdateMyProfile).toHaveBeenCalledWith('token-123', {
      activeWorkoutSplitId: 'split-ppl',
    });
  });

  it('asks which muscle groups to prioritize and which they don’t care about -- the six areas', async () => {
    await renderScreen({ ...baseProfile, trainingExclusions: ['chest'] });
    fireEvent.press(await screen.findByTestId('find-split-frequency-4'));
    fireEvent.press(await screen.findByTestId('find-split-goals-build_muscle'));
    fireEvent.press(screen.getByTestId('find-split-next'));

    expect(await screen.findByTestId('find-split-priorities')).toHaveTextContent(
      /Chest.*Back.*Shoulders.*Arms.*Quads.*Glutes & Hamstrings/,
    );
    // Calves, abs and forearms are neither; Balanced Development isn't asked here.
    expect(screen.queryByText('Core')).toBeNull();
    expect(screen.queryByText('Balanced Development')).toBeNull();
    // Chest, left out before, can be prioritized now -- and then isn't left out any more.
    fireEvent.press(screen.getByTestId('find-split-priority-chest'));
    fireEvent.press(screen.getByTestId('find-split-priority-legs'));
    fireEvent.press(screen.getByTestId('find-split-next'));

    expect(await screen.findByTestId('find-split-exclusions')).toHaveTextContent(
      /Chest.*Back.*Shoulders.*Arms.*Quads.*Glutes & Hamstrings.*Train Everything/,
    );
    // One they prioritize can't be one they don't care about.
    expect(screen.getByTestId('find-split-exclusion-chest')).toBeDisabled();
    fireEvent.press(screen.getByTestId('find-split-exclusion-arms'));
    fireEvent.press(screen.getByTestId('find-split-next'));
    fireEvent.press(await screen.findByTestId('find-split-training-comfort-plans_and_progresses'));
    fireEvent.press(await screen.findByTestId('find-split-equipment-full_gym'));

    // Chest and quads first, on 4 days: Harbir's Chest & Quad Priority, named by its focus.
    expect(await screen.findByTestId('find-split-name')).toHaveTextContent(
      'Upper / Lower (Chest & Quad Priority)',
    );
    await waitFor(() =>
      expect(mockUpdateMyProfile).toHaveBeenCalledWith(
        'token-123',
        expect.objectContaining({
          trainingPriorities: ['chest', 'legs'],
          trainingExclusions: ['arms'],
        }),
      ),
    );
  });

  it('waits for an answer on the muscles they don’t care about -- Train Everything is one', async () => {
    await renderScreen({ ...baseProfile, trainingExclusions: undefined });
    fireEvent.press(await screen.findByTestId('find-split-frequency-4'));
    fireEvent.press(await screen.findByTestId('find-split-goals-build_muscle'));
    fireEvent.press(screen.getByTestId('find-split-next'));
    // None to prioritize is an answer.
    expect(await screen.findByTestId('find-split-priorities')).toBeTruthy();
    expect(screen.getByTestId('find-split-next')).toBeEnabled();
    fireEvent.press(screen.getByTestId('find-split-next'));
    expect(await screen.findByTestId('find-split-exclusions')).toBeTruthy();
    expect(screen.getByTestId('find-split-next')).toBeDisabled();
    fireEvent.press(screen.getByTestId('find-split-exclusion-none'));
    expect(screen.getByTestId('find-split-next')).toBeEnabled();
  });

  it('goes back a question with Back, and out from the first', async () => {
    await renderScreen();
    fireEvent.press(await screen.findByTestId('find-split-frequency-4'));
    expect(await screen.findByText('What are your fitness goals?')).toBeTruthy();

    fireEvent.press(screen.getByTestId('app-header-back'));
    expect(screen.getByTestId('find-split-title')).toHaveTextContent(
      'How often do you usually want to train?',
    );
    fireEvent.press(screen.getByTestId('app-header-back'));
    expect(navigation.goBack).toHaveBeenCalled();
  });

  it('goes back a question with a swipe right, leaving the first to the page', async () => {
    await renderScreen();
    expect(swipeRight(await screen.findByTestId('find-split-swipe'))).toBe(false);
    fireEvent.press(await screen.findByTestId('find-split-frequency-4'));
    expect(await screen.findByText('What are your fitness goals?')).toBeTruthy();

    expect(swipeRight(screen.getByTestId('find-split-swipe'))).toBe(true);

    await waitFor(() =>
      expect(screen.getByTestId('find-split-title')).toHaveTextContent(
        'How often do you usually want to train?',
      ),
    );
    expect(navigation.goBack).not.toHaveBeenCalled();
  });

  it('still shows the split when the answers can’t be saved, with Try Again', async () => {
    mockUpdateMyProfile.mockRejectedValueOnce(new Error('Offline'));
    await renderScreen();
    await answerAll();

    expect(screen.getByTestId('find-split-name')).toHaveTextContent('Upper / Lower');
    expect(await screen.findByTestId('find-split-save-error')).toHaveTextContent('Offline');
    fireEvent.press(screen.getByTestId('find-split-save-retry'));
    await waitFor(() => expect(mockUpdateMyProfile).toHaveBeenCalledTimes(2));
  });

  it('starts again from the first question with Answer Again', async () => {
    await renderScreen();
    await answerAll();
    fireEvent.press(screen.getByTestId('find-split-again'));
    expect(screen.getByTestId('find-split-title')).toHaveTextContent(
      'How often do you usually want to train?',
    );
  });
});
