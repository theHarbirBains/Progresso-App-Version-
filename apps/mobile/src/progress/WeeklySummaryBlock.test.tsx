import { fireEvent, render, screen } from '@testing-library/react-native';
import { expectNoBareText } from '../testUtils/expectNoBareText';
import type { WeekSummaries } from './useWeeklySummaries';
import { computeWeeklySummary, weekRange, type WeeklySummary } from './weeklySummary';
import { WeeklySummaryBlock, weekLabel } from './WeeklySummaryBlock';

const NOW = new Date(2026, 9, 21, 15, 0);
const THIS_WEEK = weekRange(NOW);
const LAST_WEEK = weekRange(NOW, 1);

const busyWeek: WeeklySummary = {
  training: { workoutDays: 3, workouts: 3, sets: 48, goalDays: 4 },
  muscleGroups: [{ group: 'chest', label: 'Chest', sets: 14, averageSets: 10 }],
  strength: [
    {
      exerciseId: 'bench',
      exerciseName: 'Bench Press',
      photoUrl: 'https://example.com/bench.jpg',
      gym: 'Fit4Less Downtown',
      attachment: 'Wide grip bar',
      top: { weightKg: 85, reps: 6 },
      previousBest: { weightKg: 82.5, reps: 8 },
    },
    {
      exerciseId: 'squat',
      exerciseName: 'Squat',
      top: { weightKg: 100, reps: 5 },
      previousBest: null,
    },
  ],
  isEmpty: false,
};

const emptyWeek = computeWeeklySummary({
  week: LAST_WEEK,
  workouts: [],
  sets: [],
  weeklyWorkoutGoal: null,
});

const summaries: WeekSummaries = {
  thisWeek: { range: THIS_WEEK, summary: busyWeek },
  lastWeek: { range: LAST_WEEK, summary: emptyWeek },
};

function renderBlock(props: Partial<Parameters<typeof WeeklySummaryBlock>[0]> = {}) {
  render(<WeeklySummaryBlock summaries={summaries} error={null} weightUnit="kg" {...props} />);
}

describe('weekLabel', () => {
  it('names the week by its Monday and Sunday', () => {
    expect(weekLabel(THIS_WEEK)).toBe('Oct 19 – 25');
    expect(weekLabel(weekRange(new Date(2026, 9, 1)))).toBe('Sep 28 – Oct 4');
  });
});

describe('WeeklySummaryBlock', () => {
  it('opens on this week, with its dates, a step back to last week and none forward', () => {
    renderBlock();

    expect(screen.getByTestId('weekly-summary-dates')).toHaveTextContent('Oct 19 – 25');
    expect(screen.getByTestId('weekly-summary-week-thisWeek')).toBeDisabled();
    expect(screen.getByTestId('weekly-summary-week-lastWeek')).not.toBeDisabled();
  });

  it('leads with the workout days as its one big figure, the days trained under it -- no bars', () => {
    renderBlock({
      workouts: [
        { performedAt: new Date(2026, 9, 19, 9).toISOString() },
        { performedAt: new Date(2026, 9, 21, 7).toISOString() },
        // Last week's: not this week's.
        { performedAt: new Date(2026, 9, 14, 9).toISOString() },
      ],
      now: NOW,
    });

    expect(screen.getByTestId('weekly-summary-workout-days')).toHaveTextContent('3 of 4');
    // Monday to Sunday, the days trained filled.
    expect(screen.getByTestId('weekly-summary-days-0-trained')).toBeTruthy();
    expect(screen.getByTestId('weekly-summary-days-2-trained')).toBeTruthy();
    expect(screen.queryByTestId('weekly-summary-days-1-trained')).toBeNull();
    expect(screen.getByTestId('weekly-summary-days').props.accessibilityLabel).toBe(
      'Trained Monday and Wednesday',
    );
    expect(screen.queryByTestId('progress-consistency-chart')).toBeNull();

    fireEvent.press(screen.getByTestId('weekly-summary-week-lastWeek'));
    expect(screen.getByTestId('weekly-summary-days').props.accessibilityLabel).toBe(
      'Trained Wednesday',
    );
    expect(screen.getByTestId('weekly-summary-week-thisWeek')).not.toBeDisabled();
  });

  it('shows the training as widgets against last week, and never nutrition -- the Nutrition view’s', () => {
    renderBlock({
      summaries: {
        ...summaries,
        lastWeek: {
          range: LAST_WEEK,
          summary: { ...busyWeek, training: { ...busyWeek.training, workouts: 2, sets: 30 } },
        },
      },
    });

    expect(screen.getByTestId('weekly-summary-workouts-value')).toHaveTextContent('3');
    expect(screen.getByTestId('weekly-summary-workouts-note')).toHaveTextContent('2 last week');
    expect(screen.getByTestId('weekly-summary-sets-value')).toHaveTextContent('48');
    expect(screen.getByTestId('weekly-summary-sets-note')).toHaveTextContent('30 last week');
    expect(screen.getByTestId('weekly-summary-muscles-value')).toHaveTextContent('1');
    expect(screen.getByTestId('weekly-summary-muscles-note')).toHaveTextContent(
      'Most: Chest, 14 sets',
    );
    expect(screen.queryByTestId('weekly-summary-nutrition')).toBeNull();
    expect(screen.queryByText(/calories|protein/i)).toBeNull();
  });

  it("shows the main lifts' top sets in the chosen unit, against the weeks before", () => {
    renderBlock({ weightUnit: 'lb' });

    expect(screen.getByTestId('weekly-summary-strength')).toHaveTextContent(/Top Sets/);
    expect(screen.getByTestId('weekly-summary-lift-bench-value')).toHaveTextContent('187.4 lb × 6');
    expect(screen.getByTestId('weekly-summary-lift-bench-note')).toHaveTextContent(
      'Before: 181.9 lb × 8',
    );
    expect(screen.getByTestId('weekly-summary-lift-squat-note')).toHaveTextContent(
      'First in 4 weeks',
    );
  });

  it("condenses an exercise's name to its everyday one, so it fits its tile on a line", () => {
    const thisWeek = summaries.thisWeek;
    renderBlock({
      summaries: {
        ...summaries,
        thisWeek: {
          ...thisWeek,
          summary: {
            ...thisWeek.summary,
            strength: [
              { ...thisWeek.summary.strength[1]!, exerciseName: 'Bar Pushdowns (Normal Stack)' },
            ],
          },
        },
      },
    });

    expect(screen.getByText('Bar Pushdowns')).toBeTruthy();
    expect(screen.queryByText(/Normal Stack/)).toBeNull();
  });

  it('switches to last week, which says when nothing was logged', () => {
    renderBlock();

    fireEvent.press(screen.getByTestId('weekly-summary-week-lastWeek'));

    expect(screen.getByTestId('weekly-summary-dates')).toHaveTextContent('Oct 12 – 18');
    expect(screen.getByTestId('weekly-summary-empty')).toHaveTextContent(
      'Nothing was logged last week.',
    );
    expect(screen.queryByTestId('weekly-summary-training')).toBeNull();
  });

  it('leaves out what needs a target when there is none', () => {
    renderBlock({
      summaries: {
        ...summaries,
        thisWeek: {
          range: THIS_WEEK,
          summary: {
            ...busyWeek,
            training: { ...busyWeek.training, goalDays: null },
          },
        },
      },
    });

    expect(screen.getByTestId('weekly-summary-workout-days')).toHaveTextContent(/^3/);
    // No weekly goal: the days alone, never "of" one.
    expect(screen.getByTestId('weekly-summary-workout-days')).not.toHaveTextContent(/of/);
  });

  it('shows the loading and error states', () => {
    renderBlock({ summaries: null });
    expect(screen.getByTestId('weekly-summary-loading')).toBeTruthy();

    renderBlock({ summaries: null, error: 'network error' });
    expect(screen.getByTestId('weekly-summary-error')).toHaveTextContent('network error');
  });

  it('renders no bare text outside <Text>', () => {
    renderBlock();

    expectNoBareText();
  });
});
