import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { useAuth } from '../auth/AuthProvider';
import { updateMyProfile } from '../lib/api';
import { ProfileProvider } from '../profile/ProfileProvider';
import { fetchMyProfile } from '../profile/profileQueries';
import { TEST_PROGRAM } from '../programs/__fixtures__/programs';
import type { WorkoutProgram } from '../programs/programTypes';
import { materializeWorkoutSplitPreset } from '../workouts/workoutSplitQueries';
import { BrowseSplitsScreen } from './BrowseSplitsScreen';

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

// The programs written, as a test stands them in.
let mockPrograms: WorkoutProgram[] = [];
// Push / Pull / Legs as if written: made-up days under the catalogue's ids, so the library lists it.
const WRITTEN_PPL: WorkoutProgram = {
  ...TEST_PROGRAM,
  id: 'push-pull-legs',
  name: 'Push / Pull / Legs',
  variations: [
    { ...TEST_PROGRAM.variations[0]!, id: '3-day', default: true },
    { ...TEST_PROGRAM.variations[2]!, id: '6-day', default: false },
  ],
};
let mockProgramsOpen = true;
jest.mock('../programs/programsAvailability', () => ({
  get PROGRAMS_OPEN() {
    return mockProgramsOpen;
  },
}));
jest.mock('../programs/programCatalog', () => ({
  PROGRAM_CATALOG: jest.requireActual('../programs/programCatalog').PROGRAM_CATALOG,
  get WORKOUT_PROGRAMS() {
    return mockPrograms;
  },
}));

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
};

async function renderScreen(profile: object = baseProfile) {
  (fetchMyProfile as jest.Mock).mockResolvedValue(profile);
  render(
    <ProfileProvider>
      <BrowseSplitsScreen navigation={navigation} route={{} as never} />
    </ProfileProvider>,
  );
  await waitFor(() => expect(fetchMyProfile).toHaveBeenCalled());
}

beforeEach(() => {
  mockProgramsOpen = true;
  mockPrograms = [WRITTEN_PPL];
  (useAuth as jest.Mock).mockReturnValue({
    user: { id: 'user-1' },
    session: { access_token: 'token-123' },
  });
  (fetchMyProfile as jest.Mock).mockReset();
  (updateMyProfile as jest.Mock).mockReset().mockResolvedValue(baseProfile);
  (materializeWorkoutSplitPreset as jest.Mock)
    .mockReset()
    .mockResolvedValue({ id: 'split-new', name: 'Push / Pull / Legs' });
  navigation.navigate.mockClear();
  navigation.replace.mockClear();
});

// Every split to start from, off Workout Splits' Browse All Splits (2026-12-04).
describe('Browse Splits', () => {
  it('lists the Split Library, then every ready-made split', async () => {
    await renderScreen();
    expect(await screen.findByTestId('browse-splits-programs-intro')).toHaveTextContent(
      /2 splits in 2 categories/,
    );
    expect(screen.getByTestId('browse-splits-presets-heading')).toHaveTextContent(
      /Ready-Made Splits/,
    );
    for (const id of [
      'ppl',
      'upper-lower',
      'full-body',
      'bro-split',
      'arnold',
      'ppl-upper-lower',
    ]) {
      expect(screen.getByTestId(`browse-splits-preset-${id}`)).toBeTruthy();
    }
  });

  it('makes a ready-made split theirs and active, and opens it', async () => {
    await renderScreen();
    fireEvent.press(await screen.findByTestId('browse-splits-preset-ppl'));

    await waitFor(() =>
      expect(navigation.replace).toHaveBeenCalledWith('WorkoutSplitView', { splitId: 'split-new' }),
    );
    expect(materializeWorkoutSplitPreset).toHaveBeenCalledWith(
      'user-1',
      expect.objectContaining({ id: 'ppl' }),
    );
    expect(updateMyProfile).toHaveBeenCalledWith('token-123', {
      activeWorkoutSplitId: 'split-new',
    });
  });

  it('offers Find My Split until they have said what to recommend from', async () => {
    await renderScreen();
    fireEvent.press(await screen.findByTestId('browse-splits-find'));
    expect(navigation.navigate).toHaveBeenCalledWith('FindSplit');
  });

  it('recommends from what they have said, and opens a program on its variation', async () => {
    mockPrograms = [WRITTEN_PPL, TEST_PROGRAM];
    await renderScreen({
      ...baseProfile,
      workoutFrequencyDays: 6,
      trainingPriorities: ['chest'],
      equipmentAccess: 'full_gym',
      trainingExclusions: [],
      fitnessGoals: ['build_muscle'],
    });

    expect(
      await screen.findByTestId('browse-splits-programs-recommended-test-split'),
    ).toHaveTextContent(/Fits your 6 days a week/);
    expect(screen.queryByTestId('browse-splits-find')).toBeNull();
    fireEvent.press(screen.getByTestId('browse-splits-programs-recommended-test-split'));
    expect(navigation.navigate).toHaveBeenCalledWith('ProgramDetail', {
      programId: 'test-split',
      variationId: 'six',
    });
  });

  it('says Coming Soon while programs are closed, every ready-made split still there', async () => {
    mockProgramsOpen = false;
    await renderScreen();
    expect(await screen.findByTestId('browse-splits-programs-soon')).toHaveTextContent(
      /Workout Programs.*Coming Soon/,
    );
    expect(screen.queryByTestId('browse-splits-programs-intro')).toBeNull();
    expect(screen.getByTestId('browse-splits-preset-arnold')).toBeTruthy();
  });
});
