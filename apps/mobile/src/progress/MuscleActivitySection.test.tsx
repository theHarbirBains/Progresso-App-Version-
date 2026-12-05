import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { AppState } from 'react-native';
import type { ActivityEntry } from './muscleActivityQueries';
import { MuscleActivitySection } from './MuscleActivitySection';

jest.mock('../auth/AuthProvider', () => ({ useAuth: () => ({ user: { id: 'user-1' } }) }));
jest.mock('../lib/supabase', () => ({ supabase: { from: jest.fn() } }));
const mockFetch = jest.fn();
jest.mock('./muscleActivityQueries', () => ({
  fetchMuscleActivity: (...args: unknown[]) => mockFetch(...args),
}));

const mockOpenExercise = jest.fn();

function hoursAgo(hours: number): string {
  return new Date(Date.now() - hours * 60 * 60 * 1000).toISOString();
}

/** Earlier today, whatever the time -- a few hours ago is yesterday just after midnight. */
function earlierToday(): string {
  const now = new Date();
  const midnight = new Date(now);
  midnight.setHours(0, 0, 0, 0);
  return new Date((midnight.getTime() + now.getTime()) / 2).toISOString();
}

const entries: ActivityEntry[] = [
  {
    workoutId: 'w1',
    performedAt: earlierToday(),
    exerciseId: 'bench',
    exerciseName: 'Bench Press',
    muscleGroup: 'chest',
    // Read with it: the muscles it also works.
    secondaryMuscleGroups: ['shoulders', 'triceps'],
    measurementType: 'weight_reps',
    sets: [
      { weightKg: 100, reps: 5, isDrop: false },
      { weightKg: 100, reps: 5, isDrop: false },
    ],
  },
  {
    workoutId: 'w2',
    performedAt: hoursAgo(24 * 20),
    exerciseId: 'squat',
    exerciseName: 'Back Squat',
    muscleGroup: 'quadriceps',
    measurementType: 'weight_reps',
    sets: [{ weightKg: 140, reps: 5, isDrop: false }],
  },
];

function renderSection() {
  return render(
    <MuscleActivitySection
      accentColor="#D99A50"
      onAccentColor="#12110F"
      weightUnit="kg"
      onOpenExercise={mockOpenExercise}
    />,
  );
}

async function renderScreen() {
  renderSection();
  await screen.findByTestId('muscle-activity-map');
}

beforeEach(() => {
  mockFetch.mockReset();
  mockFetch.mockResolvedValue(entries);
  mockOpenExercise.mockClear();
});

/** Muscle Breakdown's rows, top to bottom, by muscle group. */
function breakdownOrder(): string[] {
  return within(screen.getByTestId('muscle-activity-breakdown'))
    .getAllByTestId(/^muscle-activity-row-/)
    .map((row) => String(row.props.testID).replace('muscle-activity-row-', ''));
}

describe("MuscleActivitySection -- Progress's Muscles tab", () => {
  it('reads the last 90 days once as it opens, and sums up the last 30', async () => {
    await renderScreen();
    expect(mockFetch).toHaveBeenCalledTimes(1);
    const since = mockFetch.mock.calls[0][1] as Date;
    expect(Math.round((Date.now() - since.getTime()) / 86400000)).toBeGreaterThanOrEqual(89);
    // Chest and quadriceps trained, shoulders and triceps worked by bench press too; 3 working
    // sets in 2 workouts.
    expect(screen.getByTestId('muscle-activity-count')).toHaveTextContent(/4\/12.*Muscles/);
    expect(screen.getByTestId('muscle-activity-sets')).toHaveTextContent(/3.*Sets/);
    expect(screen.getByTestId('muscle-activity-workouts')).toHaveTextContent(/2.*Workouts/);
    expect(screen.getByTestId('muscle-activity-map')).toHaveTextContent(/Muscle Heat Map/);
  });

  it('says what each colour means: fatigued, worked, fresh, not trained', async () => {
    await renderScreen();
    // The legend on one line, what each means under it -- read out in full by VoiceOver.
    const legend = screen.getByTestId('muscle-activity-legend');
    expect(legend).toHaveTextContent(/Fatigued.*Worked.*Fresh.*Not Trained/);
    expect(legend.props.accessibilityLabel).toMatch(
      /Fatigued, under a day ago.*Worked, 1–2 days ago.*Fresh, 3\+ days ago.*Not Trained, not in this period/,
    );
    expect(screen.getByTestId('muscle-activity-legend-notes')).toHaveTextContent(
      /Fatigued: under a day ago · Worked: 1–2 days ago · Fresh: 3\+ days ago · Not Trained: not in this period/,
    );
    expect(screen.getByText(/never a recovery estimate/)).toBeTruthy();
  });

  it('weighs the upper body against the lower, by volume', async () => {
    await renderScreen();
    // Bench press 1,000 kg against back squat 700 kg.
    expect(screen.getByTestId('muscle-activity-balance-upper')).toHaveTextContent(
      /Upper Body.*59%.*1,000 kg · 2 sets/,
    );
    expect(screen.getByTestId('muscle-activity-balance-lower')).toHaveTextContent(
      /Lower Body.*41%.*700 kg · 1 set/,
    );
  });

  it('says so when there are no weighted sets to weigh', async () => {
    mockFetch.mockResolvedValue([
      {
        workoutId: 'w1',
        performedAt: new Date().toISOString(),
        exerciseId: 'pushup',
        exerciseName: 'Push-Up',
        muscleGroup: 'chest',
        measurementType: 'bodyweight',
        sets: [{ weightKg: null, reps: 20, isDrop: false }],
      },
    ]);
    await renderScreen();
    expect(screen.getByTestId('muscle-activity-balance-empty')).toHaveTextContent(
      'No weighted sets in the last 30 days.',
    );
  });

  it('lists six muscles, last worked first, each with its sessions, sets, volume and when', async () => {
    await renderScreen();
    // Bench press worked the chest -- and shoulders and triceps -- today; the squat was 20 days ago.
    expect(breakdownOrder()).toEqual([
      'chest',
      'shoulders',
      'triceps',
      'quadriceps',
      'back',
      'biceps',
    ]);
    // Each row: its name, when it was last trained, and the figure it's sorted by (sets).
    expect(screen.getByTestId('muscle-activity-row-chest')).toHaveTextContent(
      /Chest.*Today.*2sets/,
    );
    expect(screen.getByTestId('muscle-activity-row-chest').props.accessibilityLabel).toMatch(
      /1 session · 2 sets · 1,000 kg/,
    );
    expect(screen.getByTestId('muscle-activity-row-triceps')).toHaveTextContent(
      /Triceps.*Today.*2also worked/,
    );
    expect(screen.queryByTestId('muscle-activity-row-hamstrings')).toBeNull();

    fireEvent.press(screen.getByTestId('muscle-activity-view-all'));
    expect(breakdownOrder()).toHaveLength(12);
    expect(screen.getByTestId('muscle-activity-row-hamstrings')).toHaveTextContent(
      /Nothing logged/,
    );
    expect(screen.getByTestId('muscle-activity-view-all')).toHaveTextContent(/Show Fewer/);
  });

  it('sorts by Recent, Sets, Volume or Frequency from its sheet', async () => {
    await renderScreen();
    expect(screen.getByTestId('muscle-activity-sort')).toHaveTextContent(/Sort: Recent/);
    fireEvent.press(screen.getByTestId('muscle-activity-sort'));
    for (const sort of ['recent', 'sets', 'volume', 'frequency']) {
      expect(screen.getByTestId(`muscle-activity-sort-${sort}`)).toBeTruthy();
    }

    fireEvent.press(screen.getByTestId('muscle-activity-sort-volume'));
    expect(screen.getByTestId('muscle-activity-sort')).toHaveTextContent(/Sort: Volume/);
    expect(breakdownOrder().slice(0, 2)).toEqual(['chest', 'quadriceps']);
    // Each row leads with the figure it's sorted by.
    expect(screen.getByTestId('muscle-activity-row-chest')).toHaveTextContent(/1,000kg/);
  });

  it('changes period in memory, with no new read', async () => {
    await renderScreen();
    fireEvent.press(screen.getByTestId('muscle-activity-period-7'));
    expect(screen.getByTestId('muscle-activity-count')).toHaveTextContent(/3\/12/);
    expect(screen.getByTestId('muscle-activity-sets')).toHaveTextContent(/2/);
    expect(screen.getByTestId('muscle-activity-workouts')).toHaveTextContent(/1/);
    expect(screen.getByTestId('muscle-activity-balance-lower')).toHaveTextContent(/0%/);
    fireEvent.press(screen.getByTestId('muscle-activity-view-all'));
    expect(screen.getByTestId('muscle-activity-row-quadriceps')).toHaveTextContent(
      /Nothing logged/,
    );
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it('opens a row in place: its level and its exercises -- no chart', async () => {
    await renderScreen();
    fireEvent.press(screen.getByTestId('muscle-activity-row-chest'));

    // Still every muscle listed: the row opens where it is.
    expect(breakdownOrder()).toHaveLength(6);
    expect(screen.getByTestId('muscle-activity-row-chest').props.accessibilityState).toEqual({
      expanded: true,
    });
    // Its bench press earlier today: under a day ago.
    expect(screen.getByTestId('muscle-activity-group-level')).toHaveTextContent(
      /Fatigued.*under a day ago/,
    );
    // Its figures as blocks of their own.
    expect(screen.getByTestId('muscle-activity-group-sessions')).toHaveTextContent('1Session');
    expect(screen.getByTestId('muscle-activity-group-sets')).toHaveTextContent('2Working Sets');
    expect(screen.getByTestId('muscle-activity-group-volume')).toHaveTextContent('1,000 kgVolume');
    expect(screen.getByTestId('muscle-activity-group-fourth')).toHaveTextContent(
      '0.2Sessions / Week',
    );
    expect(screen.getByTestId('muscle-activity-group')).not.toHaveTextContent(/EACH WEEK/);
    expect(screen.queryByTestId('muscle-activity-trend')).toBeNull();
    expect(screen.getByTestId('muscle-activity-exercise-bench')).toHaveTextContent(
      /Bench Press.*Today.*2 sets.*1,000 kg/,
    );
    fireEvent.press(screen.getByTestId('muscle-activity-exercise-bench'));
    expect(mockOpenExercise).toHaveBeenCalledWith('bench', 'Bench Press');

    fireEvent.press(screen.getByTestId('muscle-activity-row-chest'));
    expect(screen.queryByTestId('muscle-activity-group')).toBeNull();
  });

  it('turns the heat map like a coin, just for show -- the row opened stands out on it', async () => {
    await renderScreen();
    expect(screen.getByTestId('muscle-activity-coin')).toBeTruthy();
    // Nothing on it is tapped.
    expect(screen.getByTestId('muscle-activity-figure-front').props.onPress).toBeUndefined();
    expect(screen.queryByTestId('muscle-activity-filter')).toBeNull();

    fireEvent.press(screen.getByTestId('muscle-activity-row-chest'));
    // Opened below: on both faces, the chest in its colour, the rest eased down.
    expect(screen.getByTestId('muscle-activity-figure-strength-chest')).toBeTruthy();
    expect(breakdownOrder()).toHaveLength(6);
  });

  it('has the front and the back on it together -- no side to switch', async () => {
    await renderScreen();
    expect(screen.getByTestId('muscle-activity-figure-front')).toBeTruthy();
    expect(screen.getByTestId('muscle-activity-rear-back')).toBeTruthy();
    expect(screen.queryByTestId('muscle-activity-side')).toBeNull();
  });

  it('offers Try Again when it cannot be read', async () => {
    mockFetch.mockRejectedValueOnce(new Error('Network down'));
    renderSection();
    expect(await screen.findByTestId('muscle-activity-error')).toBeTruthy();
  });
});

// The heat map follows what's logged: it reads again whenever that may have changed (Harbir, 2026-12-04
// -- it wasn't updating as people trained, read only once as the tab first opened).
describe('MuscleActivitySection -- reading again', () => {
  // A leg day earlier today: the quads, Fresh before it (20 days ago), now under a day ago.
  const legDay: ActivityEntry[] = [
    ...entries,
    {
      workoutId: 'w3',
      performedAt: earlierToday(),
      exerciseId: 'leg-press',
      exerciseName: 'Leg Press',
      muscleGroup: 'quadriceps',
      secondaryMuscleGroups: [],
      measurementType: 'weight_reps',
      sets: Array.from({ length: 3 }, () => ({ weightKg: 180, reps: 10, isDrop: false })),
    },
  ];
  const frontLabel = () =>
    String(screen.getAllByTestId('muscle-activity-figure-front')[0]!.props.accessibilityLabel);

  function renderWith(readAgain: number) {
    return (
      <MuscleActivitySection
        readAgain={readAgain}
        accentColor="#D99A50"
        onAccentColor="#12110F"
        weightUnit="kg"
        onOpenExercise={mockOpenExercise}
      />
    );
  }

  it('reads again when Progress says to, and the map shows the workout logged since', async () => {
    const view = render(renderWith(0));
    await screen.findByTestId('muscle-activity-map');
    expect(frontLabel()).toMatch(/Quadriceps: Fresh/);

    mockFetch.mockResolvedValue(legDay);
    view.rerender(renderWith(1));
    await waitFor(() => expect(frontLabel()).toMatch(/Quadriceps: Fatigued/));
    expect(mockFetch).toHaveBeenCalledTimes(2);
  });

  it('reads again as the app comes back to the front', async () => {
    let onChange: ((state: string) => void) | undefined;
    const listen = jest.spyOn(AppState, 'addEventListener').mockImplementation((_, handler) => {
      onChange = handler as (state: string) => void;
      return { remove: jest.fn() } as never;
    });
    render(renderWith(0));
    await screen.findByTestId('muscle-activity-map');

    mockFetch.mockResolvedValue(legDay);
    await act(async () => onChange?.('active'));
    expect(mockFetch).toHaveBeenCalledTimes(2);
    await waitFor(() => expect(frontLabel()).toMatch(/Quadriceps: Fatigued/));
    // Back to a listener that can be removed (restoring jest's own stand-in would leave none).
    listen.mockImplementation(() => ({ remove: jest.fn() }) as never);
  });

  it('keeps only the latest read, never an older one landing late', async () => {
    let finishFirst!: (value: ActivityEntry[]) => void;
    mockFetch.mockReturnValueOnce(new Promise((resolve) => (finishFirst = resolve)));
    const view = render(renderWith(0));
    mockFetch.mockResolvedValueOnce(legDay);
    view.rerender(renderWith(1));
    await waitFor(() => expect(frontLabel()).toMatch(/Quadriceps: Fatigued/));

    await act(async () => finishFirst(entries));
    expect(frontLabel()).toMatch(/Quadriceps: Fatigued/);
  });
});
