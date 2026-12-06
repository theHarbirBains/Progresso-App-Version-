import {
  memo,
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  type ReactNode,
} from 'react';
import { Animated, Easing, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useReduceMotionPreference } from '../navigation/navigationTransitions';
import { durations, springs } from './motion';
import { ShownContext, useShown } from './useInView';

/** How far what comes in travels as it fades. */
const SLIDE = 24;
/** `blend`: how far what comes in settles from -- a nudge saying which way, never a slide. */
const SETTLE = 12;
/** `blend`: what's leaving fades out, quickly, before what's new shows. */
const LEAVE_MS = 120;

type Side = 'left' | 'right';

const sideOf = (from: Side | undefined) => (from === 'left' ? -1 : from === 'right' ? 1 : 0);

/**
 * A page's own tabs switching (Progress's sections, Find People's tabs): what comes in fades up
 * over what was there, rather than cutting (Harbir's call, 2026-12-03 -- "no instant swaps"). Only
 * a change of `swapKey` fades; the page opening is left to its own arrival. Opacity alone, on the
 * native thread, so nothing moves or reflows; under Reduce Motion it's quicker, never a slide.
 *
 * `blend` (Overview's switches, Harbir's ask, 2026-12-05: "smoother and more natural", then "it
 * hitches and glitches still"): a fade through. What was there fades out where it is, quickly,
 * and only then does what's new show, settling in a few points from its side -- the two never
 * on screen together, so nothing doubles up. The tap answers at once (what's switched to is drawn
 * after the tap's own frame, the old one staying whole until it's ready), and every view shown
 * is kept: switched back to, it's the same one, at once -- nothing mounted or read again behind
 * a placeholder. A view kept out of sight is out of VoiceOver's and the finger's reach and isn't
 * drawn, and says it isn't shown (`useShown`), so nothing in it moves or counts as seen.
 */
export function CrossFade({
  swapKey,
  children,
  style,
  testID,
  from,
  blend = false,
}: {
  swapKey: string;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
  /**
   * The side what comes in slides from as it fades (tabs in a row: the next one from the right,
   * the one before from the left) -- a critically damped spring. Without it, a fade alone.
   */
  from?: Side;
  blend?: boolean;
}) {
  if (blend) {
    return (
      <Blend swapKey={swapKey} from={from} style={style} testID={testID}>
        {children}
      </Blend>
    );
  }
  return (
    <Swap swapKey={swapKey} from={from} style={style} testID={testID}>
      {children}
    </Swap>
  );
}

/**
 * The side a switch's new content comes from, by where the new choice sits among them: further
 * along, from the right; back, from the left. Undefined until the first change.
 */
export function useSlideFrom<T>(value: T, order: readonly T[]): Side | undefined {
  const last = useRef(value);
  const side = useRef<Side | undefined>(undefined);
  if (last.current !== value) {
    side.current = order.indexOf(value) >= order.indexOf(last.current) ? 'right' : 'left';
    last.current = value;
  }
  return side.current;
}

/** The plain switch: what comes in, mounted afresh, fades up over the cut. */
function Swap({
  swapKey,
  from,
  children,
  style,
  testID,
}: {
  swapKey: string;
  from?: Side;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}) {
  const firstKey = useRef(swapKey);
  const swapped = useRef(false);
  if (swapKey !== firstKey.current) swapped.current = true;
  return (
    <FadeUp key={swapKey} fade={swapped.current} from={from} style={style} testID={testID}>
      {children}
    </FadeUp>
  );
}

function FadeUp({
  fade,
  from,
  children,
  style,
  testID,
}: {
  fade: boolean;
  from?: Side;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}) {
  const reduceMotion = useReduceMotionPreference();
  const shown = useRef(new Animated.Value(fade ? 0 : 1)).current;
  const slides = from !== undefined && !reduceMotion;
  useEffect(() => {
    if (!fade) return undefined;
    // It settles into place from its side, or (no side, or Reduce Motion) just fades up.
    const arrive = slides
      ? Animated.spring(shown, { toValue: 1, ...springs.arrive, useNativeDriver: true })
      : Animated.timing(shown, {
          toValue: 1,
          duration: reduceMotion ? durations.reducedFade : durations.crossfade,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        });
    arrive.start();
    return () => arrive.stop();
  }, [fade, slides, reduceMotion, shown]);
  // Made once: a node made again while the native thread animates it would jump to where it began.
  const look = useMemo(
    () =>
      slides
        ? {
            opacity: shown.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 1, 1] }),
            transform: [
              {
                translateX: shown.interpolate({
                  inputRange: [0, 1],
                  outputRange: [sideOf(from) * SLIDE, 0],
                }),
              },
            ],
          }
        : { opacity: shown },
    [slides, from, shown],
  );
  return (
    <Animated.View testID={testID} style={[style, look]}>
      {children}
    </Animated.View>
  );
}

/**
 * `blend`: every view shown, kept in one keyed list -- the one chosen in the page's flow, the rest
 * laid over it while they fade, then put away (still mounted, so coming back is instant).
 */
function Blend({
  swapKey,
  from,
  children,
  style,
  testID,
}: {
  swapKey: string;
  from?: Side;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}) {
  // The tap's own render only moves the control; the view switched to is drawn in the next,
  // which React can put off and break up, so the tap answers at once and the old view stays whole
  // until the new one is ready.
  const shownKey = useDeferredValue(swapKey);
  // What each view was last drawn with: the one shown, its latest; the others as they were left
  // (so the tap's own render draws none of them again -- not even one kept and coming back).
  const nodes = useRef(new Map<string, ReactNode>());
  if (swapKey === shownKey) nodes.current.set(swapKey, children);
  const firstKey = useRef(swapKey);
  const order = useRef<string[]>([]);
  if (!order.current.includes(shownKey)) order.current.push(shownKey);
  // The views that have finished fading out, put away until they're chosen again.
  const away = useRef(new Set<string>());
  away.current.delete(shownKey);
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  const mounted = useRef(true);
  useEffect(
    () => () => {
      mounted.current = false;
    },
    [],
  );
  const putAway = useCallback((key: string) => {
    if (!mounted.current) return;
    away.current.add(key);
    redraw();
  }, []);
  return (
    <View testID={testID} style={style}>
      {order.current.map((key) => {
        const chosen = key === shownKey;
        return (
          <BlendLayer
            key={key}
            layerKey={key}
            chosen={chosen}
            from={chosen ? from : undefined}
            first={key === firstKey.current}
            away={!chosen && away.current.has(key)}
            onAway={putAway}
          >
            {nodes.current.get(key)}
          </BlendLayer>
        );
      })}
    </View>
  );
}

/**
 * One of a blend's views. Memoised, so a view mid-fade is never drawn again by something else
 * changing (a redraw would put its native-driven opacity back to where it began for a frame).
 */
const BlendLayer = memo(function BlendLayer({
  layerKey,
  chosen,
  from,
  first,
  away,
  onAway,
  children,
}: {
  layerKey: string;
  chosen: boolean;
  from?: Side;
  /** The view the page opened on: there from the start, never faded in. */
  first: boolean;
  /** Faded out and put away: not drawn at all until it's chosen again. */
  away: boolean;
  onAway: (key: string) => void;
  children: ReactNode;
}) {
  const reduceMotion = useReduceMotionPreference();
  const shownAbove = useShown();
  // How far it's arrived (0 at its side, unseen; 1 in place), how much of it is kept (1, fading
  // to 0 as it leaves), and the side it arrives from (-1 left, 1 right, 0 in place).
  const arrived = useRef(new Animated.Value(first ? 1 : 0)).current;
  const kept = useRef(new Animated.Value(1)).current;
  const side = useRef(new Animated.Value(0)).current;
  // Gone (or never shown): its next arrival starts from its side. Still fading out, it comes back.
  const gone = useRef(!first);
  useEffect(() => {
    if (!chosen) {
      const leave = Animated.timing(kept, {
        toValue: 0,
        duration: reduceMotion ? durations.reducedFade : LEAVE_MS,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      });
      leave.start(({ finished }) => {
        if (!finished) return;
        gone.current = true;
        onAway(layerKey);
      });
      return () => leave.stop();
    }
    if (!gone.current) {
      // Chosen again before it had gone (or the page's first): back from wherever it is.
      const back = Animated.parallel([
        Animated.timing(kept, {
          toValue: 1,
          duration: durations.crossfade,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.spring(arrived, { toValue: 1, ...springs.arrive, useNativeDriver: true }),
      ]);
      back.start();
      return () => back.stop();
    }
    gone.current = false;
    // Unseen first (arrived 0 before kept 1), then from its side.
    arrived.setValue(0);
    kept.setValue(1);
    side.setValue(reduceMotion ? 0 : sideOf(from));
    const arrive = reduceMotion
      ? Animated.timing(arrived, {
          toValue: 1,
          duration: durations.crossfade,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        })
      : Animated.spring(arrived, { toValue: 1, ...springs.arrive, useNativeDriver: true });
    arrive.start();
    return () => arrive.stop();
    // Once each time it's chosen or left; where it comes from is read as it's chosen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chosen]);
  // Made once, so nothing animating is ever handed a new node. It shows only once what's leaving
  // has nearly gone (a quarter of the way in), and is all there three quarters of the way.
  const look = useMemo(
    () => ({
      opacity: Animated.multiply(
        arrived.interpolate({
          inputRange: [0, 0.25, 0.75, 1],
          outputRange: [0, 0, 1, 1],
          extrapolate: 'clamp',
        }),
        kept,
      ),
      transform: [
        {
          translateX: Animated.multiply(
            side,
            arrived.interpolate({ inputRange: [0, 1], outputRange: [SETTLE, 0] }),
          ),
        },
      ],
    }),
    [arrived, kept, side],
  );
  return (
    <ShownContext.Provider value={shownAbove && chosen}>
      <Animated.View
        pointerEvents={chosen ? undefined : 'none'}
        accessibilityElementsHidden={!chosen}
        importantForAccessibility={chosen ? undefined : 'no-hide-descendants'}
        style={[!chosen && styles.over, away && styles.away, look]}
      >
        {children}
      </Animated.View>
    </ShownContext.Provider>
  );
});

const styles = StyleSheet.create({
  // What's leaving lies over what's arriving, where it was, until it's gone.
  over: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
  // Put away: still mounted (so it comes back as it was), but not laid out or drawn.
  away: {
    display: 'none',
  },
});
