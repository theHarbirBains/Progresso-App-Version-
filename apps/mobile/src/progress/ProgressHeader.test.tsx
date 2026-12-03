import { fireEvent, render, screen, within } from '@testing-library/react-native';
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

  it('carries "Progress" large in the bar itself, at the top of the page', () => {
    render(<ProgressHeader testID="progress-header" scrollY={new Animated.Value(0)} />);

    const header = screen.getByTestId('progress-header');
    expect(within(header).getByTestId('progress-title')).toHaveTextContent('Progress');
    expect(within(header).getByRole('header')).toHaveTextContent('Progress');
    // No eyebrow, heading or slogan any more.
    expect(screen.queryByText('PROGRESS')).toBeNull();
    expect(screen.queryByText('Track Your Growth')).toBeNull();
  });
});
