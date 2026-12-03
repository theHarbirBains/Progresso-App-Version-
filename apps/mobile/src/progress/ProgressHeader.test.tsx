import { fireEvent, render, screen } from '@testing-library/react-native';
import { Animated } from 'react-native';
import { ProgressHeader } from './ProgressHeader';

describe('ProgressHeader', () => {
  it('opens Achievements from its award -- there is no menu any more', () => {
    const onOpenAchievements = jest.fn();
    render(
      <ProgressHeader onOpenAchievements={onOpenAchievements} scrollY={new Animated.Value(0)} />,
    );

    expect(screen.queryByTestId('progress-open-menu')).toBeNull();
    fireEvent.press(screen.getByTestId('progress-open-achievements'));

    expect(onOpenAchievements).toHaveBeenCalled();
  });

  it("is a compact bar whose small title echoes the page's large one", () => {
    render(
      <ProgressHeader
        testID="progress-header"
        onOpenAchievements={jest.fn()}
        scrollY={new Animated.Value(0)}
      />,
    );

    expect(
      screen.getByTestId('progress-header-small-title', { includeHiddenElements: true }),
    ).toHaveTextContent('Progress');
    // No eyebrow, heading or slogan any more.
    expect(screen.queryByText('PROGRESS')).toBeNull();
    expect(screen.queryByText('Track Your Growth')).toBeNull();
  });
});
