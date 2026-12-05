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
      oneRepMaxes={oneRepMaxes}
      weightUnit="kg"
      accentColor="#2F80FF"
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

  it('shows real lifetime stats -- never Total Calories', () => {
    renderAllTime();

    expect(screen.getByTestId('progress-all-time-stat-workouts')).toHaveTextContent(/18/);
    expect(screen.getByTestId('progress-all-time-stat-sets')).toHaveTextContent(/2/);
    expect(screen.getByTestId('progress-all-time-stat-volume')).toHaveTextContent(/1,200 kg/);
    expect(screen.getByTestId('progress-all-time-stat-prs')).toHaveTextContent(/1/);
    expect(screen.queryByText(/Total Calories/)).toBeNull();
    expect(screen.queryByText(/calor/i)).toBeNull();
  });

  it('shows the heaviest lifts using the real Top Set data, heaviest first', () => {
    renderAllTime();

    const card = screen.getByTestId('progress-all-time-prs');
    expect(card).toHaveTextContent(/Heaviest Lifts/);
    expect(screen.getByTestId('progress-all-time-pr-ex-2')).toHaveTextContent(/Barbell Squat/);
    expect(screen.getByTestId('progress-all-time-pr-ex-2')).toHaveTextContent(/140/);
  });

  it("shows each record's photo, gym and handle, as the library does", () => {
    renderAllTime();

    expect(screen.getByTestId('progress-all-time-pr-ex-2-machine')).toHaveTextContent(
      'Fit4Less Downtown · Safety squat bar',
    );
    fireEvent.press(screen.getByTestId('progress-all-time-pr-ex-2-photo-zoom'));
    expect(screen.getByTestId('progress-all-time-pr-ex-2-photo-lightbox')).toBeTruthy();
    expect(screen.getByTestId('progress-all-time-pr-ex-1-photo')).toHaveTextContent('B');
    expect(screen.queryByTestId('progress-all-time-pr-ex-1-machine')).toBeNull();
  });

  it('navigates to exercise detail when a personal record is pressed', () => {
    renderAllTime();

    fireEvent.press(screen.getByTestId('progress-all-time-pr-ex-1'));

    expect(mockNavigate).toHaveBeenCalledWith('ProgressExerciseDetail', {
      exerciseId: 'ex-1',
      exerciseName: 'Bench Press',
    });
  });

  it('shows Muscle Group Volume using real per-muscle-group volume totals', () => {
    renderAllTime();

    const card = screen.getByTestId('progress-all-time-muscle-volume');
    expect(card).toHaveTextContent(/Muscle Group Volume/);
    expect(screen.getByTestId('progress-all-time-muscle-quadriceps')).toHaveTextContent(/700 kg/);
    expect(screen.getByTestId('progress-all-time-muscle-chest')).toHaveTextContent(/500 kg/);
  });

  it('shows Avg Workouts/Week instead of a fabricated streak, and its figures as one line', () => {
    renderAllTime();

    expect(screen.getByTestId('progress-all-time-stat-frequency')).toHaveTextContent(/3\.5/);
    // Sets, weight lifted and records under the big figure as words -- no strip of columns, and
    // no count of exercises (it changes nothing).
    expect(screen.getByTestId('progress-all-time-figures')).toHaveTextContent(
      /2 sets · 1,200 kg lifted · 1 record/,
    );
    expect(screen.queryByTestId('progress-all-time-stat-exercises')).toBeNull();
    expect(screen.queryByText(/Workout Streak/)).toBeNull();
  });

  it('shows Top Exercises ranked by real lifetime volume', () => {
    renderAllTime();

    const card = screen.getByTestId('progress-all-time-top-exercises');
    expect(card).toHaveTextContent(/Top Exercises/);
    expect(card).toHaveTextContent(/By total volume/);
    expect(screen.getByTestId('progress-all-time-top-exercise-ex-2')).toHaveTextContent(
      /Barbell Squat/,
    );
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
