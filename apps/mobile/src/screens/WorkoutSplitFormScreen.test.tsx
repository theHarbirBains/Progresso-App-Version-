import { StyleSheet } from 'react-native';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { createGestureController } from 'react-native-gesture-handler/jest-utils';
import { useAuth } from '../auth/AuthProvider';
import { AppCard } from '../design/AppCard';
import { updateMyProfile } from '../lib/api';
import { ProfileProvider } from '../profile/ProfileProvider';
import { DEFAULT_WORKOUT_THEME } from '../theme/accentColor';
import {
  createWorkoutSplit,
  createWorkoutSplitDay,
  deleteWorkoutSplitDay,
  fetchWorkoutSplitDetail,
  renameWorkoutSplit,
  renameWorkoutSplitDay,
  reorderWorkoutSplitDays,
  setWorkoutSplitDayMuscleGroups,
} from '../workouts/workoutSplitQueries';
import { fetchPlansForDays } from '../workouts/splitPlanQueries';
import { WorkoutSplitFormScreen } from './WorkoutSplitFormScreen';

jest.mock('../auth/AuthProvider', () => ({
  useAuth: jest.fn(),
}));

jest.mock('../lib/api', () => ({
  updateMyProfile: jest.fn(),
}));

jest.mock('../profile/profileQueries', () => ({
  fetchMyProfile: jest.fn().mockResolvedValue({
    id: 'user-1',
    displayName: null,
    username: null,
    weightUnit: 'kg',
    workoutAccentColor: null,
    nutritionAccentColor: null,
    activeWorkoutSplitId: null,
  }),
}));

// A trainer making a client's split: made the client's active one through the database.
const mockSetClientActiveSplit = jest.fn();
jest.mock('../trainer/clientSplit', () => ({
  setClientActiveSplit: (...args: unknown[]) => mockSetClientActiveSplit(...args),
}));

// Each day's planned exercises (none unless a test says so).
jest.mock('../workouts/splitPlanQueries', () => ({
  fetchPlansForDays: jest.fn(),
}));

jest.mock('../workouts/workoutSplitQueries', () => ({
  fetchWorkoutSplitDetail: jest.fn(),
  createWorkoutSplit: jest.fn(),
  renameWorkoutSplit: jest.fn(),
  createWorkoutSplitDay: jest.fn(),
  renameWorkoutSplitDay: jest.fn(),
  deleteWorkoutSplitDay: jest.fn(),
  reorderWorkoutSplitDays: jest.fn(),
  setWorkoutSplitDayMuscleGroups: jest.fn(),
}));

const mockUseAuth = useAuth as jest.Mock;
const mockUpdateMyProfile = updateMyProfile as jest.Mock;
const mockFetchWorkoutSplitDetail = fetchWorkoutSplitDetail as jest.Mock;
const mockCreateWorkoutSplit = createWorkoutSplit as jest.Mock;
const mockRenameWorkoutSplit = renameWorkoutSplit as jest.Mock;
const mockCreateWorkoutSplitDay = createWorkoutSplitDay as jest.Mock;
const mockRenameWorkoutSplitDay = renameWorkoutSplitDay as jest.Mock;
const mockDeleteWorkoutSplitDay = deleteWorkoutSplitDay as jest.Mock;
const mockReorderWorkoutSplitDays = reorderWorkoutSplitDays as jest.Mock;
const mockSetWorkoutSplitDayMuscleGroups = setWorkoutSplitDayMuscleGroups as jest.Mock;

const mockGoBack = jest.fn();
const mockSetParams = jest.fn();
const mockNavigate = jest.fn();
const mockFetchPlansForDays = fetchPlansForDays as jest.Mock;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const navigation: any = {
  goBack: mockGoBack,
  setParams: mockSetParams,
  navigate: mockNavigate,
  addListener: jest.fn(() => jest.fn()),
};

beforeEach(() => {
  mockUseAuth.mockReturnValue({
    user: { id: 'user-1' },
    session: { access_token: 'token-123' },
  });
  mockFetchWorkoutSplitDetail.mockReset();
  mockCreateWorkoutSplit.mockReset();
  mockRenameWorkoutSplit.mockReset().mockResolvedValue(undefined);
  mockCreateWorkoutSplitDay.mockReset();
  mockRenameWorkoutSplitDay.mockReset().mockResolvedValue(undefined);
  mockDeleteWorkoutSplitDay.mockReset().mockResolvedValue(undefined);
  mockReorderWorkoutSplitDays.mockReset().mockResolvedValue(undefined);
  mockSetWorkoutSplitDayMuscleGroups.mockReset().mockResolvedValue(undefined);
  mockUpdateMyProfile.mockReset().mockResolvedValue(undefined);
  mockGoBack.mockClear();
  mockSetParams.mockClear();
  mockNavigate.mockClear();
  mockFetchPlansForDays.mockReset().mockResolvedValue(new Map());
});

describe('WorkoutSplitFormScreen -- create mode (no splitId)', () => {
  const route = { params: {} } as never;

  it('shows only the steps, the name field and a Create button', async () => {
    render(<WorkoutSplitFormScreen navigation={navigation} route={route} />, {
      wrapper: ProfileProvider,
    });

    expect(await screen.findByTestId('workout-split-form-name')).toBeTruthy();
    expect(screen.getByTestId('workout-split-form-create')).toBeTruthy();
    expect(screen.queryByTestId('workout-split-form-add-day')).toBeNull();
    // Naming it first; exercises and sets are the optional last step.
    expect(screen.getByTestId('workout-split-form-step-1').props.accessibilityLabel).toBe(
      'Step 1, Name it: now',
    );
    expect(screen.getByTestId('workout-split-form-step-3').props.accessibilityLabel).toBe(
      'Step 3, Exercises & sets, optional: next',
    );
  });

  it('disables Create until a name is entered', async () => {
    render(<WorkoutSplitFormScreen navigation={navigation} route={route} />, {
      wrapper: ProfileProvider,
    });

    expect(
      (await screen.findByTestId('workout-split-form-create')).props.accessibilityState?.disabled,
    ).toBe(true);
  });

  it('creates the split and switches into edit mode via setParams', async () => {
    mockCreateWorkoutSplit.mockResolvedValue({ id: 'split-1', name: 'PPL' });

    render(<WorkoutSplitFormScreen navigation={navigation} route={route} />, {
      wrapper: ProfileProvider,
    });
    fireEvent.changeText(await screen.findByTestId('workout-split-form-name'), 'PPL');
    fireEvent.press(screen.getByTestId('workout-split-form-create'));

    await waitFor(() => expect(mockCreateWorkoutSplit).toHaveBeenCalledWith('user-1', 'PPL'));
    expect(mockSetParams).toHaveBeenCalledWith({ splitId: 'split-1' });
  });

  it('does not activate the new split by default', async () => {
    mockCreateWorkoutSplit.mockResolvedValue({ id: 'split-1', name: 'PPL' });

    render(<WorkoutSplitFormScreen navigation={navigation} route={route} />, {
      wrapper: ProfileProvider,
    });
    fireEvent.changeText(await screen.findByTestId('workout-split-form-name'), 'PPL');
    fireEvent.press(screen.getByTestId('workout-split-form-create'));

    await waitFor(() => expect(mockCreateWorkoutSplit).toHaveBeenCalled());
    expect(mockUpdateMyProfile).not.toHaveBeenCalled();
  });
});

describe('WorkoutSplitFormScreen -- create mode with activateOnCreate', () => {
  const route = { params: { activateOnCreate: true } } as never;

  it('activates the new split immediately after creating it', async () => {
    mockCreateWorkoutSplit.mockResolvedValue({ id: 'split-1', name: 'My Training' });

    render(<WorkoutSplitFormScreen navigation={navigation} route={route} />, {
      wrapper: ProfileProvider,
    });
    fireEvent.changeText(await screen.findByTestId('workout-split-form-name'), 'My Training');
    fireEvent.press(screen.getByTestId('workout-split-form-create'));

    await waitFor(() =>
      expect(mockUpdateMyProfile).toHaveBeenCalledWith('token-123', {
        activeWorkoutSplitId: 'split-1',
      }),
    );
    expect(mockSetParams).toHaveBeenCalledWith({ splitId: 'split-1' });
  });

  it("makes a trainer's new split the client's own, and the client's active split -- never the trainer's", async () => {
    mockCreateWorkoutSplit.mockResolvedValue({ id: 'split-9', name: 'Strength' });
    mockSetClientActiveSplit.mockReset().mockResolvedValue(undefined);
    const clientRoute = {
      params: { activateOnCreate: true, forClient: { id: 'client-1', name: 'Sam' } },
    } as never;

    render(<WorkoutSplitFormScreen navigation={navigation} route={clientRoute} />, {
      wrapper: ProfileProvider,
    });
    expect(await screen.findByText("Sam's Split")).toBeTruthy();
    fireEvent.changeText(screen.getByTestId('workout-split-form-name'), 'Strength');
    fireEvent.press(screen.getByTestId('workout-split-form-create'));

    await waitFor(() =>
      expect(mockSetClientActiveSplit).toHaveBeenCalledWith('client-1', 'split-9'),
    );
    expect(mockCreateWorkoutSplit).toHaveBeenCalledWith('client-1', 'Strength');
    expect(mockUpdateMyProfile).not.toHaveBeenCalled();
  });
});

describe('WorkoutSplitFormScreen -- edit mode', () => {
  const route = { params: { splitId: 'split-1' } } as never;

  beforeEach(() => {
    mockFetchWorkoutSplitDetail.mockResolvedValue({
      id: 'split-1',
      name: 'PPL - Hypertrophy',
      days: [
        { id: 'day-push', name: 'Push', orderIndex: 1, muscleGroups: ['chest'] },
        { id: 'day-pull', name: 'Pull', orderIndex: 2, muscleGroups: [] },
      ],
    });
  });

  it('loads and displays the split name and its days', async () => {
    render(<WorkoutSplitFormScreen navigation={navigation} route={route} />, {
      wrapper: ProfileProvider,
    });

    expect(await screen.findByTestId('workout-split-form-name')).toHaveProp(
      'value',
      'PPL - Hypertrophy',
    );
    expect(screen.getByTestId('workout-split-day-day-push')).toBeTruthy();
    expect(screen.getByTestId('workout-split-day-day-pull')).toBeTruthy();
  });

  it('renames the split on blur', async () => {
    render(<WorkoutSplitFormScreen navigation={navigation} route={route} />, {
      wrapper: ProfileProvider,
    });
    await screen.findByTestId('workout-split-form-name');

    fireEvent.changeText(screen.getByTestId('workout-split-form-name'), 'New Name');
    fireEvent(screen.getByTestId('workout-split-form-name'), 'blur');

    await waitFor(() => expect(mockRenameWorkoutSplit).toHaveBeenCalledWith('split-1', 'New Name'));
  });

  it('adds a new day', async () => {
    mockCreateWorkoutSplitDay.mockResolvedValue({
      id: 'day-legs',
      name: 'Day 3',
      orderIndex: 3,
      muscleGroups: [],
    });

    render(<WorkoutSplitFormScreen navigation={navigation} route={route} />, {
      wrapper: ProfileProvider,
    });
    await screen.findByTestId('workout-split-form-add-day');

    fireEvent.press(screen.getByTestId('workout-split-form-add-day'));

    await waitFor(() =>
      expect(mockCreateWorkoutSplitDay).toHaveBeenCalledWith('split-1', 'Day 3', 3),
    );
    expect(await screen.findByTestId('workout-split-day-day-legs')).toBeTruthy();
  });

  it('renames a day on blur', async () => {
    render(<WorkoutSplitFormScreen navigation={navigation} route={route} />, {
      wrapper: ProfileProvider,
    });
    await screen.findByTestId('workout-split-day-name-day-push');

    fireEvent.changeText(screen.getByTestId('workout-split-day-name-day-push'), 'Upper A');
    fireEvent(screen.getByTestId('workout-split-day-name-day-push'), 'blur');

    await waitFor(() =>
      expect(mockRenameWorkoutSplitDay).toHaveBeenCalledWith('day-push', 'Upper A'),
    );
  });

  it('allows an arbitrary custom day name and never sends it as a muscle group', async () => {
    render(<WorkoutSplitFormScreen navigation={navigation} route={route} />, {
      wrapper: ProfileProvider,
    });
    await screen.findByTestId('workout-split-day-name-day-push');

    fireEvent.changeText(
      screen.getByTestId('workout-split-day-name-day-push'),
      'Shoulders and Arms',
    );
    fireEvent(screen.getByTestId('workout-split-day-name-day-push'), 'blur');

    await waitFor(() =>
      expect(mockRenameWorkoutSplitDay).toHaveBeenCalledWith('day-push', 'Shoulders and Arms'),
    );
    // Renaming a day is a completely separate call from setting its muscle
    // groups -- the day name is never translated into a split_muscle_group.
    expect(mockSetWorkoutSplitDayMuscleGroups).not.toHaveBeenCalled();
  });

  it('reverts the display to the last confirmed name when a day name is cleared to blank on blur', async () => {
    render(<WorkoutSplitFormScreen navigation={navigation} route={route} />, {
      wrapper: ProfileProvider,
    });
    await screen.findByTestId('workout-split-day-name-day-push');

    fireEvent.changeText(screen.getByTestId('workout-split-day-name-day-push'), '');
    fireEvent(screen.getByTestId('workout-split-day-name-day-push'), 'blur');

    await waitFor(() =>
      expect(screen.getByTestId('workout-split-day-name-day-push')).toHaveProp('value', 'Push'),
    );
    // A blank name is never persisted.
    expect(mockRenameWorkoutSplitDay).not.toHaveBeenCalled();
  });

  it('removes a day', async () => {
    render(<WorkoutSplitFormScreen navigation={navigation} route={route} />, {
      wrapper: ProfileProvider,
    });
    await screen.findByTestId('workout-split-day-remove-day-pull');

    fireEvent.press(screen.getByTestId('workout-split-day-remove-day-pull'));

    await waitFor(() => expect(mockDeleteWorkoutSplitDay).toHaveBeenCalledWith('day-pull'));
    expect(screen.queryByTestId('workout-split-day-day-pull')).toBeNull();
  });

  it("reorders days by their grip -- VoiceOver's Move Down here, a hold and drag by hand", async () => {
    render(<WorkoutSplitFormScreen navigation={navigation} route={route} />, {
      wrapper: ProfileProvider,
    });
    await screen.findByTestId('workout-split-day-grip-day-push');
    // The arrows went: the grip moves a day.
    expect(screen.queryByTestId('workout-split-day-down-day-push')).toBeNull();

    fireEvent(screen.getByTestId('workout-split-day-grip-day-push'), 'accessibilityAction', {
      nativeEvent: { actionName: 'moveDown' },
    });

    await waitFor(() =>
      expect(mockReorderWorkoutSplitDays).toHaveBeenCalledWith('split-1', [
        { id: 'day-pull', name: 'Pull' },
        { id: 'day-push', name: 'Push' },
      ]),
    );
  });

  it('shrinks every day to its name while one is held, and opens them again when let go', async () => {
    render(<WorkoutSplitFormScreen navigation={navigation} route={route} />, {
      wrapper: ProfileProvider,
    });
    await screen.findByTestId('workout-split-day-name-day-push');

    const held = createGestureController('workout-split-day-grip-day-push-hold');
    held.begin({ absoluteY: 300 });
    held.activate({ absoluteY: 300 });
    await act(async () => {});
    expect(screen.queryByTestId('workout-split-day-name-day-push')).toBeNull();
    expect(screen.queryByTestId('workout-split-day-remove-day-pull')).toBeNull();

    held.end({ absoluteY: 300 });
    await act(async () => {});
    expect(screen.getByTestId('workout-split-day-name-day-push')).toBeTruthy();
    // Let go where it was: nothing to save.
    expect(mockReorderWorkoutSplitDays).not.toHaveBeenCalled();
  });

  it('offers the first day only Move Down, and the last only Move Up', async () => {
    render(<WorkoutSplitFormScreen navigation={navigation} route={route} />, {
      wrapper: ProfileProvider,
    });
    await screen.findByTestId('workout-split-day-grip-day-push');

    expect(
      screen.getByTestId('workout-split-day-grip-day-push').props.accessibilityActions,
    ).toEqual([{ name: 'moveDown', label: 'Move down' }]);
    expect(
      screen.getByTestId('workout-split-day-grip-day-pull').props.accessibilityActions,
    ).toEqual([{ name: 'moveUp', label: 'Move up' }]);
  });

  it('toggles a muscle group on a day', async () => {
    render(<WorkoutSplitFormScreen navigation={navigation} route={route} />, {
      wrapper: ProfileProvider,
    });
    await screen.findByTestId('workout-split-day-day-pull-muscle-back');

    fireEvent.press(screen.getByTestId('workout-split-day-day-pull-muscle-back'));

    await waitFor(() =>
      expect(mockSetWorkoutSplitDayMuscleGroups).toHaveBeenCalledWith('day-pull', ['back']),
    );
  });

  it('persists "Shoulders" as a single general muscle group, not a day-name-derived value', async () => {
    render(<WorkoutSplitFormScreen navigation={navigation} route={route} />, {
      wrapper: ProfileProvider,
    });
    await screen.findByTestId('workout-split-day-day-push-muscle-shoulders');

    fireEvent.press(screen.getByTestId('workout-split-day-day-push-muscle-shoulders'));

    await waitFor(() =>
      expect(mockSetWorkoutSplitDayMuscleGroups).toHaveBeenCalledWith('day-push', [
        'chest',
        'shoulders',
      ]),
    );
  });

  it('keeps Biceps, Triceps, and Forearms as independently toggleable groups', async () => {
    render(<WorkoutSplitFormScreen navigation={navigation} route={route} />, {
      wrapper: ProfileProvider,
    });
    await screen.findByTestId('workout-split-day-day-pull-muscle-biceps');

    fireEvent.press(screen.getByTestId('workout-split-day-day-pull-muscle-biceps'));
    await waitFor(() =>
      expect(mockSetWorkoutSplitDayMuscleGroups).toHaveBeenLastCalledWith('day-pull', ['biceps']),
    );

    fireEvent.press(screen.getByTestId('workout-split-day-day-pull-muscle-triceps'));
    await waitFor(() =>
      expect(mockSetWorkoutSplitDayMuscleGroups).toHaveBeenLastCalledWith('day-pull', [
        'biceps',
        'triceps',
      ]),
    );

    fireEvent.press(screen.getByTestId('workout-split-day-day-pull-muscle-forearms'));
    await waitFor(() =>
      expect(mockSetWorkoutSplitDayMuscleGroups).toHaveBeenLastCalledWith('day-pull', [
        'biceps',
        'triceps',
        'forearms',
      ]),
    );
  });

  it('untoggles an already-selected muscle group', async () => {
    render(<WorkoutSplitFormScreen navigation={navigation} route={route} />, {
      wrapper: ProfileProvider,
    });
    await screen.findByTestId('workout-split-day-day-push-muscle-chest');

    fireEvent.press(screen.getByTestId('workout-split-day-day-push-muscle-chest'));

    await waitFor(() =>
      expect(mockSetWorkoutSplitDayMuscleGroups).toHaveBeenCalledWith('day-push', []),
    );
  });

  it('shows a "Done" button that goes back when this is not the activateOnCreate flow', async () => {
    render(<WorkoutSplitFormScreen navigation={navigation} route={route} />, {
      wrapper: ProfileProvider,
    });
    await screen.findByTestId('workout-split-form-done');

    expect(screen.getByTestId('workout-split-form-done')).toHaveTextContent('Done');
    fireEvent.press(screen.getByTestId('workout-split-form-done'));

    expect(mockGoBack).toHaveBeenCalled();
  });

  it('goes back when Back is pressed', async () => {
    render(<WorkoutSplitFormScreen navigation={navigation} route={route} />, {
      wrapper: ProfileProvider,
    });
    await screen.findByTestId('workout-split-form-back');

    fireEvent.press(screen.getByTestId('workout-split-form-back'));

    expect(mockGoBack).toHaveBeenCalled();
  });

  it('shows a load error without crashing', async () => {
    mockFetchWorkoutSplitDetail.mockRejectedValue(new Error('network down'));

    render(<WorkoutSplitFormScreen navigation={navigation} route={route} />, {
      wrapper: ProfileProvider,
    });

    expect(await screen.findByTestId('workout-split-form-error')).toHaveTextContent('network down');
  });
});

describe('WorkoutSplitFormScreen -- edit mode reached via activateOnCreate', () => {
  const route = { params: { splitId: 'split-1', activateOnCreate: true } } as never;

  it('labels the finishing button "Create Split" instead of "Done"', async () => {
    mockFetchWorkoutSplitDetail.mockResolvedValue({
      id: 'split-1',
      name: 'My Training',
      days: [{ id: 'day-push', name: 'Push', orderIndex: 1, muscleGroups: [] }],
    });

    render(<WorkoutSplitFormScreen navigation={navigation} route={route} />, {
      wrapper: ProfileProvider,
    });

    expect(await screen.findByTestId('workout-split-form-done')).toHaveTextContent('Create Split');
    fireEvent.press(screen.getByTestId('workout-split-form-done'));
    expect(mockGoBack).toHaveBeenCalled();
  });
});

describe('WorkoutSplitFormScreen -- shared controls, days as blocks', () => {
  const route = { params: { splitId: 'split-1' } } as never;

  beforeEach(() => {
    mockFetchWorkoutSplitDetail.mockResolvedValue({
      id: 'split-1',
      name: 'PPL - Hypertrophy',
      days: [
        { id: 'day-push', name: 'Push', orderIndex: 1, muscleGroups: ['chest'] },
        { id: 'day-pull', name: 'Pull', orderIndex: 2, muscleGroups: [] },
      ],
    });
  });

  it('shows each day as a widget of its own, by its name -- never numbered', async () => {
    render(<WorkoutSplitFormScreen navigation={navigation} route={route} />, {
      wrapper: ProfileProvider,
    });
    await screen.findByTestId('workout-split-day-day-push');

    const dayCards = screen
      .UNSAFE_queryAllByType(AppCard)
      .filter((card) => /^workout-split-day-/.test(card.props.testID ?? ''));
    expect(dayCards.map((card) => card.props.testID)).toEqual([
      'workout-split-day-day-push',
      'workout-split-day-day-pull',
    ]);
    expect(screen.getByTestId('workout-split-day-day-pull')).not.toHaveTextContent(/^2/);
  });

  it('uses labelled shared inputs for the split and each day', async () => {
    render(<WorkoutSplitFormScreen navigation={navigation} route={route} />, {
      wrapper: ProfileProvider,
    });

    expect((await screen.findByTestId('workout-split-form-name')).props.accessibilityLabel).toBe(
      'Split Name',
    );
    expect(screen.getByTestId('workout-split-day-name-day-push').props.accessibilityLabel).toBe(
      'Day name',
    );
    expect(screen.getByText('Split Name')).toBeTruthy();
  });

  it('names the reorder/remove controls for assistive tech, and gives each a 44pt touch area', async () => {
    render(<WorkoutSplitFormScreen navigation={navigation} route={route} />, {
      wrapper: ProfileProvider,
    });
    await screen.findByTestId('workout-split-day-day-push');

    expect(screen.getByTestId('workout-split-day-grip-day-push').props.accessibilityLabel).toBe(
      'Move Push',
    );
    for (const [id, label] of [['workout-split-day-remove-day-push', 'Remove day']] as const) {
      const control = screen.getByTestId(id);
      expect(control.props.accessibilityLabel).toBe(label);
      const style = StyleSheet.flatten(control.props.style);
      const slop = control.props.hitSlop as { top: number; bottom: number };
      expect(style.height + slop.top + slop.bottom).toBeGreaterThanOrEqual(44);
    }
  });

  it('shows a selected muscle chip filled in the mode accent, an unselected one neutral', async () => {
    render(<WorkoutSplitFormScreen navigation={navigation} route={route} />, {
      wrapper: ProfileProvider,
    });
    const on = await screen.findByTestId('workout-split-day-day-push-muscle-chest');
    const off = screen.getByTestId('workout-split-day-day-push-muscle-back');

    expect(StyleSheet.flatten(on.props.style).backgroundColor).toBe(DEFAULT_WORKOUT_THEME.accent);
    expect(on.props.accessibilityState.selected).toBe(true);
    expect(StyleSheet.flatten(off.props.style).backgroundColor).not.toBe(
      DEFAULT_WORKOUT_THEME.accent,
    );
    expect(off.props.accessibilityState.selected).toBe(false);
  });

  it('keeps each chip a comfortable target: 36pt visible plus a hit area that reaches 44pt', async () => {
    render(<WorkoutSplitFormScreen navigation={navigation} route={route} />, {
      wrapper: ProfileProvider,
    });
    const chip = await screen.findByTestId('workout-split-day-day-push-muscle-chest');

    const style = StyleSheet.flatten(chip.props.style);
    const slop = chip.props.hitSlop as { top: number; bottom: number };
    expect(style.minHeight + slop.top + slop.bottom).toBeGreaterThanOrEqual(44);
  });

  it('has one clear primary action -- Done -- with Add Workout Day as the quiet secondary', async () => {
    render(<WorkoutSplitFormScreen navigation={navigation} route={route} />, {
      wrapper: ProfileProvider,
    });
    const done = await screen.findByTestId('workout-split-form-done');
    const add = screen.getByTestId('workout-split-form-add-day');

    expect(StyleSheet.flatten(done.props.style).backgroundColor).toBe(DEFAULT_WORKOUT_THEME.accent);
    const addStyle = StyleSheet.flatten(add.props.style);
    expect(addStyle.backgroundColor).toBeUndefined();
    expect(addStyle.borderStyle).toBeUndefined();
    expect(within(add).getByText('+ Add Workout Day')).toBeTruthy();
  });

  it('shows the busy state on the Create button while a new split is created', async () => {
    mockCreateWorkoutSplit.mockReturnValue(new Promise(() => undefined));
    const createRoute = { params: {} } as never;
    render(<WorkoutSplitFormScreen navigation={navigation} route={createRoute} />, {
      wrapper: ProfileProvider,
    });

    fireEvent.changeText(await screen.findByTestId('workout-split-form-name'), 'My Split');
    fireEvent.press(screen.getByTestId('workout-split-form-create'));

    await waitFor(() =>
      expect(screen.getByTestId('workout-split-form-create').props.accessibilityState).toEqual({
        disabled: true,
        busy: true,
      }),
    );
  });
});

describe('WorkoutSplitFormScreen -- exercises & sets, and adding days', () => {
  const route = { params: { splitId: 'split-1' } } as never;

  beforeEach(() => {
    mockFetchWorkoutSplitDetail.mockResolvedValue({
      id: 'split-1',
      name: 'My Split',
      days: [
        { id: 'day-push', name: 'Push', orderIndex: 1, muscleGroups: ['chest', 'triceps'] },
        { id: 'day-pull', name: 'Pull', orderIndex: 2, muscleGroups: ['back'] },
      ],
    });
  });

  function renderScreen() {
    render(<WorkoutSplitFormScreen navigation={navigation} route={route} />, {
      wrapper: ProfileProvider,
    });
  }

  it("offers each day's exercises and sets plainly, as optional, opening the day's plan", async () => {
    renderScreen();
    const add = await screen.findByTestId('workout-split-day-plan-day-push');

    expect(screen.getByTestId('workout-split-day-day-push')).toHaveTextContent(
      /Exercises & Sets.*Optional.*Add Exercises & Sets.*choose them as you train/,
    );
    fireEvent.press(add);
    expect(mockNavigate).toHaveBeenCalledWith('SplitDayPlan', {
      dayId: 'day-push',
      dayName: 'Push',
      muscleGroups: ['chest', 'triceps'],
    });
  });

  it("lists a day's planned exercises with their sets, and reads them again on coming back", async () => {
    const planned = (id: string, name: string, targetSets: number) => ({
      id,
      exerciseId: `ex-${id}`,
      exerciseName: name,
      muscleGroup: 'chest',
      movementType: 'bilateral',
      measurementType: 'weight_reps',
      position: 0,
      targetSets,
    });
    mockFetchPlansForDays.mockResolvedValue(
      new Map([
        ['day-push', [planned('a', 'Bench Press', 3), planned('b', 'Dips', 2)]],
        ['day-pull', []],
      ]),
    );
    renderScreen();

    await waitFor(() =>
      expect(screen.getByTestId('workout-split-day-day-push')).toHaveTextContent(
        /Bench Press\s*3 sets.*Dips\s*2 sets.*2 exercises · 5 sets\s*Edit/,
      ),
    );
    expect(mockFetchPlansForDays).toHaveBeenCalledWith(['day-push', 'day-pull']);
    // The third step is done once a day has exercises.
    expect(screen.getByTestId('workout-split-form-step-3').props.accessibilityLabel).toMatch(
      /: done$/,
    );
    expect(navigation.addListener).toHaveBeenCalledWith('focus', expect.any(Function));
  });

  it("adds a preset's day in one tap, with its muscle groups", async () => {
    mockCreateWorkoutSplitDay.mockResolvedValue({
      id: 'day-legs',
      name: 'Legs',
      orderIndex: 3,
      muscleGroups: [],
    });
    renderScreen();

    fireEvent.press(await screen.findByTestId('workout-split-form-quick-Legs'));

    await waitFor(() =>
      expect(mockCreateWorkoutSplitDay).toHaveBeenCalledWith('split-1', 'Legs', 3),
    );
    expect(mockSetWorkoutSplitDayMuscleGroups).toHaveBeenCalledWith('day-legs', [
      'quads',
      'hamstrings',
      // The adductors are legs (Harbir's call, 2026-12-03).
      'adductors',
      'glutes',
      'calves',
    ]);
    expect(
      (await screen.findByTestId('workout-split-day-day-legs-muscle-glutes')).props
        .accessibilityState.selected,
    ).toBe(true);
  });

  it("offers every preset's days once each, the Arnold Split's among them", async () => {
    renderScreen();
    await screen.findByTestId('workout-split-form-quick-add');

    for (const name of [
      'Push',
      'Pull',
      'Legs',
      'Upper',
      'Lower',
      'Full Body',
      'Chest and Back',
      'Shoulders & Arms',
    ]) {
      expect(screen.getAllByTestId(`workout-split-form-quick-${name}`)).toHaveLength(1);
    }
  });
});
