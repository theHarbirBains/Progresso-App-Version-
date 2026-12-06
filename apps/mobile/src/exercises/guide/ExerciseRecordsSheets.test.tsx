import { fireEvent, render, screen } from '@testing-library/react-native';
import { fetchExerciseLogs, type ExerciseLog, type SetRecord } from '../../workouts/workoutQueries';
import { ExerciseRecordsSheets } from './ExerciseRecordsSheets';

jest.mock('../../profile/profileContext', () => ({
  ...jest.requireActual('../../profile/profileContext'),
  useProfileIfAny: () => ({ id: 'user-1', weightUnit: 'kg', gender: null }),
}));
jest.mock('../../lib/supabase', () => ({ supabase: { from: jest.fn() } }));
jest.mock('../../workouts/topSetRanges', () => ({
  useRangeFor: () => () => ({ min: 8, max: 12 }),
}));
jest.mock('../../workouts/workoutQueries', () => ({
  ...jest.requireActual('../../workouts/workoutQueries'),
  fetchExerciseLogs: jest.fn(),
}));

let ids = 0;
function set(
  setIndex: number,
  weightKg: number | null,
  reps: number | null,
  extra: Partial<SetRecord> = {},
): SetRecord {
  ids += 1;
  return {
    id: `set-${ids}`,
    setIndex,
    side: null,
    weightKg,
    reps,
    durationSeconds: null,
    completedAt: '2026-11-01T10:00:00Z',
    ...extra,
  };
}

const log = (n: number, performedAt: string, sets: SetRecord[]): ExerciseLog => ({
  workoutId: `w${n}`,
  workoutExerciseId: `we${n}`,
  performedAt,
  measurementType: 'weight_reps',
  sets,
});

const logs: ExerciseLog[] = [
  log(1, '2026-11-01T10:00:00Z', [set(0, 50, 10), set(1, 55, 8), set(2, 40, 6, { isDrop: true })]),
  log(2, '2026-11-08T10:00:00Z', [
    set(0, 20, 10, { isWarmup: true }),
    set(1, 60, 9),
    set(2, 55, 11),
    set(3, 70, 1),
  ]),
];

function renderHistory(onClose = jest.fn()) {
  render(
    <ExerciseRecordsSheets
      testID="history"
      exerciseId="ex-1"
      exerciseName="Leg Extension"
      measurementType="weight_reps"
      open="history"
      onClose={onClose}
    />,
  );
  return onClose;
}

beforeEach(() => {
  jest.mocked(fetchExerciseLogs).mockReset().mockResolvedValue(logs);
});

// View History in a live workout (Harbir's ask, 2026-12-05): a sheet over the workout.
describe('the History sheet', () => {
  it('heads with the exercise and how many times it was done, its PR and 1 Rep Max held above', async () => {
    renderHistory();
    expect(await screen.findByTestId('history-history-count')).toHaveTextContent('2 times');
    expect(screen.getByText('Leg Extension')).toBeTruthy();
    expect(fetchExerciseLogs).toHaveBeenCalledWith('user-1', 'ex-1');
    expect(screen.getByTestId('history-history-pr')).toHaveTextContent(
      /60kg × 9.*Your best top set/,
    );
    expect(screen.getByTestId('history-history-one-rep-max')).toHaveTextContent(/1 Rep Max.*70kg/);
  });

  it('lists every time, newest first, with every working set and its top set marked', async () => {
    renderHistory();
    const latest = await screen.findByTestId('history-history-0');
    // No warm-up; the single is a working set like any other.
    expect(latest).toHaveTextContent(/60kg × 9.*55kg × 11.*70kg × 1/);
    expect(latest).not.toHaveTextContent(/20kg × 10/);
    expect(screen.getByTestId('history-history-0-top-set')).toHaveTextContent('60kg × 9');
    expect(screen.getByTestId('history-history-0-pr')).toBeTruthy();
    // A drop belongs to its set: never one of its own.
    const first = screen.getByTestId('history-history-1');
    expect(first).toHaveTextContent(/50kg × 10.*55kg × 8/);
    expect(first).not.toHaveTextContent(/40kg × 6/);
    expect(screen.queryByTestId('history-history-1-pr')).toBeNull();
  });

  it("names a unilateral set's sides, Left first -- once with 'each' where they match", async () => {
    jest
      .mocked(fetchExerciseLogs)
      .mockResolvedValue([
        log(3, '2026-11-20T10:00:00Z', [
          set(0, 12, 10, { side: 'left' }),
          set(0, 12, 10, { side: 'right' }),
          set(1, 12, 8, { side: 'right' }),
          set(1, 12, 9, { side: 'left' }),
        ]),
      ]);
    renderHistory();
    const session = await screen.findByTestId('history-history-0');
    expect(session).toHaveTextContent(/12kg × 10 each.*L 12kg × 9 · R 12kg × 8/);
    expect(session).not.toHaveTextContent(/12kg × 10 \/ 12kg × 10/);
  });

  it("says when it can't be read, and tries again", async () => {
    jest.mocked(fetchExerciseLogs).mockRejectedValueOnce(new Error('offline'));
    renderHistory();
    fireEvent.press(await screen.findByTestId('history-error-retry'));
    expect(await screen.findByTestId('history-history-0')).toBeTruthy();
  });

  it('says so with nothing logged yet', async () => {
    jest.mocked(fetchExerciseLogs).mockResolvedValue([]);
    renderHistory();
    expect(await screen.findByTestId('history-empty')).toHaveTextContent('No history yet');
  });
});
