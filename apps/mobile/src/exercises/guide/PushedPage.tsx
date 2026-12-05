import { useCallback, useEffect, useRef, type ReactNode } from 'react';
import { Animated, StyleSheet, useWindowDimensions, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import { colors } from '../../design/theme';
import { projectedRest } from '../../design/momentum';
import { useReduceMotionPreference } from '../../navigation/navigationTransitions';

// Critically damped, about 0.35s -- a page sliding in or away, no bounce (Meet Day's springs).
const PUSH = { stiffness: 322, damping: 36, mass: 1, useNativeDriver: true } as const;
// How far right the finger goes before the page takes it; up or down (or left) that far first and
// it's the page's own scroll (or its pager) instead.
const TAKE_AFTER = 12;

/**
 * A page over everything, as if pushed onto the stack -- the Exercise Guide's, which opens from
 * places that are themselves over the app (a live workout's sheets, the exercise picker), where a
 * real push would land behind them. It slides in from the right; Back (`back`, handed to its
 * children) slides it away the way it came, and so does a swipe right anywhere on it -- as iPhone's
 * own pages go back (Harbir's ask, 2026-12-05) -- following the finger and carrying on as far as
 * the flick would (or springing back); a drag up or down is the page's scroll, and left its
 * Muscle Groups / Setup pager's. Under Reduce Motion it fades. `onClosed` once it's gone.
 *
 * The swipe is Gesture Handler's native pan, not PanResponder: the guide's page is one native
 * scroll view, which on an iPhone takes the finger before JavaScript is ever asked -- so a
 * PanResponder swipe never came (Harbir, 2026-12-05: "I still can't swipe back"). Its callbacks
 * run on JS (`runOnJS`) to drive the page's own Animated values. It sits in a Modal, outside the
 * app's gesture root, so whoever opens it gives the Modal one (ExerciseGuideSheet).
 */
export function PushedPage({
  visible,
  onClosed,
  children,
  testID,
}: {
  visible: boolean;
  onClosed: () => void;
  children: (back: () => void) => ReactNode;
  testID?: string;
}) {
  const { width } = useWindowDimensions();
  const reduceMotion = useReduceMotionPreference();
  // Where the page is: 0 in place, `width` off to the right.
  const x = useRef(new Animated.Value(width)).current;
  const shown = useRef(new Animated.Value(reduceMotion ? 0 : 1)).current;
  const closing = useRef(false);
  const closed = useRef(onClosed);
  closed.current = onClosed;

  useEffect(() => {
    if (!visible) return undefined;
    closing.current = false;
    if (reduceMotion) {
      x.setValue(0);
      shown.setValue(0);
      const fade = Animated.timing(shown, { toValue: 1, duration: 200, useNativeDriver: true });
      fade.start();
      return () => fade.stop();
    }
    shown.setValue(1);
    x.setValue(width);
    const slide = Animated.spring(x, { ...PUSH, toValue: 0 });
    slide.start();
    return () => slide.stop();
  }, [visible, reduceMotion, width, x, shown]);

  const back = useCallback(
    (velocity = 0) => {
      if (closing.current) return;
      closing.current = true;
      const done = () => closed.current();
      if (reduceMotion) {
        Animated.timing(shown, { toValue: 0, duration: 180, useNativeDriver: true }).start(done);
      } else {
        Animated.spring(x, { ...PUSH, toValue: width, velocity }).start(done);
      }
    },
    [reduceMotion, shown, width, x],
  );

  // A swipe right: the page follows the finger 1:1, and is let go to where the flick would carry
  // it -- past halfway, away; otherwise back. Gesture Handler's speed is in points a second;
  // Animated's springs take points a millisecond.
  const swipe = usePanGesture({
    testID: testID ? `${testID}-pan` : undefined,
    runOnJS: true,
    activeOffsetX: TAKE_AFTER,
    failOffsetX: -TAKE_AFTER,
    failOffsetY: [-TAKE_AFTER, TAKE_AFTER],
    onActivate: () => x.stopAnimation(),
    onUpdate: (event) => x.setValue(Math.max(0, event.translationX)),
    onDeactivate: (event) => {
      const velocity = event.velocityX / 1000;
      if (!event.canceled && projectedRest(event.translationX, event.velocityX) > width / 2) {
        back(velocity);
      } else {
        Animated.spring(x, { ...PUSH, toValue: 0, velocity }).start();
      }
    },
  });

  // What's under it dims as it covers it, and brightens as it's swiped away.
  const under = x.interpolate({
    inputRange: [0, width],
    outputRange: [0.3, 0],
    extrapolate: 'clamp',
  });

  return (
    <View testID={testID} style={StyleSheet.absoluteFill}>
      <Animated.View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, styles.under, { opacity: reduceMotion ? 0 : under }]}
      />
      <GestureDetector gesture={swipe}>
        <Animated.View
          testID={testID ? `${testID}-swipe` : undefined}
          style={[styles.page, { opacity: shown, transform: [{ translateX: x }] }]}
          onAccessibilityEscape={() => back()}
        >
          {children(() => back())}
        </Animated.View>
      </GestureDetector>
    </View>
  );
}

const styles = StyleSheet.create({
  under: {
    backgroundColor: '#000',
  },
  page: {
    flex: 1,
    backgroundColor: colors.background,
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 12,
    shadowOffset: { width: -4, height: 0 },
  },
});
