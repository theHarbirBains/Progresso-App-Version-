import type { ReactElement } from 'react';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import { scheduleOnRN } from 'react-native-worklets';
import { HOLD_MS, NOT_MEASURED, type DragHoldTarget } from './useDragReorder';

interface Props {
  /** The card's hold (useDragReorder's DragItem `hold`); left out, the child is just itself. */
  hold?: DragHoldTarget;
  /** One view: a card's name, or its grip. */
  children: ReactElement;
  /** Names the gesture `${testID}-hold`, for tests. */
  testID?: string;
}

/**
 * Held for HOLD_MS, a card's name or grip picks the card up (useDragReorder): from then the card
 * follows the finger on the UI thread, while where it would land is worked out in JavaScript. A
 * finger that moves before the hold is up is a scroll, and the hold fails. Let go, it drops there;
 * the touch taken away, nothing moves.
 */
export function DragHold({ hold, children, testID }: Props) {
  const pickUp = (key: string) => hold?.controls.pickUp(key);
  const move = (pageY: number) => hold?.controls.move(pageY);
  const drop = (canceled: boolean) => (canceled ? hold?.controls.cancel() : hold?.controls.drop());

  const offset = hold?.offset;
  const center = hold?.center;
  const key = hold?.key ?? '';

  const gesture = usePanGesture({
    testID: testID ? `${testID}-hold` : undefined,
    enabled: hold !== undefined,
    activateAfterLongPress: HOLD_MS,
    onActivate: () => {
      'worklet';
      scheduleOnRN(pickUp, key);
    },
    onUpdate: (event) => {
      'worklet';
      // The card under the finger, once its middle is measured as it lies shrunk.
      if (offset && center && center.value !== NOT_MEASURED) {
        offset.value = event.absoluteY - center.value;
      }
      scheduleOnRN(move, event.absoluteY);
    },
    onDeactivate: (event) => {
      'worklet';
      scheduleOnRN(drop, event.canceled);
    },
  });

  if (!hold) return children;
  return <GestureDetector gesture={gesture}>{children}</GestureDetector>;
}
