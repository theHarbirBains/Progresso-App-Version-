import { fireEvent, render, screen } from '@testing-library/react-native';
import type {
  ExerciseHistoryGroup,
  HistoricalSetWithExercise,
} from '../workouts/allExerciseHistoryQueries';
import type { OneRepMaxWithExercise } from '../workouts/prSummaryQueries';
import type { WorkoutSummary } from '../workouts/workoutQueries';
import { AllTimeSection } from './AllTimeSection';
import type { LifetimeStats } from './lifetimeStats';

const mockNavigate = jest.fn();
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const navigation: any = { navigate: mockNavigate };

const lifetimeStats: LifetimeStats = {
  totalWorkouts: 18,
  totalMinutes: 540,
  workoutsThisMonth: 6,
  avgWorkoutsPerWeek: 3.5,
  firstWorkoutAt: '2026-01-01T00:00:00Z',
};

function set(overrides: Partial<HistoricalSetWithExercise> = {}): HistoricalSetWithExercise {
  return {
    weightKg: 100,
    reps: 5,
    performedAt: '2026-01-01T00:00:00Z',
    setId: 'set-1',
    workoutExerciseId: 'we1',
    exerciseId: 'ex-1',
    exerciseName: 'Bench Press',
    muscleGroup: 'chest',
    movementType: 'bilateral',
    ...overrides,
  };
}

const history: HistoricalSetWithExercise[] = [
  set({
    exerciseId: 'ex-1',
    exerciseName: 'Bench Press',
    muscleGroup: 'chest',
    weightKg: 100,
    reps: 5,
  }),
  set({
    exerciseId: 'ex-2',
    exerciseName: 'Barbell Squat',
    muscleGroup: 'quadriceps',
    weightKg: 140,
    reps: 5,
    setId: 'set-2',
    workoutExerciseId: 'we2',
    photoUrl: 'https://example.com/squat.jpg',
    gym: 'Fit4Less Downtown',
    attachment: 'Safety squat bar',
  }),
];

const groups: ExerciseHistoryGroup[] = [
  { exerciseId: 'ex-1', exerciseName: 'Bench Press', sets: [{ ...history[0] }] },
  { exerciseId: 'ex-2', exerciseName: 'Barbell Squat', sets: [{ ...history[1] }] },
];

const completedWorkouts: WorkoutSummary[] = [
  {
    id: 'w1',
    name: 'Push Day',
    performedAt: '2026-01-01T00:00:00Z',
    completedAt: '2026-01-01T01:00:00Z',
    workoutSplitDayId: null,
  },
];

// A weighted exercise's PR is its true 1RM.
const oneRepMaxes: OneRepMaxWithExercise[] = [
  {
    exerciseId: 'ex-1',
    exerciseName: 'Bench Press',
    weightKg: 100,
    achievedAt: '2026-01-01T00:00:00Z',
    sourceSetId: 'set-1',
  },
];

function renderAllTime(overrides: Partial<Parameters<typeof AllTimeSection>[0]> = {}) {
  return render(
    <AllTimeSection
      groups={groups}
      history={history}
      completedWorkouts={completedWorkouts}
      lifetimeStats={lifetimeStats}
      totalCompletedSets={history.length}
      totalPRs={oneRepMaxes.length}
      weightUnit="kg"
      navigation={navigation}
      {...overrides}
    />,
  );
}

beforeEach(() => {
  mockNavigate.mockClear();
});

describe('AllTimeSection', () => {
  it('shows an empty state when there is no exercise history at all', () => {
    renderAllTime({ groups: [], history: [] });

    expect(screen.getByTestId('progress-all-time-empty')).toBeTruthy();
  });

  it('opens straight on the figures -- no decorative banner', () => {
    renderAllTime();

    expect(screen.queryByTestId('progress-all-time-hero')).toBeNull();
    expect(screen.queryByText(/Keep going/)).toBeNull();
  });

  it('shows real lifetime stats as square widgets -- never Total Calories', () => {
    renderAllTime();

    expect(screen.getByTestId('progress-all-time-stat-workouts')).toHaveTextContent(/18/);
    expect(screen.getByTestId('progress-all-time-stat-sets-value')).toHaveTextContent('2');
    expect(screen.getByTestId('progress-all-time-stat-volume-value')).toHaveTextContent('1,200');
    expect(screen.getByTestId('progress-all-time-stat-volume')).toHaveTextContent(/kg/);
    expect(screen.getByTestId('progress-all-time-stat-prs-value')).toHaveTextContent('1');
    expect(screen.getByTestId('progress-all-time-stat-time')).toBeTruthy();
    expect(screen.queryByText(/Total Calories/)).toBeNull();
    expect(screen.queryByText(/calor/i)).toBeNull();
  });

  it('shows the heaviest lifts using the real Top Set data, heaviest first, with their machine', () => {
    renderAllTime();

    expect(screen.getByTestId('progress-all-time-prs')).toHaveTextContent(/Heaviest Lifts/);
    expect(screen.getByTestId('progress-all-time-pr-ex-2')).toHaveTextContent(/Barbell Squat/);
    expect(screen.getByTestId('progress-all-time-pr-ex-2-value')).toHaveTextContent(/140/);
    expect(screen.getByTestId('progress-all-time-pr-ex-2-note')).toHaveTextContent(
      'Fit4Less Downtown · Safety squat bar',
    );
    expect(screen.queryByTestId('progress-all-time-pr-ex-1-note')).toBeNull();
  });

  it('navigates to exercise detail when a heaviest lift is pressed', () => {
    renderAllTime();

    fireEvent.press(screen.getByTestId('progress-all-time-pr-ex-1'));

    expect(mockNavigate).toHaveBeenCalledWith('ProgressExerciseDetail', {
      exerciseId: 'ex-1',
      exerciseName: 'Bench Press',
    });
  });

  it("has no bar charts or ranked lists -- the muscles are the Muscles tab's", () => {
    renderAllTime();

    expect(screen.queryByTestId('progress-all-time-muscle-volume')).toBeNull();
    expect(screen.queryByTestId('progress-all-time-top-exercises')).toBeNull();
  });

  it('shows Avg Workouts/Week instead of a fabricated streak', () => {
    renderAllTime();

    expect(screen.getByTestId('progress-all-time-stat-frequency')).toHaveTextContent(/3\.5/);
    expect(screen.queryByTestId('progress-all-time-stat-exercises')).toBeNull();
    expect(screen.queryByText(/Workout Streak/)).toBeNull();
  });

  it('shows Progress Highlights built from real milestones', () => {
    renderAllTime();

    const card = screen.getByTestId('progress-all-time-milestones');
    expect(card).toHaveTextContent(/Progress Highlights/);
    expect(screen.getByTestId('progress-all-time-milestone-workouts-1')).toHaveTextContent(
      /First Workout/,
    );
  });

  it('shows no placeholder for comparisons there is no data for -- and no fake percentiles', () => {
    renderAllTime();

    expect(screen.queryByTestId('progress-all-time-relative-strength')).toBeNull();
    expect(screen.queryByText(/%/)).toBeNull();
    expect(screen.queryByText(/[Tt]op \d/)).toBeNull();
  });
});
