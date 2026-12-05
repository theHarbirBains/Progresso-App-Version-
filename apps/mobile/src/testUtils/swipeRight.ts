import { act } from '@testing-library/react-native';
import { State } from 'react-native-gesture-handler';
import { fireGestureHandler, getByGestureTestId } from 'react-native-gesture-handler/jest-utils';

/**
 * A finger swiping right on a page that goes back on one -- SwipeBack, PushedPage -- by its
 * testID: its Gesture Handler pan (`${testID}-pan`) dragged `distance` points right and let go at
 * `velocityX` points a second (a slow drag at 0). Says whether the page took the swipe: false
 * while it has nothing to go back to (its pan is off). Jest's window is 750 points wide, so the
 * default goes past halfway.
 */
export function swipeRight(
  testID: string,
  { distance = 500, velocityX = 0 }: { distance?: number; velocityX?: number } = {},
): boolean {
  const pan = getByGestureTestId(`${testID}-pan`) as unknown as { config?: { enabled?: unknown } };
  if (pan.config?.enabled === false) return false;
  act(() => {
    fireGestureHandler(pan as never, [
      { state: State.BEGAN, translationX: 0 },
      { state: State.ACTIVE, translationX: 20 },
      { state: State.ACTIVE, translationX: distance },
      { state: State.END, translationX: distance, velocityX },
    ]);
  });
  return true;
}
