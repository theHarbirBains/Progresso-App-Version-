import { render, screen } from '@testing-library/react-native';
import { ConsistencyBlock } from './ConsistencyBlock';

const DAY_MS = 24 * 60 * 60 * 1000;

function daysAgo(days: number): { performedAt: string } {
  return { performedAt: new Date(Date.now() - days * DAY_MS).toISOString() };
}

function renderBlock(workouts: { performedAt: string }[], weeklyGoal: number | null = 3) {
  render(
    <ConsistencyBlock
      workouts={workouts}
      weeklyGoal={weeklyGoal}
      accentColor="#D99A50"
      onOpenHistory={jest.fn()}
    />,
  );
}

describe('ConsistencyBlock', () => {
  it('averages a new account only over the weeks since its first workout -- never weeks before it, as 0', () => {
    renderBlock([daysAgo(0), daysAgo(0)]);

    // Two workouts this week, the account's only week: an average of 2, not 2 / 12.
    expect(screen.getByTestId('progress-consistency-average')).toHaveTextContent(/^2/);
    expect(screen.getByTestId('progress-consistency-this-week')).toHaveTextContent(/^2/);
    expect(screen.getByTestId('progress-consistency-goal')).toHaveTextContent(
      'Your goal is 3 a week',
    );
  });

  it('says what it shows for an account in its first week with no weekly goal', () => {
    renderBlock([daysAgo(0)], null);

    expect(screen.getByTestId('progress-consistency-goal')).toHaveTextContent('Workouts this week');
  });

  it('counts the last 12 weeks, quiet ones as 0, once the first workout is older than that', () => {
    // One workout this week, one 3 weeks back, and the first ever a year ago.
    renderBlock([daysAgo(0), daysAgo(21), daysAgo(365)]);

    expect(screen.getByTestId('progress-consistency-average')).toHaveTextContent(/^0\.2/);
    expect(screen.getByTestId('progress-consistency-goal')).toHaveTextContent(
      '0 of the last 12 weeks reached your goal of 3 a week',
    );
  });
});
