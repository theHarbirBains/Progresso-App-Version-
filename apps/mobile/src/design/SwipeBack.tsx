import { useContext, useEffect, useRef, type ReactNode } from 'react';
import {
  Animated,
  Easing,
  StyleSheet,
  useWindowDimensions,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import { NavigationContext, NavigationRouteContext } from '@react-navigation/native';
import {
  screenTransitionFor,
  useReduceMotionPreference,
} from '../navigation/navigationTransitions';
import { projectedRest } from './momentum';

/**
 * How far a finger moves to the right before it's a swipe back rather than a tap -- and how far up,
 * down or left first makes it a scroll, a wheel or a row's own swipe (a Delete, a Remove) instead.
 */
export const SWIPE_BACK_SLOP = 12;

/** Critically damped, about 0.35s -- a page settling back where it was, no bounce (Meet Day's springs). */
const SETTLE = { stiffness: 322, damping: 36, mass: 1, useNativeDriver: true } as const;

/** The step gone back to fades in where the page was. */
const ENTER_MS = 180;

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
 *
 * The swipe is Gesture Handler's native pan, not PanResponder (Harbir, 2026-12-05): these pages
 * scroll, and on an iPhone a native scroll view takes the finger before JavaScript is ever asked,
 * so a PanResponder swipe never came -- as the Exercise Guide's page found (PushedPage). Its
 * callbacks run on JS (`runOnJS`) to drive the page's own Animated values.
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

  // Speeds here are in points a millisecond (Animated's); Gesture Handler gives points a second.
  const settle = (velocity = 0) => Animated.spring(x, { ...SETTLE, toValue: 0, velocity }).start();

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

  const swipe = usePanGesture({
    testID: testID ? `${testID}-pan` : undefined,
    runOnJS: true,
    // With nothing to go back to, the page's own swipe back (the stack's) leaves it as usual.
    enabled: !!onBack,
    activeOffsetX: SWIPE_BACK_SLOP,
    failOffsetX: -SWIPE_BACK_SLOP,
    failOffsetY: [-SWIPE_BACK_SLOP, SWIPE_BACK_SLOP],
    onActivate: () => x.stopAnimation(),
    onUpdate: (event) => {
      if (!reduceMotion) x.setValue(Math.max(0, event.translationX));
    },
    onDeactivate: (event) => {
      const vx = event.velocityX / 1000;
      if (!event.canceled && projectedRest(event.translationX, event.velocityX) > width / 2) {
        goBack(event.translationX, vx);
      } else {
        settle(vx);
      }
    },
  });

  return (
    <GestureDetector gesture={swipe}>
      <Animated.View
        testID={testID}
        style={[styles.fill, style, { opacity: shown, transform: [{ translateX: x }] }]}
        onAccessibilityEscape={onBack ?? undefined}
      >
        {children}
      </Animated.View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
  },
});
