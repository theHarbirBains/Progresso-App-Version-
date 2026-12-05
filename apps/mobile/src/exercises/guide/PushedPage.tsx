import { useCallback, useEffect, useMemo, useRef, type ReactNode } from 'react';
import { Animated, PanResponder, StyleSheet, useWindowDimensions, View } from 'react-native';
import { colors, spacing } from '../../design/theme';
import { useReduceMotionPreference } from '../../navigation/navigationTransitions';

// Critically damped, about 0.35s -- a page sliding in or away, no bounce (Meet Day's springs).
const PUSH = { stiffness: 322, damping: 36, mass: 1, useNativeDriver: true } as const;

/** Where a flick carries on to (Apple's scroll deceleration, 0.998), from its speed in px/ms. */
export function projectedTravel(velocity: number): number {
  return (velocity * 0.998) / (1 - 0.998);
}

/**
 * A page over everything, as if pushed onto the stack -- the Exercise Guide's, which opens from
 * places that are themselves over the app (a live workout's sheets, the exercise picker), where a
 * real push would land behind them. It slides in from the right; Back (`back`, handed to its
 * children) slides it away the way it came, and so does a swipe from the left edge, following the
 * finger and carrying on as far as the flick would (or springing back). Under Reduce Motion it
 * fades. `onClosed` once it's gone.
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

  // A swipe from the left edge: the page follows the finger 1:1, and is let go to where the flick
  // would carry it -- past halfway, away; otherwise back.
  const edge = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) => g.dx > 6 && Math.abs(g.dx) > Math.abs(g.dy),
        onPanResponderGrant: () => x.stopAnimation(),
        onPanResponderMove: (_, g) => x.setValue(Math.max(0, g.dx)),
        onPanResponderRelease: (_, g) => {
          if (g.dx + projectedTravel(g.vx) > width / 2) back(g.vx);
          else Animated.spring(x, { ...PUSH, toValue: 0, velocity: g.vx }).start();
        },
        onPanResponderTerminate: () => Animated.spring(x, { ...PUSH, toValue: 0 }).start(),
      }),
    [back, width, x],
  );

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
      <Animated.View style={[styles.page, { opacity: shown, transform: [{ translateX: x }] }]}>
        {children(() => back())}
        {/* The left edge, where a swipe takes it back (narrow, clear of Back itself). */}
        <View
          testID={testID ? `${testID}-edge` : undefined}
          style={styles.edge}
          {...edge.panHandlers}
        />
      </Animated.View>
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
  edge: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    width: spacing.md,
  },
});
