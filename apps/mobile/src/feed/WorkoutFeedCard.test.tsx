import { StyleSheet } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { colors } from '../design/theme';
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
    render(
      <WorkoutFeedCard
        idPrefix="card"
        workout={workout()}
        authorName="Sam"
        timestamp="2026-11-20T10:00:00Z"
        weightUnit="kg"
        onPress={onPress}
        onAuthorPress={jest.fn()}
      />,
    );

    expect(screen.getByTestId('card-w1')).toHaveProp('accessible', false);
    // No More button: report and block are on the workout's own page.
    expect(screen.queryByTestId('card-w1-more')).toBeNull();
    expect(screen.getByTestId('card-w1-author')).toHaveProp('accessibilityRole', 'button');
    expect(screen.getByTestId('card-w1-name')).toHaveProp('accessibilityRole', 'button');
    expect(screen.getByTestId('card-w1-name')).toHaveProp('accessibilityHint', 'Opens the workout');

    fireEvent.press(screen.getByTestId('card-w1-name'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('opens the workout from a top set too -- its carousel takes its own touches, so it swipes', () => {
    const onPress = jest.fn();
    render(
      <WorkoutFeedCard
        idPrefix="card"
        workout={workout({
          topSets: [
            {
              exerciseId: 'bench',
              exerciseName: 'Bench Press',
              photoUrl: null,
              measurementType: 'weight_reps',
              weightKg: 100,
              reps: 5,
              durationSeconds: null,
            },
            {
              exerciseId: 'row',
              exerciseName: 'Seated Row',
              photoUrl: null,
              measurementType: 'weight_reps',
              weightKg: 70,
              reps: 10,
              durationSeconds: null,
            },
          ],
        })}
        authorName="Sam"
        timestamp="2026-11-20T10:00:00Z"
        weightUnit="kg"
        onPress={onPress}
      />,
    );

    fireEvent.press(screen.getByTestId('card-w1-top-sets-slide-row'));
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

  it('shows a strength workout as one line of figures: its duration, exercises and sets', () => {
    renderCard(workout());
    expect(screen.getByTestId('card-w1-figures')).toHaveTextContent(
      '1h 15m · 3 exercises · 12 sets',
    );
    expect(screen.queryByTestId('card-w1-cardio')).toBeNull();
  });

  it('is a row, not a card: no surface of its own, a hairline above it only when asked', () => {
    const { rerender } = render(
      <WorkoutFeedCard
        idPrefix="card"
        workout={workout()}
        authorName="Sam"
        timestamp="2026-11-20T10:00:00Z"
        weightUnit="kg"
      />,
    );
    const first = StyleSheet.flatten(screen.getByTestId('card-w1').props.style);
    expect(first.backgroundColor).toBeUndefined();
    expect(first.borderTopWidth).toBeUndefined();

    rerender(
      <WorkoutFeedCard
        idPrefix="card"
        workout={workout()}
        authorName="Sam"
        timestamp="2026-11-20T10:00:00Z"
        weightUnit="kg"
        divider
      />,
    );
    const next = StyleSheet.flatten(screen.getByTestId('card-w1').props.style);
    expect(next.borderTopWidth).toBe(StyleSheet.hairlineWidth);
    expect(next.borderTopColor).toBe(colors.hairlineStrong);
    // A little more room either side of each workout than a list row has.
    expect(next.paddingVertical).toBe(20);
  });

  it('names who and when in its byline, and says "set" and "exercise" for one', () => {
    renderCard(workout({ completedExerciseCount: 1, completedSetCount: 1, durationMinutes: null }));
    expect(screen.getByTestId('card-w1')).toHaveTextContent(/Sam · Fri, Nov 20, 2026\s*Push Day/);
    expect(screen.getByTestId('card-w1-figures')).toHaveTextContent('1 exercise · 1 set');
    expect(screen.queryByTestId('card-w1-duration')).toBeNull();
  });

  it('shows its cardio, and its total time -- the lifting and the cardio together', () => {
    renderCard(workout({ cardio: [run], totalMinutes: 65 }));
    expect(screen.getByTestId('card-w1-duration')).toHaveTextContent(/^1h 5m/);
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
