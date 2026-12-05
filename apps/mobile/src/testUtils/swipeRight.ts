import { act } from '@testing-library/react-native';
import { fakeTouch } from './fakeTouch';

type Responder = { props: Record<string, ((event: unknown) => unknown) | undefined> };

/**
 * A finger swiping right across `view` -- a quick flick of `distance` points, or a slow drag with
 * `slow` -- through its PanResponder, as a person's would. Says whether the view took the swipe.
 */
export function swipeRight(
  view: unknown,
  { distance = 300, slow = false }: { distance?: number; slow?: boolean } = {},
): boolean {
  const { props } = view as Responder;
  const start = fakeTouch(20, 2, 16);
  let claimed = false;
  act(() => {
    // On the way down first, as a phone asks: it's where a PanResponder reads the move.
    props.onMoveShouldSetResponderCapture?.(start);
    claimed = props.onMoveShouldSetResponder?.(start) === true;
    if (!claimed) return;
    props.onResponderGrant?.(start);
    const end = fakeTouch(distance, 4, slow ? 4000 : 100, { x: 20, y: 2, time: 16 });
    props.onResponderMove?.(end);
    props.onResponderRelease?.(end);
  });
  return claimed;
}
