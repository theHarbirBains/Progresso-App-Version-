import { Alert, StyleSheet } from 'react-native';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { useAuth } from '../auth/AuthProvider';
import {
  fetchAllExercises,
  fetchExerciseSourceCounts,
  invalidateExerciseCache,
} from '../exercises/exerciseQueries';
import { updateExercise } from '../lib/api';
import { Feather } from '@expo/vector-icons';
import { AppCard } from '../design/AppCard';
import { colors } from '../design/theme';
import { ProfileProvider } from '../profile/ProfileProvider';
import { expectNoBareText } from '../testUtils/expectNoBareText';
import { ExerciseLibraryScreen } from './ExerciseLibraryScreen';

// What's shared with this person: nothing, unless a test says otherwise (see useSharedExercises'
// own tests for how it's read).
const mockShared: { rows: unknown[]; error: string | null; reload: jest.Mock; makeOwn: jest.Mock } =
  { rows: [], error: null, reload: jest.fn(), makeOwn: jest.fn() };
jest.mock('../exercises/useSharedExercises', () => ({
  useSharedExercises: () => mockShared,
}));

jest.mock('../auth/AuthProvider', () => ({
  useAuth: jest.fn(),
}));

// The profile isn't part of these tests; leave it loading.
jest.mock('../profile/profileQueries', () => ({
  fetchMyProfile: jest.fn(() => new Promise(() => {})),
}));

jest.mock('../exercises/exerciseQueries', () => ({
  fetchAllExercises: jest.fn(),
  invalidateExerciseCache: jest.fn(),
  fetchExerciseSourceCounts: jest.fn(),
}));

jest.mock('../lib/api', () => ({
  updateExercise: jest.fn(),
}));

// Isolates this screen's own list/filter logic from the form's
// implementation. babel-plugin-jest-hoist forbids referencing outer-scope
// variables inside jest.mock() factories, so react-native/react are
// require()'d inside it instead of relying on the file's top-level import.
/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-require-imports */
jest.mock('./ExerciseFormScreen', () => {
  const react = require('react');
  const { Text, TouchableOpacity } = require('react-native');
  return {
    ExerciseFormScreen: (props: any) =>
      react.createElement(
        react.Fragment,
        null,
        react.createElement(Text, { testID: 'mock-exercise-form-mode' }, props.mode),
        props.mode === 'edit'
          ? react.createElement(Text, { testID: 'mock-exercise-form-name' }, props.exercise.name)
          : react.createElement(
              Text,
              { testID: 'mock-exercise-form-initial-name' },
              props.initialName ?? '',
            ),
        react.createElement(
          TouchableOpacity,
          { testID: 'mock-exercise-form-done', onPress: props.onDone },
          react.createElement(Text, null, 'done'),
        ),
        react.createElement(
          TouchableOpacity,
          { testID: 'mock-exercise-form-cancel', onPress: props.onCancel },
          react.createElement(Text, null, 'cancel'),
        ),
      ),
  };
});
/* eslint-enable @typescript-eslint/no-explicit-any, @typescript-eslint/no-require-imports */

const mockUseAuth = useAuth as jest.Mock;
const mockFetchAllExercises = fetchAllExercises as jest.Mock;
const mockFetchExerciseSourceCounts = fetchExerciseSourceCounts as jest.Mock;
const mockInvalidateExerciseCache = invalidateExerciseCache as jest.Mock;
const mockUpdateExercise = updateExercise as jest.Mock;
const mockGoBack = jest.fn();
const mockNavigate = jest.fn();
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const navigation = { goBack: mockGoBack, navigate: mockNavigate } as any;

function renderScreen() {
  return render(
    <ProfileProvider>
      <ExerciseLibraryScreen navigation={navigation} route={{} as never} />
    </ProfileProvider>,
  );
}

// Deliberately different starting letters (B, M) so most tests exercise two
// distinct A-Z sections; a same-letter pair is used separately below for the
// within-section hairline-divider test.
const builtinRow = {
  id: 'ex-builtin',
  name: 'Barbell Bench Press',
  muscleGroup: 'chest',
  movementType: 'bilateral',
  loggingStyle: null,
  photoUrl: null,
  isActive: true,
  createdBy: null,
};
const mineRow = {
  id: 'ex-mine',
  name: 'My Curl Variation',
  muscleGroup: 'biceps',
  movementType: 'bilateral',
  loggingStyle: null,
  photoUrl: null,
  isActive: true,
  createdBy: 'user-1',
};

beforeEach(() => {
  mockShared.rows = [];
  mockShared.error = null;
  mockShared.makeOwn.mockReset();
  mockUseAuth.mockReturnValue({ user: { id: 'user-1' }, session: { access_token: 'token-1' } });
  mockUpdateExercise.mockReset();
  mockInvalidateExerciseCache.mockClear();
  mockFetchAllExercises.mockReset().mockResolvedValue([builtinRow, mineRow]);
  mockFetchExerciseSourceCounts.mockReset();
  mockFetchExerciseSourceCounts.mockResolvedValue({ all: 328, builtin: 245, mine: 12 });
  mockGoBack.mockClear();
  mockNavigate.mockClear();
});

// SectionList/VirtualizedList schedules a deferred internal setState (cell
// render bookkeeping) via a real setTimeout that can otherwise fire after a
// test ends. RNTL's automatic unmount runs in its own afterEach registered
// before any declared in this file, so flushing from an afterEach here
// would run too late, against an already-unmounted tree. Calling this at
// the end of each test instead, while the component is still mounted, lets
// the pending timer settle inside act() before RNTL's cleanup unmounts it.
async function settle() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 500));
  });
}

describe('ExerciseLibraryScreen', () => {
  it('loads and displays every matching exercise, grouped alphabetically', async () => {
    renderScreen();

    expect(await screen.findByTestId('exercise-item-ex-builtin')).toHaveTextContent(
      /Barbell Bench Press/,
    );
    expect(screen.getByTestId('exercise-item-ex-mine')).toHaveTextContent(/My Curl Variation/);
    expect(screen.getByTestId('exercise-library-section-B')).toHaveTextContent('B');
    expect(screen.getByTestId('exercise-library-section-M')).toHaveTextContent('M');
    expect(mockFetchAllExercises).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'user-1',
        search: '',
        muscleGroup: null,
        source: 'all',
      }),
    );
    await settle();
  });

  it('shows the centered "Exercise Library" title and hamburger on the shared AppHeader row', async () => {
    renderScreen();
    await screen.findByTestId('exercise-item-ex-builtin');

    expect(screen.getByTestId('exercise-library-header')).toBeTruthy();
    expect(screen.getByTestId('app-header-back')).toBeTruthy();
    expect(screen.getByText('Exercise Library')).toBeTruthy();
    await settle();
  });

  it('has no menu button: the side menu went, and its pages go back the way they came', async () => {
    await renderScreen();
    expect(await screen.findByTestId('app-header-back')).toBeTruthy();
    expect(screen.queryByTestId('exercise-library-open-menu')).toBeNull();
  });

  it('debounces search input before querying', async () => {
    renderScreen();
    await screen.findByTestId('exercise-item-ex-builtin');
    mockFetchAllExercises.mockClear();

    fireEvent.changeText(screen.getByTestId('exercise-search'), 'bench');

    await waitFor(() =>
      expect(mockFetchAllExercises).toHaveBeenCalledWith(
        expect.objectContaining({ search: 'bench' }),
      ),
    );
    await settle();
  });

  it('filters by muscle group in the list itself when one is chosen -- no new read', async () => {
    renderScreen();
    await screen.findByTestId('exercise-item-ex-builtin');
    mockFetchAllExercises.mockClear();

    fireEvent.press(screen.getByTestId('exercise-library-muscle-browse-chest'));

    // Only the chest exercise is left; the biceps one is gone, and nothing was fetched again.
    await waitFor(() => expect(screen.queryByTestId('exercise-item-ex-mine')).toBeNull());
    expect(screen.getByTestId('exercise-item-ex-builtin')).toBeTruthy();
    expect(mockFetchAllExercises).not.toHaveBeenCalled();
    await settle();
  });

  // Regression guard: the muscle-group filter row was sitting flush against
  // the search input above and the source-filter row below (each only
  // contributes margin on one side), reading as vertically cramped.
  it('gives the filter row vertical breathing room above and below', async () => {
    renderScreen();
    await screen.findByTestId('exercise-item-ex-builtin');

    const wrap = screen.getByTestId('exercise-library-filters-wrap');
    expect(StyleSheet.flatten(wrap.props.style).marginVertical).toBeGreaterThan(0);
    await settle();
  });

  it('filters by source when a category card is pressed', async () => {
    renderScreen();
    await screen.findByTestId('exercise-item-ex-builtin');
    mockFetchAllExercises.mockClear();

    fireEvent.press(screen.getByTestId('exercise-source-mine'));

    await waitFor(() =>
      expect(mockFetchAllExercises).toHaveBeenCalledWith(
        expect.objectContaining({ source: 'mine' }),
      ),
    );
    await settle();
  });

  it('keeps the list on screen while a filter changes -- no placeholders after the first load', async () => {
    renderScreen();
    await screen.findByTestId('exercise-item-ex-builtin');
    // The next read takes a moment: the list it replaces stays put meanwhile, never rebuilt.
    let finish: (rows: unknown[]) => void = () => undefined;
    mockFetchAllExercises.mockImplementationOnce(
      () => new Promise((resolve) => (finish = resolve)),
    );

    fireEvent.press(screen.getByTestId('exercise-source-mine'));

    expect(screen.queryByTestId('exercise-library-loading')).toBeNull();
    expect(screen.getByTestId('exercise-item-ex-builtin')).toBeTruthy();
    await act(async () => finish([]));
    await settle();
  });

  it('shows the real, independent total for each source category, never a fabricated count', async () => {
    renderScreen();

    expect(await screen.findByTestId('exercise-source-all-count')).toHaveTextContent(/328/);
    expect(screen.getByTestId('exercise-source-builtin-count')).toHaveTextContent(/245/);
    expect(screen.getByTestId('exercise-source-mine-count')).toHaveTextContent(/12/);
    await settle();
  });

  it('shows the real count of the current filtered view', async () => {
    mockFetchAllExercises.mockResolvedValue([builtinRow]);

    renderScreen();

    expect(await screen.findByTestId('exercise-library-count')).toHaveTextContent('1 exercise');
    await settle();
  });

  it('opens the create form when "New Exercise" is pressed', async () => {
    renderScreen();
    await screen.findByTestId('exercise-item-ex-builtin');

    fireEvent.press(screen.getByTestId('exercise-create-button'));

    expect(await screen.findByTestId('mock-exercise-form-mode')).toHaveTextContent('create');
    await settle();
  });

  it("opens the edit form for the user's own exercise from its (i)", async () => {
    renderScreen();
    await screen.findByTestId('exercise-item-ex-builtin');

    fireEvent.press(screen.getByTestId('exercise-info-ex-mine'));
    expect(screen.getByTestId('exercise-library-info-name')).toHaveTextContent('My Curl Variation');
    fireEvent.press(screen.getByTestId('exercise-library-info-edit'));

    expect(await screen.findByTestId('mock-exercise-form-mode')).toHaveTextContent('edit');
    expect(screen.getByTestId('mock-exercise-form-name')).toHaveTextContent('My Curl Variation');
    await settle();
  });

  it('opens a built-in on its Exercise Guide, and their own exercise on its own page', async () => {
    renderScreen();
    await screen.findByTestId('exercise-item-ex-builtin');

    // Every built-in is on the Exercise Guide (Harbir's call, 2026-12-05), PRs and Logs on it.
    fireEvent.press(screen.getByTestId('exercise-item-ex-builtin'));
    expect(screen.getByTestId('exercise-library-guide-page')).toBeTruthy();
    expect(mockNavigate).not.toHaveBeenCalled();
    fireEvent.press(screen.getByTestId('exercise-item-ex-mine'));
    expect(mockNavigate).toHaveBeenLastCalledWith('ProgressExerciseDetail', {
      exerciseId: 'ex-mine',
      exerciseName: 'My Curl Variation',
    });
    // A tap on the row is never the editor.
    expect(screen.queryByTestId('mock-exercise-form-mode')).toBeNull();
    await settle();
  });

  it('shows Built-in/Mine badges reflecting real ownership, never fabricated classifications', async () => {
    renderScreen();

    expect(await screen.findByTestId('exercise-item-ex-builtin')).toHaveTextContent(/Built-in/);
    expect(screen.getByTestId('exercise-item-ex-mine')).toHaveTextContent(/Mine/);
    await settle();
  });

  it("shows each row's muscle group, and says nothing of sides for a both-sides exercise", async () => {
    renderScreen();

    const row = await screen.findByTestId('exercise-item-ex-builtin');
    expect(row).toHaveTextContent(/Chest/);
    expect(row).not.toHaveTextContent(/Bilateral/);
    await settle();
  });

  it("shows a photo thumbnail, initial-letter fallback for one that doesn't have one -- like a contact photo", async () => {
    mockFetchAllExercises.mockResolvedValue([
      { ...builtinRow, photoUrl: 'https://example.com/machine.jpg' },
      mineRow,
    ]);
    renderScreen();
    await screen.findByTestId('exercise-item-ex-builtin');

    expect(screen.getByTestId('exercise-item-ex-builtin-photo-inner').props.source).toEqual({
      uri: 'https://example.com/machine.jpg',
    });
    // mineRow has no photo -- falls back to its own initial letter, not a blank tile.
    expect(screen.getByTestId('exercise-item-ex-mine-photo-inner')).toHaveTextContent('M');
    await settle();
  });

  it('returns to the list and refetches when the form reports done', async () => {
    renderScreen();
    await screen.findByTestId('exercise-item-ex-builtin');
    fireEvent.press(screen.getByTestId('exercise-create-button'));
    await screen.findByTestId('mock-exercise-form-mode');
    mockFetchAllExercises.mockClear();

    fireEvent.press(screen.getByTestId('mock-exercise-form-done'));

    expect(await screen.findByTestId('exercise-item-ex-builtin')).toBeTruthy();
    expect(mockFetchAllExercises).toHaveBeenCalled();
    await settle();
  });

  it('shows an error message with a working retry when the query fails', async () => {
    mockFetchAllExercises.mockReset().mockRejectedValueOnce(new Error('network error'));

    renderScreen();

    expect(await screen.findByTestId('exercise-library-error')).toHaveTextContent('network error');

    mockFetchAllExercises.mockResolvedValue([builtinRow, mineRow]);
    fireEvent.press(screen.getByTestId('exercise-library-error-retry'));

    expect(await screen.findByTestId('exercise-item-ex-builtin')).toBeTruthy();
    await settle();
  });

  it('shows an empty state when no exercises match the current filters', async () => {
    mockFetchAllExercises.mockResolvedValue([]);

    renderScreen();

    expect(await screen.findByTestId('exercise-library-empty')).toBeTruthy();
    await settle();
  });

  it("offers to create what's searched for when nothing is found, starting it with that name", async () => {
    renderScreen();
    await screen.findByTestId('exercise-item-ex-builtin');
    mockFetchAllExercises.mockResolvedValue([]);
    fireEvent.changeText(screen.getByTestId('exercise-search'), 'Zercher Squat');

    expect(await screen.findByTestId('exercise-library-empty')).toHaveTextContent(
      /Can't find it\?/,
    );
    expect(screen.getByText(/Nothing matches "Zercher Squat"/)).toBeTruthy();
    fireEvent.press(screen.getByTestId('exercise-library-empty-create'));
    expect(screen.getByTestId('mock-exercise-form-mode')).toHaveTextContent('create');
    expect(screen.getByTestId('mock-exercise-form-initial-name')).toHaveTextContent(
      'Zercher Squat',
    );
    await settle();
  });
});

describe('ExerciseLibraryScreen -- one page, the sources, New Exercise in the header', () => {
  it('is one page with no cards: its large title, search, filters and sources scroll with the rows', async () => {
    renderScreen();
    await screen.findByTestId('exercise-item-ex-builtin');

    expect(screen.UNSAFE_queryAllByType(AppCard)).toHaveLength(0);
    const browse = within(screen.getByTestId('exercise-library-browse'));
    expect(browse.getByTestId('exercise-search')).toBeTruthy();
    expect(browse.getByTestId('exercise-source-all')).toBeTruthy();
    // One list: everything above the rows is its header.
    const list = within(screen.getByTestId('exercise-library-list-section'));
    expect(list.getByTestId('exercise-library-title')).toHaveTextContent('Exercise Library');
    expect(list.getByTestId('exercise-search')).toBeTruthy();
    expect(list.getByTestId('exercise-library-count')).toBeTruthy();
    expect(list.getByTestId('exercise-item-ex-builtin')).toBeTruthy();
    // The bar keeps Back, with the title's small echo waiting to fade in as the list scrolls.
    expect(screen.getByTestId('app-header-back')).toBeTruthy();
    expect(
      screen.getByTestId('exercise-library-header-small-title', { includeHiddenElements: true }),
    ).toBeTruthy();
    await settle();
  });

  it('puts a named New Exercise "+" in the header, next to the menu', async () => {
    renderScreen();
    await screen.findByTestId('exercise-item-ex-builtin');

    expect(screen.getByTestId('exercise-create-button').props.accessibilityLabel).toBe(
      'New Exercise',
    );
    await settle();
  });

  it('shows the muscle group and movement type as one muted line, not tag chips', async () => {
    renderScreen();
    const row = await screen.findByTestId('exercise-item-ex-builtin');

    expect(row).toHaveTextContent(/Chest/);
    expect(row).not.toHaveTextContent(/Bilateral/);
    await settle();
  });

  it('says whose each exercise is under its name, in plain words', async () => {
    renderScreen();
    await screen.findByTestId('exercise-item-ex-builtin');

    expect(screen.getByTestId('exercise-item-ex-mine')).toHaveTextContent(/· Mine/);
    expect(screen.getByTestId('exercise-item-ex-builtin')).toHaveTextContent(/· Built-in/);
    await settle();
  });

  it('gives every row an (i) on its right instead of a chevron', async () => {
    renderScreen();
    await screen.findByTestId('exercise-item-ex-builtin');

    expect(screen.getByTestId('exercise-info-ex-builtin')).toBeTruthy();
    expect(screen.getByTestId('exercise-info-ex-mine')).toBeTruthy();
    const chevrons = screen
      .UNSAFE_queryAllByType(Feather)
      .filter((icon) => icon.props.name === 'chevron-right');
    expect(chevrons).toHaveLength(0);
    await settle();
  });

  it("opens How to Do It from the row's About action, for VoiceOver, which can't reach the (i) inside the row", async () => {
    renderScreen();
    const row = await screen.findByTestId('exercise-item-ex-builtin');

    expect(row.props.accessibilityActions).toContainEqual({
      name: 'info',
      label: expect.stringMatching(/^About /),
    });
    fireEvent(row, 'accessibilityAction', { nativeEvent: { actionName: 'info' } });

    expect(screen.getByTestId('exercise-library-guide-page')).toBeTruthy();
    expect(mockNavigate).not.toHaveBeenCalled();
    await settle();
  });

  it('opens a built-in’s How to Do It from its (i), without opening its page', async () => {
    renderScreen();
    await screen.findByTestId('exercise-item-ex-builtin');

    fireEvent.press(screen.getByTestId('exercise-info-ex-builtin'));
    expect(screen.getByTestId('exercise-library-guide-page')).toBeTruthy();
    expect(mockNavigate).not.toHaveBeenCalled();
    await settle();
  });

  it('shows All / Built-in / Mine with their real totals in mono, the selected one in full ink', async () => {
    renderScreen();
    const all = await screen.findByTestId('exercise-source-all');

    expect(all.props.accessibilityLabel).toBe('All, 328 exercises');
    expect(all.props.accessibilityState.selected).toBe(true);
    expect(StyleSheet.flatten(within(all).getByText('All').props.style).color).toBe(
      colors.textPrimary,
    );
    expect(screen.getByTestId('exercise-source-all-count')).toHaveTextContent('328');
    const mine = screen.getByTestId('exercise-source-mine');
    expect(mine.props.accessibilityState.selected).toBe(false);
    expect(StyleSheet.flatten(within(mine).getByText('Mine').props.style).color).toBe(
      colors.textSecondary,
    );
    await settle();
  });

  it('moves the selected tab when another source is pressed', async () => {
    renderScreen();
    await screen.findByTestId('exercise-item-ex-builtin');

    fireEvent.press(screen.getByTestId('exercise-source-mine'));

    expect(screen.getByTestId('exercise-source-mine').props.accessibilityState.selected).toBe(true);
    expect(screen.getByTestId('exercise-source-all').props.accessibilityState.selected).toBe(false);
    await settle();
  });

  it('gives each source tab a comfortable touch target', async () => {
    renderScreen();
    await screen.findByTestId('exercise-item-ex-builtin');

    expect(
      StyleSheet.flatten(screen.getByTestId('exercise-source-all').props.style).minHeight,
    ).toBeGreaterThanOrEqual(44);
    await settle();
  });

  it('renders no bare text outside <Text>', async () => {
    renderScreen();
    await screen.findByTestId('exercise-item-ex-builtin');

    expectNoBareText();
    await settle();
  });
});

describe('ExerciseLibraryScreen -- deleting your own exercises', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  function answer(button: 'Delete' | 'Keep it') {
    return jest.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons) => {
      buttons?.find((b) => b.text === button)?.onPress?.();
    });
  }

  function deleteAction(testID: string) {
    fireEvent(screen.getByTestId(testID), 'accessibilityAction', {
      nativeEvent: { actionName: 'delete' },
    });
  }

  it('offers Delete on their own exercises, by swipe or for assistive tech -- never on a built-in', async () => {
    renderScreen();
    await screen.findByTestId('exercise-item-ex-mine');

    expect(screen.getByTestId('exercise-swipe-ex-mine')).toBeTruthy();
    expect(screen.getByTestId('exercise-item-ex-mine').props.accessibilityActions).toContainEqual({
      name: 'delete',
      label: 'Delete',
    });
    expect(screen.queryByTestId('exercise-swipe-ex-builtin')).toBeNull();
    expect(
      screen
        .getByTestId('exercise-item-ex-builtin')
        .props.accessibilityActions.map((action: { name: string }) => action.name),
    ).not.toContain('delete');
    await settle();
  });

  it('asks first, then deletes it as the form does, keeping past workouts', async () => {
    const alert = answer('Delete');
    mockUpdateExercise.mockResolvedValue({ ...mineRow, isActive: false });
    renderScreen();
    await screen.findByTestId('exercise-item-ex-mine');
    await waitFor(() =>
      expect(screen.getByTestId('exercise-source-mine-count')).toHaveTextContent('12'),
    );

    await act(async () => {
      deleteAction('exercise-item-ex-mine');
    });

    expect(alert).toHaveBeenCalledWith(
      'Delete My Curl Variation?',
      'It leaves your library. Past workouts keep their history.',
      expect.any(Array),
    );
    // Deactivated -- never removed, so every past workout keeps it.
    expect(mockUpdateExercise).toHaveBeenCalledWith('token-1', 'ex-mine', { isActive: false });
    expect(mockInvalidateExerciseCache).toHaveBeenCalledWith('user-1');
    await waitFor(() => expect(screen.queryByTestId('exercise-item-ex-mine')).toBeNull());
    expect(screen.getByTestId('exercise-item-ex-builtin')).toBeTruthy();
    expect(screen.getByTestId('exercise-source-mine-count')).toHaveTextContent('11');
    await settle();
  });

  it('deletes nothing when they keep it', async () => {
    answer('Keep it');
    renderScreen();
    await screen.findByTestId('exercise-item-ex-mine');

    await act(async () => {
      deleteAction('exercise-item-ex-mine');
    });

    expect(mockUpdateExercise).not.toHaveBeenCalled();
    expect(screen.getByTestId('exercise-item-ex-mine')).toBeTruthy();
    await settle();
  });

  it('keeps the exercise and says why when it cannot be deleted', async () => {
    const alert = answer('Delete');
    mockUpdateExercise.mockRejectedValue(new Error('network down'));
    renderScreen();
    await screen.findByTestId('exercise-item-ex-mine');

    await act(async () => {
      deleteAction('exercise-item-ex-mine');
    });

    expect(alert).toHaveBeenCalledWith("Couldn't delete My Curl Variation", 'network down');
    expect(screen.getByTestId('exercise-item-ex-mine')).toBeTruthy();
    await settle();
  });
});

describe('ExerciseLibraryScreen -- shared libraries', () => {
  const friendsRow = {
    id: 'ex-sams',
    name: 'Seated Row',
    muscleGroup: 'back',
    movementType: 'bilateral',
    loggingStyle: null,
    photoUrl: null,
    gym: 'Fit4Less Downtown',
    attachment: 'V-handle',
    isActive: true,
    createdBy: 'sam',
    shared: { source: 'friend', ownerId: 'sam', ownerName: 'Sam', inLibrary: false },
  };
  const coachRow = {
    ...friendsRow,
    id: 'ex-coach',
    name: 'Hack Squat',
    createdBy: 'coach',
    shared: { source: 'trainer', ownerId: 'coach', ownerName: 'Coach', inLibrary: false },
  };

  it("passes what's shared to the list and the tab counts", async () => {
    mockShared.rows = [coachRow, friendsRow];
    renderScreen();

    await screen.findByTestId('exercise-item-ex-builtin');
    expect(mockFetchAllExercises).toHaveBeenCalledWith(
      expect.objectContaining({ shared: [coachRow, friendsRow] }),
    );
    expect(mockFetchExerciseSourceCounts).toHaveBeenCalledWith('user-1', [coachRow, friendsRow]);
  });

  it("marks a trainer's exercise, which opens nothing and can't be edited or deleted", async () => {
    mockFetchAllExercises.mockResolvedValue([coachRow]);
    renderScreen();

    const row = await screen.findByTestId('exercise-item-ex-coach');
    expect(row).toHaveTextContent(/· Trainer/);
    expect(row).toHaveTextContent(/From Coach/);
    expect(screen.queryByTestId('exercise-edit-ex-coach')).toBeNull();
    expect(screen.queryByTestId('exercise-swipe-ex-coach')).toBeNull();
    fireEvent.press(row);
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it("shows a friend's exercise as theirs -- whose it is, with nothing to copy or edit", async () => {
    mockFetchAllExercises.mockResolvedValue([friendsRow]);
    renderScreen();

    fireEvent.press(screen.getByTestId('exercise-source-friends'));

    expect(await screen.findByTestId('exercise-item-ex-sams')).toHaveTextContent(/From Sam/);
    expect(screen.queryByTestId('exercise-add-ex-sams')).toBeNull();
    expect(screen.queryByTestId('exercise-edit-ex-sams')).toBeNull();
    expect(mockShared.makeOwn).not.toHaveBeenCalled();
  });

  it('picks one friend from a searchable list in place of a count, and keeps the count elsewhere', async () => {
    const lisasRow = {
      ...friendsRow,
      id: 'ex-lisas',
      name: 'Leg Press',
      createdBy: 'lisa',
      shared: { source: 'friend', ownerId: 'lisa', ownerName: 'Lisa', inLibrary: false },
    };
    mockShared.rows = [friendsRow, lisasRow, coachRow];
    mockFetchAllExercises.mockResolvedValue([friendsRow, lisasRow]);
    renderScreen();

    expect(await screen.findByTestId('exercise-library-count')).toBeTruthy();
    fireEvent.press(screen.getByTestId('exercise-source-friends'));

    await screen.findByTestId('exercise-item-ex-lisas');
    expect(screen.queryByTestId('exercise-library-count')).toBeNull();
    // One row, not a chip a friend: everyone's, until one is picked.
    expect(screen.getByTestId('exercise-friend-filter')).toHaveTextContent(/All Friends/);
    expect(screen.getByTestId('exercise-item-ex-sams')).toBeTruthy();

    fireEvent.press(screen.getByTestId('exercise-friend-filter'));
    // Only the people you follow -- not your trainer -- A-Z, each with what they share.
    const list = screen.getByTestId('exercise-friend-filter-list');
    expect(list).toHaveTextContent(/All Friends.*2 friends.*Lisa.*1 exercise.*Sam.*1 exercise/);
    expect(list).not.toHaveTextContent(/Coach/);

    // Searched by name, as it's typed.
    fireEvent.changeText(screen.getByTestId('exercise-friend-filter-search'), 'SAM');
    expect(screen.queryByTestId('exercise-friend-filter-lisa')).toBeNull();
    fireEvent.press(screen.getByTestId('exercise-friend-filter-sam'));

    expect(screen.getByTestId('exercise-friend-filter')).toHaveTextContent(/Sam/);
    expect(screen.getByTestId('exercise-item-ex-sams')).toBeTruthy();
    expect(screen.queryByTestId('exercise-item-ex-lisas')).toBeNull();

    // A name nobody has says so.
    fireEvent.press(screen.getByTestId('exercise-friend-filter'));
    fireEvent.changeText(screen.getByTestId('exercise-friend-filter-search'), 'zed');
    expect(screen.getByTestId('exercise-friend-filter-no-match')).toHaveTextContent(
      'No friends named "zed"',
    );

    // Show All brings everyone's back in one tap.
    fireEvent.press(screen.getByTestId('exercise-friend-filter-clear'));
    expect(screen.getByTestId('exercise-item-ex-lisas')).toBeTruthy();
  });

  it('says what the Friends tab is for while nothing is there', async () => {
    mockFetchAllExercises.mockResolvedValue([]);
    renderScreen();

    fireEvent.press(screen.getByTestId('exercise-source-friends'));

    expect(await screen.findByTestId('exercise-library-empty')).toHaveTextContent(
      'Nothing from friends yet',
    );
  });

  it("shows the Friends tab's own error when what's shared can't be read", async () => {
    mockShared.error = 'Network request failed';
    renderScreen();

    fireEvent.press(screen.getByTestId('exercise-source-friends'));

    expect(await screen.findByTestId('exercise-library-error')).toHaveTextContent(
      /Network request failed/,
    );
  });
});
