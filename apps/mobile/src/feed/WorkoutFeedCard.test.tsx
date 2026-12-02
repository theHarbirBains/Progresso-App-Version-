import { fireEvent, render, screen } from '@testing-library/react-native';
import type { CardioValues } from '../cardio/cardioActivities';
import { WorkoutFeedCard, type WorkoutCardData } from './WorkoutFeedCard';

const run: CardioValues = {
  activity: 'outdoor_run',
  name: null,
  durationSeconds: 1800,
  distanceM: 5000,
  speedKmh: null,
  speedSetting: null,
  inclinePercent: null,
  resistanceLevel: null,
  floors: null,
  steps: null,
  strokeRate: null,
  poolLengthM: null,
  laps: null,
  notes: null,
};

const workout = (extra: Partial<WorkoutCardData> = {}): WorkoutCardData => ({
  id: 'w1',
  name: 'Push Day',
  muscleGroups: [],
  durationMinutes: 75,
  completedExerciseCount: 3,
  completedSetCount: 12,
  topSets: [],
  ...extra,
});

function renderCard(data: WorkoutCardData) {
  render(
    <WorkoutFeedCard
      idPrefix="card"
      workout={data}
      authorName="Sam"
      timestamp="2026-11-20T10:00:00Z"
      weightUnit="kg"
    />,
  );
}

describe('WorkoutFeedCard', () => {
  it("lets VoiceOver reach its own buttons -- the card isn't one element folding them in -- and opens from its name", () => {
    const onPress = jest.fn();
    const onMore = jest.fn();
    render(
      <WorkoutFeedCard
        idPrefix="card"
        workout={workout()}
        authorName="Sam"
        timestamp="2026-11-20T10:00:00Z"
        weightUnit="kg"
        onPress={onPress}
        onMore={onMore}
        onAuthorPress={jest.fn()}
      />,
    );

    expect(screen.getByTestId('card-w1')).toHaveProp('accessible', false);
    expect(screen.getByTestId('card-w1-more')).toHaveProp('accessibilityRole', 'button');
    expect(screen.getByTestId('card-w1-name')).toHaveProp('accessibilityRole', 'button');
    expect(screen.getByTestId('card-w1-name')).toHaveProp('accessibilityHint', 'Opens the workout');

    fireEvent.press(screen.getByTestId('card-w1-name'));
    expect(onPress).toHaveBeenCalledTimes(1);
    fireEvent.press(screen.getByTestId('card-w1-more'));
    expect(onMore).toHaveBeenCalledTimes(1);
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('stays one element when it has no buttons of its own', () => {
    render(
      <WorkoutFeedCard
        idPrefix="card"
        workout={workout()}
        authorName="Sam"
        timestamp="2026-11-20T10:00:00Z"
        weightUnit="kg"
        onPress={jest.fn()}
      />,
    );

    expect(screen.getByTestId('card-w1').props.accessible).not.toBe(false);
    expect(screen.getByTestId('card-w1-name').props.accessibilityRole).toBeUndefined();
  });

  it('shows a strength workout as it always has: its duration, exercises and sets', () => {
    renderCard(workout());
    expect(screen.getByTestId('card-w1-duration')).toHaveTextContent(/1h 15m/);
    expect(screen.getByTestId('card-w1-sets')).toHaveTextContent(/12/);
    expect(screen.queryByTestId('card-w1-cardio')).toBeNull();
  });

  it('shows its cardio, and its total time -- the lifting and the cardio together', () => {
    renderCard(workout({ cardio: [run], totalMinutes: 65 }));
    expect(screen.getByTestId('card-w1-duration')).toHaveTextContent(/1h 5m\s*Duration/);
    expect(screen.queryByText('Active')).toBeNull();
    expect(screen.getByTestId('card-w1-sets')).toHaveTextContent(/12/);
    // Its activity's glyph beside it, then its name and figures.
    expect(screen.getByTestId('card-w1-cardio')).toHaveTextContent(
      /Outdoor Running · 30 min · 5 km · 6:00 \/km$/,
    );
  });

  it('counts activities, not exercises and sets, for cardio alone', () => {
    renderCard(
      workout({
        completedExerciseCount: 0,
        completedSetCount: 0,
        cardio: [run],
        totalMinutes: 30,
      }),
    );
    expect(screen.getByTestId('card-w1-duration')).toHaveTextContent(/30 min/);
    expect(screen.getByTestId('card-w1-activities')).toHaveTextContent(/1/);
    expect(screen.queryByTestId('card-w1-sets')).toBeNull();
  });
});
