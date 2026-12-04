import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { useAuth } from '../auth/AuthProvider';
import { fetchMyProfile } from '../profile/profileQueries';
import { ProfileProvider } from '../profile/ProfileProvider';
import { expectNoBareText } from '../testUtils/expectNoBareText';
import {
  addPlannedExercise,
  fetchDayPlan,
  removePlannedExercise,
  reorderPlan,
  replacePlannedExercise,
  setPlannedSets,
  type PlannedExercise,
} from '../workouts/splitPlanQueries';
import { fetchExerciseSettings, saveExerciseSetting } from '../workouts/exerciseSettingsQueries';
import { SplitDayPlanScreen } from './SplitDayPlanScreen';

jest.mock('../auth/AuthProvider', () => ({ useAuth: jest.fn() }));
jest.mock('../profile/profileQueries', () => ({ fetchMyProfile: jest.fn() }));
jest.mock('../workouts/splitPlanQueries', () => ({
  fetchDayPlan: jest.fn(),
  addPlannedExercise: jest.fn(),
  setPlannedSets: jest.fn(),
  removePlannedExercise: jest.fn(),
  reorderPlan: jest.fn(),
  replacePlannedExercise: jest.fn(),
}));
// A program's swap: the built-in's id by its slug, and the person's own rep ranges.
jest.mock('../programs/programActivation', () => ({
  builtinIds: jest.fn(
    async (slugs: string[]) => new Map(slugs.map((slug) => [slug, `id-${slug}`])),
  ),
}));
jest.mock('../workouts/exerciseSettingsQueries', () => ({
  fetchExerciseSettings: jest.fn(),
  saveExerciseSetting: jest.fn(),
}));
// The picker is the live workout's own, tested there: here it only needs to hand an exercise back.
jest.mock('../workouts/ExercisePickerModal', () => {
  const { Pressable, Text } = jest.requireActual('react-native');
  return {
    ExercisePickerModal: ({
      visible,
      onSelect,
    }: {
      visible: boolean;
      onSelect: (exercise: { id: string }) => void;
    }) =>
      visible ? (
        <Pressable testID="picker-pick-squat" onPress={() => onSelect({ id: 'squat' })}>
          <Text>Squat</Text>
        </Pressable>
      ) : null,
  };
});
jest.mock('./ExerciseFormScreen', () => ({ ExerciseFormScreen: () => null }));
// A trainer's exercise, copied to their client before it goes in the client's plan.
const mockResolveClientExercise = jest.fn();
jest.mock('../lib/api', () => ({
  ...jest.requireActual('../lib/api'),
  resolveClientExercise: (...args: unknown[]) => mockResolveClientExercise(...args),
}));
// The picker's Last Time suggestions and the exercises' pictures read from Supabase; tested where
// they live.
jest.mock('../workouts/usePreviousExercises', () => ({
  usePreviousExercises: () => ({ status: 'ready', groups: [], dayGroups: [], retry: jest.fn() }),
}));
jest.mock('../exercises/ExercisePhoto', () => ({ ExercisePhoto: () => null }));

const navigation = { goBack: jest.fn() } as never;
const route = { params: { dayId: 'day-1', dayName: 'Legs' } } as never;

function planned(overrides: Partial<PlannedExercise>): PlannedExercise {
  return {
    id: 'p1',
    exerciseId: 'bench',
    exerciseName: 'Bench Press',
    muscleGroup: 'chest',
    movementType: 'bilateral',
    measurementType: 'weight_reps',
    position: 0,
    targetSets: 3,
    ...overrides,
  };
}

beforeEach(() => {
  (useAuth as jest.Mock).mockReturnValue({ user: { id: 'user-1' } });
  (fetchMyProfile as jest.Mock).mockResolvedValue({ id: 'user-1', weightUnit: 'kg' });
  (fetchDayPlan as jest.Mock).mockReset().mockResolvedValue([]);
  for (const fn of [addPlannedExercise, setPlannedSets, removePlannedExercise, reorderPlan]) {
    (fn as jest.Mock).mockReset().mockResolvedValue(undefined);
  }
});

function renderScreen() {
  render(<SplitDayPlanScreen navigation={navigation} route={route} />, {
    wrapper: ProfileProvider,
  });
}

describe('SplitDayPlanScreen', () => {
  it('says what a plan does when the day has none, and adds an exercise to the end', async () => {
    (addPlannedExercise as jest.Mock).mockResolvedValue(
      planned({ id: 'p9', exerciseId: 'squat', exerciseName: 'Squat' }),
    );
    renderScreen();

    expect(await screen.findByTestId('split-day-plan-empty')).toHaveTextContent(
      /No exercises planned/,
    );
    // Planning a day is optional, and the page says so.
    expect(screen.getByTestId('split-day-plan-count')).toHaveTextContent(/^Optional:/);
    fireEvent.press(screen.getByTestId('split-day-plan-add'));
    await act(async () => {
      fireEvent.press(screen.getByTestId('picker-pick-squat'));
    });

    expect(addPlannedExercise).toHaveBeenCalledWith('day-1', 'squat', 0);
    expect(screen.getByTestId('split-day-plan-item-p9')).toHaveTextContent(/Squat/);
  });

  it("plans a client's day with the client's own copy of the exercise, when a trainer adds it", async () => {
    (useAuth as jest.Mock).mockReturnValue({
      user: { id: 'coach-1' },
      session: { access_token: 'token-1' },
    });
    mockResolveClientExercise.mockReset().mockResolvedValue({ exerciseId: 'client-squat' });
    (addPlannedExercise as jest.Mock).mockResolvedValue(
      planned({ id: 'p9', exerciseId: 'client-squat', exerciseName: 'Squat' }),
    );
    render(
      <SplitDayPlanScreen
        navigation={navigation}
        route={
          {
            params: { dayId: 'day-1', dayName: 'Legs', forClient: { id: 'client-1', name: 'Sam' } },
          } as never
        }
      />,
      { wrapper: ProfileProvider },
    );

    fireEvent.press(await screen.findByTestId('split-day-plan-add'));
    await act(async () => {
      fireEvent.press(screen.getByTestId('picker-pick-squat'));
    });

    expect(mockResolveClientExercise).toHaveBeenCalledWith('token-1', 'client-1', 'squat');
    expect(addPlannedExercise).toHaveBeenCalledWith('day-1', 'client-squat', 0);
  });

  it('changes the sets, the order and what is in the plan, saving each at once', async () => {
    (fetchDayPlan as jest.Mock).mockResolvedValue([
      planned({ id: 'p1', exerciseName: 'Bench Press', position: 0 }),
      planned({
        id: 'p2',
        exerciseId: 'row',
        exerciseName: 'Row',
        muscleGroup: 'back',
        position: 1,
      }),
    ]);
    renderScreen();

    await screen.findByTestId('split-day-plan-item-p1');
    fireEvent.press(screen.getByTestId('split-day-plan-more-p1'));
    expect(screen.getByTestId('split-day-plan-sets-p1')).toHaveTextContent('4');
    expect(setPlannedSets).toHaveBeenCalledWith('p1', 4);

    // Moved by its grip's VoiceOver action (held and dragged, it moves the same way).
    expect(screen.queryByTestId('split-day-plan-down-p1')).toBeNull();
    fireEvent(screen.getByTestId('split-day-plan-grip-p1'), 'accessibilityAction', {
      nativeEvent: { actionName: 'moveDown' },
    });
    await waitFor(() =>
      expect(reorderPlan).toHaveBeenCalledWith([
        { id: 'p2', position: 0 },
        { id: 'p1', position: 1 },
      ]),
    );

    fireEvent.press(screen.getByTestId('split-day-plan-remove-p2'));
    expect(removePlannedExercise).toHaveBeenCalledWith('p2');
    expect(screen.queryByTestId('split-day-plan-item-p2')).toBeNull();
    expectNoBareText();
  });

  it("swaps an exercise from a program for another of the program's choices, keeping its sets and range", async () => {
    (fetchDayPlan as jest.Mock).mockResolvedValue([
      planned({
        id: 'p1',
        exerciseId: 'id-mc-pec-deck',
        exerciseName: 'Pec Deck',
        slug: 'mc-pec-deck',
      }),
      planned({
        id: 'p2',
        exerciseId: 'id-cb-fly-mid',
        exerciseName: 'Cable Fly',
        slug: 'cb-fly-mid',
        position: 1,
      }),
      planned({
        id: 'p3',
        exerciseId: 'mine',
        exerciseName: 'My Machine',
        slug: null,
        position: 2,
      }),
    ]);
    (replacePlannedExercise as jest.Mock).mockResolvedValue(
      planned({
        id: 'p1',
        exerciseId: 'id-mc-chest-press',
        exerciseName: 'Machine Chest Press',
        slug: 'mc-chest-press',
      }),
    );
    (fetchExerciseSettings as jest.Mock).mockResolvedValue(
      new Map([['id-mc-pec-deck', { exerciseId: 'id-mc-pec-deck', range: { min: 8, max: 12 } }]]),
    );
    render(<SplitDayPlanScreen navigation={navigation} route={route} />, {
      wrapper: ProfileProvider,
    });
    await screen.findByTestId('split-day-plan-item-p1');
    // Only an exercise a program offers choices for has Swap.
    expect(screen.queryByTestId('split-day-plan-swap-p3')).toBeNull();

    fireEvent.press(screen.getByTestId('split-day-plan-swap-p1'));
    expect(screen.getByTestId('split-day-plan-swap-sheet-aim')).toHaveTextContent('Mid chest');
    // Cable Fly is already in this day.
    expect(screen.getByTestId('split-day-plan-swap-sheet-option-cb-fly-mid')).toHaveTextContent(
      /Already in this day/,
    );
    await act(async () => {
      fireEvent.press(screen.getByTestId('split-day-plan-swap-sheet-option-mc-chest-press'));
    });

    expect(replacePlannedExercise).toHaveBeenCalledWith('p1', 'id-mc-chest-press');
    expect(await screen.findByText('Machine Chest Press')).toBeTruthy();
    expect(saveExerciseSetting).toHaveBeenCalledWith('user-1', 'id-mc-chest-press', {
      range: { min: 8, max: 12 },
      incrementKg: null,
    });
  });

  it('keeps at least one set', async () => {
    (fetchDayPlan as jest.Mock).mockResolvedValue([planned({ targetSets: 1 })]);
    renderScreen();

    fireEvent.press(await screen.findByTestId('split-day-plan-fewer-p1'));

    expect(setPlannedSets).not.toHaveBeenCalled();
    expect(screen.getByTestId('split-day-plan-sets-p1')).toHaveTextContent('1');
  });
});

describe('SplitDayPlanScreen -- the day at its top, and Done', () => {
  it("shows the day's muscle groups and how much is planned, then goes back with Done", async () => {
    (fetchDayPlan as jest.Mock).mockResolvedValue([
      planned({ id: 'p1', targetSets: 3 }),
      planned({ id: 'p2', exerciseId: 'fly', exerciseName: 'Fly', targetSets: 2, position: 1 }),
    ]);
    render(
      <SplitDayPlanScreen
        navigation={navigation}
        route={
          {
            params: { dayId: 'day-1', dayName: 'Push', muscleGroups: ['chest', 'triceps'] },
          } as never
        }
      />,
      { wrapper: ProfileProvider },
    );

    expect(await screen.findByTestId('split-day-plan-summary')).toHaveTextContent(
      /Push\s*Chest · Triceps\s*2 exercises · 5 sets/,
    );
    fireEvent.press(screen.getByTestId('split-day-plan-done'));
    expect((navigation as unknown as { goBack: jest.Mock }).goBack).toHaveBeenCalled();
    expectNoBareText();
  });
});
