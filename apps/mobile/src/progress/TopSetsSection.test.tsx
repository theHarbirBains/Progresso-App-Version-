import { fireEvent, render, screen } from '@testing-library/react-native';
import type { HistoricalSetWithExercise } from '../workouts/allExerciseHistoryQueries';
import { TopSetsSection } from './TopSetsSection';

const mockNavigate = jest.fn();
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const navigation: any = { navigate: mockNavigate };

function set(overrides: Partial<HistoricalSetWithExercise> = {}): HistoricalSetWithExercise {
  return {
    exerciseId: 'ex-bench',
    exerciseName: 'Bench Press',
    muscleGroup: 'chest',
    movementType: 'bilateral',
    weightKg: 100,
    reps: 8,
    performedAt: '2026-01-01T12:00:00Z',
    setId: 'set-1',
    workoutExerciseId: 'we1',
    ...overrides,
  };
}

const history: HistoricalSetWithExercise[] = [
  // Bench Press: two qualifying sets -- 120kg x 8 should win over 100kg x 8.
  set({
    exerciseId: 'ex-bench',
    exerciseName: 'Bench Press',
    muscleGroup: 'chest',
    weightKg: 100,
    reps: 8,
  }),
  set({
    exerciseId: 'ex-bench',
    exerciseName: 'Bench Press',
    muscleGroup: 'chest',
    weightKg: 120,
    reps: 8,
  }),
  // Squat: only a sub-5-rep set -- never qualifies, must not appear.
  set({
    exerciseId: 'ex-squat',
    exerciseName: 'Squat',
    muscleGroup: 'quadriceps',
    weightKg: 150,
    reps: 3,
  }),
  // Lat Pulldown: one qualifying set, a different muscle group (back).
  set({
    exerciseId: 'ex-lat',
    exerciseName: 'Lat Pulldown',
    muscleGroup: 'back',
    weightKg: 80,
    reps: 7,
  }),
];

// The person's rep range: 6-12.
const range = () => ({ min: 6, max: 12 });

function renderTopSets(overrideHistory: HistoricalSetWithExercise[] = history) {
  return render(
    <TopSetsSection
      history={overrideHistory}
      rangeFor={range}
      weightUnit="kg"
      accentColor="#2F80FF"
      onAccentColor="#FFFFFF"
      navigation={navigation}
    />,
  );
}

beforeEach(() => {
  mockNavigate.mockClear();
});

describe('TopSetsSection', () => {
  it('says what Top Sets are, even when empty -- the tab already names them', () => {
    renderTopSets([set({ reps: 3 })]);

    expect(screen.queryByText('Top Sets')).toBeNull();
    expect(screen.getByText('Your best set for each exercise within your rep range.')).toBeTruthy();
  });

  it('shows the empty state with no sets at all', () => {
    renderTopSets([]);

    expect(screen.getByTestId('progress-topsets-empty')).toHaveTextContent(
      'Your best sets will appear here as you train.',
    );
  });

  it('says the same when the list is populated', () => {
    renderTopSets();

    expect(screen.getByText('Your best set for each exercise within your rep range.')).toBeTruthy();
  });

  it('shows one row per exercise, alphabetically, each its heaviest within the rep range', () => {
    renderTopSets();

    // Bench Press and Lat Pulldown have sets in 6-12; Squat's only set is a triple, so its top
    // set falls back to its heaviest. Alphabetical.
    expect(screen.getByTestId('progress-topset-row-ex-bench')).toHaveTextContent(/120kg.*8/);
    expect(screen.getByTestId('progress-topset-row-ex-lat')).toHaveTextContent(/80kg.*7/);
    expect(screen.getByTestId('progress-topset-row-ex-squat')).toHaveTextContent(/3/);

    const list = screen.getByTestId('progress-topsets-list');
    const names = list.props.data.map((r: { exerciseName: string }) => r.exerciseName);
    expect(names).toEqual(['Bench Press', 'Lat Pulldown', 'Squat']);
  });

  it('shows the muscle group under each exercise name', () => {
    renderTopSets();

    expect(screen.getByTestId('progress-topset-row-ex-bench')).toHaveTextContent(/Chest/);
    expect(screen.getByTestId('progress-topset-row-ex-lat')).toHaveTextContent(/Back/);
  });

  it('filters by search query', () => {
    renderTopSets();

    fireEvent.changeText(screen.getByTestId('progress-topsets-search'), 'lat');

    expect(screen.getByTestId('progress-topset-row-ex-lat')).toBeTruthy();
    expect(screen.queryByTestId('progress-topset-row-ex-bench')).toBeNull();
  });

  it('filters by muscle group, with "All" selected by default', () => {
    renderTopSets();

    expect(screen.getByTestId('muscle-group-chip-all').props.accessibilityState.selected).toBe(
      true,
    );

    fireEvent.press(screen.getByTestId('muscle-group-chip-back'));

    expect(screen.getByTestId('progress-topset-row-ex-lat')).toBeTruthy();
    expect(screen.queryByTestId('progress-topset-row-ex-bench')).toBeNull();
  });

  it('combines search and muscle-group filtering', () => {
    renderTopSets();

    fireEvent.press(screen.getByTestId('muscle-group-chip-chest'));
    fireEvent.changeText(screen.getByTestId('progress-topsets-search'), 'press');

    expect(screen.getByTestId('progress-topset-row-ex-bench')).toBeTruthy();
    expect(screen.queryByTestId('progress-topset-row-ex-lat')).toBeNull();

    fireEvent.changeText(screen.getByTestId('progress-topsets-search'), 'pulldown');

    expect(screen.queryByTestId('progress-topset-row-ex-bench')).toBeNull();
    expect(screen.getByTestId('progress-topsets-no-results')).toBeTruthy();
  });

  it('shows a "no matching exercises" state when filters exclude everything', () => {
    renderTopSets();

    fireEvent.changeText(screen.getByTestId('progress-topsets-search'), 'nonexistent');

    expect(screen.getByTestId('progress-topsets-no-results')).toHaveTextContent(
      'No matching exercises',
    );
  });

  it('navigates to exercise detail on press', () => {
    renderTopSets();

    fireEvent.press(screen.getByTestId('progress-topset-row-ex-bench'));

    expect(mockNavigate).toHaveBeenCalledWith('ProgressExerciseDetail', {
      exerciseId: 'ex-bench',
      exerciseName: 'Bench Press',
    });
  });

  // Unilateral exercises stay one exercise -- both sides' sets are just
  // separate candidates for the same exerciseId (no side field in this
  // history feed), and only the single best-qualifying one is shown.
  it('shows one row for a unilateral exercise, picking its best qualifying set across sides', () => {
    renderTopSets([
      set({
        exerciseId: 'ex-row',
        exerciseName: 'Single-Arm Row',
        muscleGroup: 'back',
        weightKg: 40,
        reps: 8,
      }),
      set({
        exerciseId: 'ex-row',
        exerciseName: 'Single-Arm Row',
        muscleGroup: 'back',
        weightKg: 45,
        reps: 6,
      }),
    ]);

    expect(screen.getByTestId('progress-topsets-list').props.data).toHaveLength(1);
    expect(screen.getByTestId('progress-topset-row-ex-row')).toHaveTextContent(/45kg.*6/);
  });

  it('offers a pencil on each top set that opens the set behind it to edit', () => {
    const onEdit = jest.fn();
    render(
      <TopSetsSection
        history={[set({ setId: 'set-heavy', weightKg: 120 }), set({ setId: 'set-light' })]}
        weightUnit="kg"
        accentColor="#2F80FF"
        onAccentColor="#FFFFFF"
        navigation={navigation}
        onEdit={onEdit}
      />,
    );

    fireEvent.press(screen.getByTestId('progress-topset-row-ex-bench-edit'));

    expect(onEdit).toHaveBeenCalledWith(
      expect.objectContaining({ setId: 'set-heavy', weightKg: 120, reps: 8 }),
    );
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it('has no pencil without a way to edit', () => {
    renderTopSets();
    expect(screen.queryByTestId('progress-topset-row-ex-bench-edit')).toBeNull();
  });

  it("doesn't open the signed-in person's own exercise page where it's turned off", () => {
    render(
      <TopSetsSection
        history={history}
        weightUnit="kg"
        accentColor="#2F80FF"
        onAccentColor="#FFFFFF"
        navigation={navigation}
        opensExercise={false}
        onEdit={jest.fn()}
      />,
    );

    fireEvent.press(screen.getByTestId('progress-topset-row-ex-bench'));
    expect(mockNavigate).not.toHaveBeenCalled();
  });
});
