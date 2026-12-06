import { useEffect, useReducer, useRef, type ReactNode } from 'react';
import { Animated, Easing, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useReduceMotionPreference } from '../navigation/navigationTransitions';
import { durations, springs } from './motion';

/** How far what comes in (or goes) travels as it fades. */
const SLIDE = 24;
/** What's leaving, in `blend`: quicker than what arrives, easing out of the way. */
const LEAVE_MS = 180;

type Side = 'left' | 'right';

/**
 * A page's own tabs switching (Progress's sections, Find People's tabs): what comes in fades up
 * over what was there, rather than cutting (Harbir's call, 2026-12-03 -- "no instant swaps"). Only
 * a change of `swapKey` fades; the page opening is left to its own arrival. Opacity alone, on the
 * native thread, so nothing moves or reflows; under Reduce Motion it's quicker, never a slide.
 *
 * `blend` (Overview's filters, Harbir's ask, 2026-12-05: "smoother and more natural"): what was
 * there doesn't vanish -- it eases out (toward the side it's left behind on) while what's new
 * settles in, the two crossing for a moment, so the switch never blanks. What's leaving is
 * hidden from VoiceOver and touch as it goes, and switched back to before it's gone, it simply
 * comes back -- the same one, nothing read again.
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
  const firstKey = useRef(swapKey);
  const swapped = useRef(false);
  if (swapKey !== firstKey.current) swapped.current = true;
  if (blend) {
    return (
      <Blend swapKey={swapKey} from={from} style={style} testID={testID}>
        {children}
      </Blend>
    );
  }
  return (
    <Layer key={swapKey} fade={swapped.current} from={from} style={style} testID={testID}>
      {children}
    </Layer>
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

interface Shown {
  key: string;
  node: ReactNode;
}

/** `blend`: every layer in one keyed list, so what's leaving keeps its place (and its state). */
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
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  const current = useRef<Shown>({ key: swapKey, node: children });
  const leaving = useRef<(Shown & { toward?: Side })[]>([]);
  const swapped = useRef(false);
  if (current.current.key !== swapKey) {
    swapped.current = true;
    // The one being left goes the way the new one came from's opposite; one coming back stops going.
    const left = current.current;
    leaving.current = [
      ...leaving.current.filter((layer) => layer.key !== swapKey && layer.key !== left.key),
      { ...left, toward: from === 'right' ? 'left' : from === 'left' ? 'right' : undefined },
    ];
  }
  current.current = { key: swapKey, node: children };
  const mounted = useRef(true);
  useEffect(
    () => () => {
      mounted.current = false;
    },
    [],
  );
  const gone = (key: string) => {
    if (!mounted.current) return;
    leaving.current = leaving.current.filter((layer) => layer.key !== key);
    redraw();
  };
  const layers = [...leaving.current, current.current];
  return (
    <View testID={testID} style={style}>
      {layers.map((layer) => {
        const going = layer !== current.current;
        return (
          <Layer
            key={layer.key}
            fade={swapped.current}
            from={going ? undefined : from}
            leaving={going ? ((layer as { toward?: Side }).toward ?? 'none') : undefined}
            onGone={going ? () => gone(layer.key) : undefined}
          >
            {layer.node}
          </Layer>
        );
      })}
    </View>
  );
}

function Layer({
  fade,
  from,
  leaving,
  onGone,
  children,
  style,
  testID,
}: {
  fade: boolean;
  from?: Side;
  /** Leaving (`blend`): toward this side, or just fading ('none'). */
  leaving?: Side | 'none';
  onGone?: () => void;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}) {
  const reduceMotion = useReduceMotionPreference();
  const shown = useRef(new Animated.Value(fade ? 0 : 1)).current;
  // The side it slides from or to (-1 left, 1 right, 0 in place); how far is how faded it is.
  const side = useRef(new Animated.Value(from === 'left' ? -1 : from === 'right' ? 1 : 0)).current;
  const going = leaving !== undefined;
  useEffect(() => {
    if (going) {
      if (!reduceMotion && leaving !== 'none') side.setValue(leaving === 'left' ? -1 : 1);
      const out = Animated.timing(shown, {
        toValue: 0,
        duration: reduceMotion ? durations.reducedFade : LEAVE_MS,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      });
      out.start(({ finished }) => {
        if (finished) onGone?.();
      });
      return () => out.stop();
    }
    if (!fade) return undefined;
    // Arriving (or coming back while it was still leaving): it settles into place from its side.
    const slides = from !== undefined && !reduceMotion;
    side.setValue(from === 'left' ? -1 : from === 'right' ? 1 : 0);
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
    // Once per arrival or departure: `onGone` changes every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [going, fade, from, reduceMotion, shown, side]);
  const moves = !reduceMotion && (from !== undefined || (going && leaving !== 'none'));
  return (
    <Animated.View
      testID={testID}
      pointerEvents={going ? 'none' : undefined}
      accessibilityElementsHidden={going}
      importantForAccessibility={going ? 'no-hide-descendants' : undefined}
      style={[
        style,
        going && styles.leaving,
        {
          opacity: moves
            ? shown.interpolate({
                inputRange: [0, 0.5, 1],
                outputRange: [0, 1, 1],
                extrapolate: 'clamp',
              })
            : shown,
        },
        moves && {
          transform: [
            {
              translateX: Animated.multiply(
                side,
                shown.interpolate({ inputRange: [0, 1], outputRange: [SLIDE, 0] }),
              ),
            },
          ],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  // What's leaving lies over what's arriving, where it was, until it's gone.
  leaving: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
});
