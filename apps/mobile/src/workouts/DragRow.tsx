import type { ReactNode } from 'react';
import { View } from 'react-native';
import Animated, { useAnimatedStyle, withSpring } from 'react-native-reanimated';
import { useReduceMotionPreference } from '../navigation/navigationTransitions';
import type { DragItem } from './useDragReorder';

/** The held card, lifted a little off the page. */
export const LIFTED_SCALE = 1.02;

interface Props {
  /** The card's drag (useDragReorder's `item(key)`); left out, the card just sits in the list. */
  item?: DragItem | null;
  children: ReactNode;
}

/**
 * One card in a list that drags to reorder: moved by its offset (the finger, for the one held --
 * on the UI thread -- or making room, for the rest), the held one lifted a little and above the
 * rest. Under Reduce Motion it isn't lifted; it still follows the finger, the person's own move.
 */
export function DragRow({ item, children }: Props) {
  const reduceMotion = useReduceMotionPreference();
  const offset = item?.offset;
  const lifted = (item?.dragged ?? false) && !reduceMotion;
  const style = useAnimatedStyle(
    () => ({
      transform: [
        { translateY: offset ? offset.value : 0 },
        {
          scale: withSpring(lifted ? LIFTED_SCALE : 1, { stiffness: 420, damping: 38, mass: 1 }),
        },
      ],
    }),
    // No dependency list: on the phone the worklet captures what it reads by itself (a list there
    // is ignored, with a warning).
  );

  if (!item) return <View>{children}</View>;
  return (
    <Animated.View style={[style, { zIndex: item.zIndex }]}>
      {/* Measured (as it lies shrunk) through a plain view of its own. */}
      <View ref={item.ref} onLayout={item.onLayout} collapsable={false}>
        {children}
      </View>
    </Animated.View>
  );
}
