import { act, render, screen } from '@testing-library/react-native';
import { useAuth } from '../auth/AuthProvider';
import { fetchAllExercises, fetchExerciseSourceCounts } from '../exercises/exerciseQueries';
import { fetchSharedExercises } from '../lib/exercisesApi';
import { ProfileProvider } from '../profile/ProfileProvider';
import { ExerciseLibraryScreen } from './ExerciseLibraryScreen';

// Harbir's bug report, 2026-12-05: the library swapped between two lists about once a second --
// with and without his clients' exercises -- as each sign-in token refresh read what's shared
// again, and a failed read emptied it. The real library and the real shared read, here.

jest.mock('../auth/AuthProvider', () => ({ useAuth: jest.fn() }));
jest.mock('../profile/profileQueries', () => ({
  fetchMyProfile: jest.fn(() => new Promise(() => {})),
}));
jest.mock('../lib/supabase', () => ({
  supabase: { from: jest.fn(), auth: { onAuthStateChange: jest.fn() } },
}));
jest.mock('../lib/exercisesApi', () => ({
  fetchSharedExercises: jest.fn(),
  copyExercise: jest.fn(),
}));
jest.mock('../exercises/exerciseQueries', () => ({
  ...jest.requireActual('../exercises/exerciseQueries'),
  fetchAllExercises: jest.fn(),
  fetchExerciseSourceCounts: jest.fn(),
}));

const builtin = (id: string, name: string) => ({
  id,
  name,
  muscleGroup: 'triceps',
  movementType: 'bilateral',
  loggingStyle: null,
  photoUrl: null,
  isActive: true,
  createdBy: null,
});
const clients = {
  id: 'ex-pats',
  name: 'Cable Kickback Machine',
  muscleGroup: 'triceps',
  movementType: 'bilateral',
  loggingStyle: null,
  measurementType: 'weight_reps',
  photoUrl: null,
  gym: null,
  feelNotes: null,
  attachment: null,
  isActive: true,
  createdBy: 'pat',
  createdAt: '2026-11-01T00:00:00.000Z',
  updatedAt: '2026-11-01T00:00:00.000Z',
  source: 'client',
  owner: { id: 'pat', username: 'pat', displayName: 'Pat', avatarUrl: null },
  inLibrary: false,
};

function signedInWith(token: string) {
  jest.mocked(useAuth).mockReturnValue({
    user: { id: 'trainer' },
    session: { access_token: token },
  } as never);
}

function library() {
  return (
    <ProfileProvider>
      <ExerciseLibraryScreen
        navigation={{ goBack: jest.fn(), navigate: jest.fn() } as never}
        route={{} as never}
      />
    </ProfileProvider>
  );
}

it("keeps one list while the sign-in token is refreshed, the clients' exercises in it throughout", async () => {
  signedInWith('token-1');
  // Read once it works; any read after it would fail.
  jest
    .mocked(fetchSharedExercises)
    .mockResolvedValueOnce([clients] as never)
    .mockRejectedValue(new Error('Invalid or expired token'));
  // The list as the library makes it: the built-ins, with a client's in All.
  jest
    .mocked(fetchAllExercises)
    .mockImplementation(async ({ shared = [] }) =>
      [
        builtin('ex-1', 'Cable Triceps Pushdown'),
        builtin('ex-2', 'Close-Grip Bench Press'),
        ...shared,
      ]
        .map((row) => row as never)
        .sort((a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name)),
    );
  jest
    .mocked(fetchExerciseSourceCounts)
    .mockResolvedValue({ all: 3, builtin: 2, mine: 0, friends: 0 });

  const view = render(library());
  expect(await screen.findByText('Cable Kickback Machine')).toBeTruthy();
  const readsBefore = jest.mocked(fetchAllExercises).mock.calls.length;

  // A token refresh a second, for a while.
  for (const token of ['token-2', 'token-3', 'token-4', 'token-5']) {
    signedInWith(token);
    view.rerender(library());
    await act(async () => undefined);
    expect(screen.getByText('Cable Kickback Machine')).toBeTruthy();
    expect(screen.getByText('Close-Grip Bench Press')).toBeTruthy();
  }

  expect(fetchSharedExercises).toHaveBeenCalledTimes(1);
  // Nothing new to show, so the library itself was never read again.
  expect(jest.mocked(fetchAllExercises).mock.calls.length).toBe(readsBefore);
});
