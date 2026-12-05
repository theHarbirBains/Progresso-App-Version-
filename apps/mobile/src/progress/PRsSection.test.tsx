import { FlatList } from 'react-native';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { fetchWorkoutIdForSet } from './progressStatsQueries';
import { PRsSection } from './PRsSection';

jest.mock('./progressStatsQueries', () => ({
  fetchWorkoutIdForSet: jest.fn(),
}));

const mockFetchWorkoutIdForSet = fetchWorkoutIdForSet as jest.Mock;
const mockNavigate = jest.fn();
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const navigation: any = { navigate: mockNavigate };

// A weighted exercise's PR is its true 1RM.
const orm = {
  weightKg: 120,
  sourceSetId: 'set-1',
  achievedAt: '2026-02-15T12:00:00Z',
  exerciseId: 'ex-bench',
  exerciseName: 'Bench Press',
};

beforeEach(() => {
  mockFetchWorkoutIdForSet.mockReset().mockResolvedValue(null);
  mockNavigate.mockClear();
});

describe('PRsSection', () => {
  it('shows the empty state with no PRs', () => {
    render(
      <PRsSection oneRepMaxes={[]} weightUnit="kg" accentColor="#2F80FF" navigation={navigation} />,
    );

    expect(screen.getByTestId('progress-prs-empty')).toHaveTextContent(
      "No records yet. Each exercise's best is kept here once it's logged.",
    );
  });

  it('lists each true 1RM, sorted most recent first', () => {
    render(
      <PRsSection
        oneRepMaxes={[
          orm,
          {
            weightKg: 140,
            sourceSetId: 'set-orm',
            achievedAt: '2026-02-20T12:00:00Z',
            exerciseId: 'ex-squat',
            exerciseName: 'Squat',
          },
        ]}
        weightUnit="kg"
        accentColor="#2F80FF"
        navigation={navigation}
      />,
    );

    expect(screen.getByTestId('progress-prs-count')).toHaveTextContent('2 Records');
    // The squat's (Feb 20) was achieved after the bench's (Feb 15), so it must be first.
    expect(screen.getByTestId('progress-pr-row-orm-ex-squat')).toHaveTextContent(/140/);
  });

  it('navigates to exercise detail when a row is pressed', () => {
    render(
      <PRsSection
        oneRepMaxes={[orm]}
        weightUnit="kg"
        accentColor="#2F80FF"
        navigation={navigation}
      />,
    );

    fireEvent.press(screen.getByTestId(`progress-pr-row-orm-${orm.exerciseId}`));

    expect(mockNavigate).toHaveBeenCalledWith('ProgressExerciseDetail', {
      exerciseId: 'ex-bench',
      exerciseName: 'Bench Press',
    });
  });

  it('lists most reps and longest time with the PRs, counted, without opening weight charts', () => {
    render(
      <PRsSection
        oneRepMaxes={[orm]}
        exerciseRecords={[
          {
            measurementType: 'timed',
            value: 90,
            sourceSetId: 'set-plank',
            achievedAt: '2026-02-20T12:00:00Z',
            exerciseId: 'ex-plank',
            exerciseName: 'Plank',
          },
        ]}
        weightUnit="kg"
        accentColor="#2F80FF"
        navigation={navigation}
      />,
    );

    expect(screen.getByTestId('progress-prs-count')).toHaveTextContent('2 Records');
    const row = screen.getByTestId('progress-pr-row-record-ex-plank');
    expect(row).toHaveTextContent(/Longest/);
    expect(row).toHaveTextContent(/1:30/);
    expect(row.props.accessibilityState).toMatchObject({ disabled: true });
    fireEvent.press(row);
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it('shares the most recent PR by resolving it back to its source workout', async () => {
    mockFetchWorkoutIdForSet.mockResolvedValue('workout-42');
    render(
      <PRsSection
        oneRepMaxes={[orm]}
        weightUnit="kg"
        accentColor="#2F80FF"
        navigation={navigation}
      />,
    );

    fireEvent.press(screen.getByTestId('progress-share-recent-pr'));

    await waitFor(() =>
      expect(mockNavigate).toHaveBeenCalledWith('ShareWorkout', { workoutId: 'workout-42' }),
    );
    expect(mockFetchWorkoutIdForSet).toHaveBeenCalledWith('set-1');
  });

  it('shows an error rather than navigating when the source workout cannot be resolved', async () => {
    mockFetchWorkoutIdForSet.mockResolvedValue(null);
    render(
      <PRsSection
        oneRepMaxes={[orm]}
        weightUnit="kg"
        accentColor="#2F80FF"
        navigation={navigation}
      />,
    );

    fireEvent.press(screen.getByTestId('progress-share-recent-pr'));

    expect(await screen.findByTestId('progress-share-error')).toHaveTextContent(
      'That workout is no longer available to share.',
    );
    expect(mockNavigate).not.toHaveBeenCalledWith('ShareWorkout', expect.anything());
  });

  it('uses a FlatList by default (ProgressOverviewScreen, where this is the only scrollable content)', () => {
    render(
      <PRsSection
        oneRepMaxes={[orm]}
        weightUnit="kg"
        accentColor="#2F80FF"
        navigation={navigation}
      />,
    );

    expect(screen.UNSAFE_getByType(FlatList)).toBeTruthy();
  });

  // Regression guard: a FlatList nested inside another vertical ScrollView
  // (e.g. ProfileScreen, which wraps its whole page in one) breaks RN's own
  // windowing and triggers its documented warning. scrollable={false} must
  // render the identical rows without an inner VirtualizedList.
  it('renders a plain (non-virtualized) list instead of a FlatList when scrollable is false', () => {
    render(
      <PRsSection
        oneRepMaxes={[orm]}
        weightUnit="kg"
        accentColor="#2F80FF"
        navigation={navigation}
        scrollable={false}
      />,
    );

    expect(screen.UNSAFE_queryAllByType(FlatList)).toHaveLength(0);
    expect(screen.getByTestId('progress-pr-row-orm-ex-bench')).toBeTruthy();
  });
});
