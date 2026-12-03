import { fireEvent, render, screen } from '@testing-library/react-native';
import { Animated } from 'react-native';
import { SideMenuContext } from '../design/SideMenu';
import { ProgressHeader } from './ProgressHeader';

describe('ProgressHeader', () => {
  it('opens the side menu from its left -- Achievements are in it, not on the bar', () => {
    jest.useFakeTimers();
    const open = jest.fn();
    render(
      <SideMenuContext.Provider value={{ open }}>
        <ProgressHeader testID="progress-header" scrollY={new Animated.Value(0)} />
      </SideMenuContext.Provider>,
    );

    expect(screen.queryByTestId('progress-open-achievements')).toBeNull();
    fireEvent.press(screen.getByTestId('progress-header-menu'));
    jest.runAllTimers();
    expect(open).toHaveBeenCalled();
    jest.useRealTimers();
  });

  it("is a compact bar whose small title echoes the page's large one", () => {
    render(<ProgressHeader testID="progress-header" scrollY={new Animated.Value(0)} />);

    expect(
      screen.getByTestId('progress-header-small-title', { includeHiddenElements: true }),
    ).toHaveTextContent('Progress');
    // No eyebrow, heading or slogan any more.
    expect(screen.queryByText('PROGRESS')).toBeNull();
    expect(screen.queryByText('Track Your Growth')).toBeNull();
  });
});
