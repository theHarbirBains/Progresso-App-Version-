import { Feather } from '@expo/vector-icons';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useReduceMotionPreference } from '../navigation/navigationTransitions';
import { haptic, type HapticKind } from './haptics';
import { Text } from './Text';
import { SWIPE_ACTION_WIDTH } from './SwipeToDelete';
import { colors, spacing, typeScale } from './theme';

/** How far left (a share of the row's width) a row must go, or be thrown, to be removed. */
export const REMOVE_AT = 0.4;
/**
 * How far a finger moves left before the row follows it -- less than that, and a scroll's drift.
 * Short, so a set beats the Lifting/Cardio pages to a sideways drag (a row only nudged springs
 * back, but a page turned by mistake leaves the workout).
 */
const START_AFTER = 8;
/** How far it moves up or down first and it's a scroll, never a swipe. */
const SCROLL_FIRST = 10;
/** How long the row takes to slide the rest of the way off once let go past REMOVE_AT. */
const SLIDE_OFF_MS = 180;
/** Remove, grown a little once letting go would remove the row. */
const ARMED_SCALE = 1.15;

/**
 * Where a throw would come to rest -- Apple's projection (decelerationRate 0.998, a scroll's), so
 * a quick flick removes a row it hasn't dragged far, as a flick throws a scroll.
 */
function projected(position: number, velocity: number): number {
  'worklet';
  const rate = 0.998;
  return position + ((velocity / 1000) * rate) / (1 - rate);
}

interface Props {
  children: ReactNode;
  /** Called once the row has gone (left out: the row doesn't swipe). */
  onRemove?: () => void;
  testID?: string;
}

/**
 * A row that swipes left to be removed (Harbir's pick: a live set swiped away, with Undo where it
 * was -- the card's to show). It follows the finger 1:1 from a little way in, so a scroll that
 * drifts sideways never moves it; behind it, Remove in the destructive red comes up as it goes.
 * Past REMOVE_AT of its width (or thrown there) it's armed, with a light tap, and let go it slides
 * the rest of the way off and calls onRemove; short of it, it springs back from where it is at the
 * finger's speed. Under Reduce Motion it still follows the finger -- that's the person's own
 * movement -- but goes at once and settles back without a spring. Behind it, Remove looks as
 * SwipeToDelete's Delete does; unlike that row it never stops open -- swiped far enough it's gone,
 * Undo (not a question) being the way back.
 *
 * Gesture Handler and Reanimated, not PanResponder: the live workout's Lifting and Cardio pages
 * are a sideways ScrollView, and only a native gesture reliably takes the finger first. There's
 * no swipe for VoiceOver (a swipe there moves between items): the row's own accessibility action
 * removes it (SetRow's lights).
 */
export function SwipeToRemove({ children, onRemove, testID }: Props) {
  const reduceMotion = useReduceMotionPreference();
  const x = useSharedValue(0);
  const width = useSharedValue(0);
  const armed = useSharedValue(false);

  const feel = (kind: HapticKind) => haptic(kind);
  const removed = () => onRemove?.();

  const pan = usePanGesture({
    testID: testID ? `${testID}-pan` : undefined,
    enabled: onRemove !== undefined,
    activeOffsetX: -START_AFTER,
    failOffsetY: [-SCROLL_FIRST, SCROLL_FIRST],
    onUpdate: (event) => {
      'worklet';
      // Only left: past its resting place to the right it doesn't go.
      x.value = Math.min(0, event.translationX);
      const past = width.value > 0 && -x.value >= width.value * REMOVE_AT;
      if (past !== armed.value) {
        armed.value = past;
        scheduleOnRN(feel, past ? 'light' : 'selection');
      }
    },
    onDeactivate: (event) => {
      'worklet';
      armed.value = false;
      const goes =
        width.value > 0 && -projected(x.value, event.velocityX) >= width.value * REMOVE_AT;
      if (goes) {
        if (reduceMotion) {
          x.value = -width.value;
          scheduleOnRN(removed);
          return;
        }
        x.value = withTiming(-width.value, { duration: SLIDE_OFF_MS }, (finished) => {
          'worklet';
          if (finished) scheduleOnRN(removed);
        });
        return;
      }
      x.value = reduceMotion
        ? withTiming(0, { duration: 120 })
        : withSpring(0, { stiffness: 420, damping: 38, mass: 1, velocity: event.velocityX });
    },
  });

  const rowStyle = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  // Remove comes up as the row uncovers it (nothing behind a row at rest), and grows a little
  // once it's armed -- so letting go there plainly removes it, haptics on or off.
  const behindStyle = useAnimatedStyle(() => ({
    opacity: interpolate(-x.value, [16, SWIPE_ACTION_WIDTH], [0, 1], Extrapolation.CLAMP),
    transform: [
      {
        scale: reduceMotion
          ? armed.value
            ? ARMED_SCALE
            : 1
          : withSpring(armed.value ? ARMED_SCALE : 1, { stiffness: 420, damping: 38, mass: 1 }),
      },
    ],
  }));

  if (!onRemove) return <>{children}</>;

  return (
    <View
      testID={testID}
      style={styles.frame}
      onLayout={(event) => {
        width.value = event.nativeEvent.layout.width;
      }}
    >
      <Animated.View
        style={[styles.behind, behindStyle]}
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
      >
        <Feather name="trash-2" size={18} color={colors.destructive} />
        <Text style={styles.behindLabel}>Remove</Text>
      </Animated.View>
      <GestureDetector gesture={pan}>
        <Animated.View style={[styles.row, rowStyle]}>{children}</Animated.View>
      </GestureDetector>
    </View>
  );
}

const styles = StyleSheet.create({
  // The row slides off within its own width, never across the page's margin.
  frame: {
    overflow: 'hidden',
  },
  // As SwipeToDelete's: a trash glyph over the word in the destructive colour, on the row's own
  // surface, never a filled red block (DESIGN.md).
  behind: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    width: SWIPE_ACTION_WIDTH,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
  },
  behindLabel: {
    ...typeScale.caption,
    color: colors.destructive,
  },
  // Covers Remove until it moves: the ground the live workout's sections sit on.
  row: {
    backgroundColor: colors.background,
  },
});
