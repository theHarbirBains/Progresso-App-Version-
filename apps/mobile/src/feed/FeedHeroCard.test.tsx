import { fireEvent, render, screen } from '@testing-library/react-native';
import { FeedHeroCard } from './FeedHeroCard';

const preview = {
  rows: [
    { id: 'p1', name: 'Bench Press', sets: 4, boxes: ['100×8', '100×7', null, null] },
    { id: 'p2', name: 'Cable Fly', sets: 3, boxes: [null, null, null] },
  ],
  more: 2,
  exercises: 4,
  sets: 13,
};

describe('FeedHeroCard', () => {
  it("is the next workout as an attempt card: its name, up next, each exercise's boxes with last time inside", () => {
    const onPress = jest.fn();
    render(
      <FeedHeroCard
        testID="hero"
        status="next"
        title="Push Day"
        detail="Chest, Shoulders · after Pull"
        preview={preview}
        unit="kg"
        actionLabel="Start Workout"
        onPress={onPress}
        accessibilityLabel="Next workout: Push Day"
      />,
    );

    expect(screen.getByTestId('hero')).toHaveTextContent(/Push Day.*Chest, Shoulders · after Pull/);
    expect(screen.getByTestId('hero-up-next')).toHaveTextContent('Up next');
    // Just the words -- no lights beside them (Harbir's call, 2026-12-03).
    expect(screen.queryByLabelText('Not started')).toBeNull();
    expect(screen.getByTestId('hero-plan')).toHaveTextContent(
      /4 exercises · 13 sets.*Last time, kg/,
    );
    expect(screen.getByTestId('hero-plan-0')).toHaveTextContent(/Bench Press.*4 sets/);
    expect(screen.getByTestId('hero-plan-0-box-0')).toHaveTextContent('100×8');
    expect(screen.getByTestId('hero-plan-0-box-1')).toHaveTextContent('100×7');
    expect(screen.getByTestId('hero-plan-0-box-2')).toHaveTextContent('');
    expect(screen.getByTestId('hero-plan-more')).toHaveTextContent('+2 more');

    fireEvent.press(screen.getByTestId('hero'));
    expect(onPress).toHaveBeenCalled();
  });

  it('shows no plan when the day has none, and a workout under way as in progress', () => {
    render(
      <FeedHeroCard
        testID="hero"
        status="live"
        title="Pull Day"
        detail="Your workout · started 6:42 PM"
        actionLabel="Resume Workout"
        onPress={jest.fn()}
        accessibilityLabel="Pull Day. Workout in progress. Resume"
      />,
    );

    expect(screen.getByTestId('hero-live')).toHaveTextContent('In progress');
    expect(screen.queryByTestId('hero-plan')).toBeNull();
    expect(screen.queryByTestId('hero-up-next')).toBeNull();
    expect(screen.getByText('Resume Workout', { includeHiddenElements: true })).toBeTruthy();
  });

  it('is one tap target for VoiceOver, its button hidden from it', () => {
    render(
      <FeedHeroCard
        testID="hero"
        title="Start a Workout"
        detail="Pick a split, or start any workout"
        actionLabel="Start Workout"
        onPress={jest.fn()}
        accessibilityLabel="Start a workout"
      />,
    );

    expect(screen.getByTestId('hero').props.accessibilityLabel).toBe('Start a workout');
    expect(screen.queryByRole('button', { name: 'Start Workout' })).toBeNull();
  });
});
