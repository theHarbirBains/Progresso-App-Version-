import { useContext, useEffect, useMemo, useRef, type ReactNode } from 'react';
import {
  Animated,
  Easing,
  PanResponder,
  StyleSheet,
  useWindowDimensions,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { NavigationContext, NavigationRouteContext } from '@react-navigation/native';
import {
  screenTransitionFor,
  useReduceMotionPreference,
} from '../navigation/navigationTransitions';
import { projectedRest } from './momentum';

/** How far a finger moves to the right before it's a swipe back rather than a tap or a scroll. */
const SLOP = 12;

/** Critically damped, about 0.35s -- a page settling back where it was, no bounce (Meet Day's springs). */
const SETTLE = { stiffness: 322, damping: 36, mass: 1, useNativeDriver: true } as const;

/** The step gone back to fades in where the page was. */
const ENTER_MS = 180;

/**
 * A drag that's a swipe back: to the right, and clearly sideways -- never a scroll, nor a left
 * swipe (a row's Delete, a set's Remove).
 */
export function isSwipeBack(dx: number, dy: number): boolean {
  return dx > SLOP && dx > Math.abs(dy) * 2;
}

/**
 * While a page's own step can be gone back from, the stack's swipe is held, so a swipe right goes
 * back a step -- as its Back arrow does -- never out of the whole page at once. A 'task' page is
 * closed by a swipe down, which never meets a sideways one, so its swipe is left alone. Outside a
 * navigator (a test, a sheet of its own) there's nothing to hold.
 */
function useHoldStackSwipe(active: boolean) {
  const navigation = useContext(NavigationContext);
  const routeName = useContext(NavigationRouteContext)?.name;
  useEffect(() => {
    if (!active || !navigation || !routeName) return undefined;
    if (screenTransitionFor(routeName) === 'task') return undefined;
    navigation.setOptions({ gestureEnabled: false });
    return () => navigation.setOptions({ gestureEnabled: true });
  }, [active, navigation, routeName]);
}

/**
 * Swipe right to go back, on a page that shows its own steps -- a question flow, the log step after
 * Search Food -- where iPhone's own swipe back would leave the whole page (Harbir's ask,
 * 2026-12-05: "shouldn't have to use back arrows all the time"). `onBack` is what its Back arrow
 * does; while there's nothing to go back to (the first question), pass none and the page's own
 * swipe back leaves it as usual.
 *
 * The page follows the finger and is let go where the swipe would carry it: past halfway it slides
 * away and the step before fades in where it was; otherwise it settles back. Under Reduce Motion
 * nothing follows the finger -- a swipe far enough simply goes back. VoiceOver's escape (a two-
 * finger Z) goes back too.
 */
export function SwipeBack({
  onBack,
  children,
  style,
  testID,
}: {
  onBack: (() => void) | null | undefined;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}) {
  const { width } = useWindowDimensions();
  const reduceMotion = useReduceMotionPreference();
  // Where the page is: 0 in place, `width` gone to the right.
  const x = useRef(new Animated.Value(0)).current;
  const shown = useRef(new Animated.Value(1)).current;
  const latest = useRef(onBack);
  latest.current = onBack;
  useHoldStackSwipe(!!onBack);

  const responder = useMemo(() => {
    const settle = (velocity = 0) =>
      Animated.spring(x, { ...SETTLE, toValue: 0, velocity }).start();

    const goBack = (dx: number, vx: number) => {
      const back = latest.current;
      if (!back) return settle(vx);
      if (reduceMotion) {
        back();
        return undefined;
      }
      // At the speed it was let go, never quicker than a flick nor slower than a push.
      const remaining = Math.max(0, width - dx);
      const duration = Math.min(260, Math.max(120, remaining / Math.max(vx, 1.2)));
      Animated.timing(x, {
        toValue: width,
        duration,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (!finished) return;
        shown.setValue(0);
        back();
        // Two frames for the step gone back to to be drawn, then it shows where the page was.
        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            x.setValue(0);
            Animated.timing(shown, {
              toValue: 1,
              duration: ENTER_MS,
              useNativeDriver: true,
            }).start();
          }),
        );
      });
      return undefined;
    };

    return PanResponder.create({
      onMoveShouldSetPanResponder: (_event, g) => !!latest.current && isSwipeBack(g.dx, g.dy),
      onPanResponderGrant: () => x.stopAnimation(),
      onPanResponderMove: (_event, g) => {
        if (!reduceMotion) x.setValue(Math.max(0, g.dx));
      },
      onPanResponderRelease: (_event, g) => {
        // PanResponder's speed is in points a millisecond; the projection takes points a second.
        if (projectedRest(g.dx, g.vx * 1000) > width / 2) goBack(g.dx, g.vx);
        else settle(g.vx);
      },
      onPanResponderTerminate: () => settle(),
    });
  }, [reduceMotion, shown, width, x]);

  return (
    <Animated.View
      testID={testID}
      style={[styles.fill, style, { opacity: shown, transform: [{ translateX: x }] }]}
      onAccessibilityEscape={onBack ?? undefined}
      {...responder.panHandlers}
    >
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
  },
});
