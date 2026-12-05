import { render, screen, waitFor } from '@testing-library/react-native';
import { NavigationContext, NavigationRouteContext } from '@react-navigation/native';
import type { ReactNode } from 'react';
import { Text } from 'react-native';
import * as navigationTransitions from '../navigation/navigationTransitions';
import { swipeRight } from '../testUtils/swipeRight';
import { isSwipeBack, SwipeBack } from './SwipeBack';

function inScreen(routeName: string, setOptions: jest.Mock, children: ReactNode) {
  return (
    <NavigationContext.Provider value={{ setOptions } as never}>
      <NavigationRouteContext.Provider value={{ key: 'route', name: routeName } as never}>
        {children}
      </NavigationRouteContext.Provider>
    </NavigationContext.Provider>
  );
}

afterEach(() => jest.restoreAllMocks());

describe('isSwipeBack', () => {
  it('is a clear drag to the right -- never a scroll, a left swipe or a tap', () => {
    expect(isSwipeBack(20, 2)).toBe(true);
    expect(isSwipeBack(20, 15)).toBe(false);
    expect(isSwipeBack(-20, 0)).toBe(false);
    expect(isSwipeBack(6, 0)).toBe(false);
  });
});

describe('SwipeBack', () => {
  it('goes back on a swipe right, as Back does', async () => {
    const onBack = jest.fn();
    render(
      <SwipeBack onBack={onBack} testID="page">
        <Text>Step two</Text>
      </SwipeBack>,
    );

    expect(swipeRight(screen.getByTestId('page'))).toBe(true);

    await waitFor(() => expect(onBack).toHaveBeenCalledTimes(1), { timeout: 3000 });
  });

  it('stays put after a short, slow drag', async () => {
    const onBack = jest.fn();
    render(
      <SwipeBack onBack={onBack} testID="page">
        <Text>Step two</Text>
      </SwipeBack>,
    );

    swipeRight(screen.getByTestId('page'), { distance: 60, slow: true });

    await new Promise((resolve) => setTimeout(resolve, 600));
    expect(onBack).not.toHaveBeenCalled();
  });

  it('leaves the swipe alone with nothing to go back to', () => {
    render(
      <SwipeBack onBack={null} testID="page">
        <Text>Step one</Text>
      </SwipeBack>,
    );

    expect(swipeRight(screen.getByTestId('page'))).toBe(false);
  });

  it('goes back at once under Reduce Motion', () => {
    jest.spyOn(navigationTransitions, 'useReduceMotionPreference').mockReturnValue(true);
    const onBack = jest.fn();
    render(
      <SwipeBack onBack={onBack} testID="page">
        <Text>Step two</Text>
      </SwipeBack>,
    );

    swipeRight(screen.getByTestId('page'));

    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it("goes back on VoiceOver's escape", () => {
    const onBack = jest.fn();
    render(
      <SwipeBack onBack={onBack} testID="page">
        <Text>Step two</Text>
      </SwipeBack>,
    );

    // Called as iPhone calls it (the test library skips a view that declines touch starts).
    screen.getByTestId('page').props.onAccessibilityEscape();

    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it("holds the page's own swipe back while a step can be gone back from, then gives it back", () => {
    const setOptions = jest.fn();
    const { rerender } = render(
      inScreen(
        'FoodLibrary',
        setOptions,
        <SwipeBack onBack={jest.fn()}>
          <Text>Log it</Text>
        </SwipeBack>,
      ),
    );
    expect(setOptions).toHaveBeenLastCalledWith({ gestureEnabled: false });

    rerender(
      inScreen(
        'FoodLibrary',
        setOptions,
        <SwipeBack onBack={null}>
          <Text>The library</Text>
        </SwipeBack>,
      ),
    );
    expect(setOptions).toHaveBeenLastCalledWith({ gestureEnabled: true });
  });

  it("leaves a task page's swipe down alone", () => {
    const setOptions = jest.fn();
    render(
      inScreen(
        'FoodSearch',
        setOptions,
        <SwipeBack onBack={jest.fn()}>
          <Text>Log it</Text>
        </SwipeBack>,
      ),
    );

    expect(setOptions).not.toHaveBeenCalled();
  });
});
