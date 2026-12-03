import { useEffect, useRef, type ReactNode } from 'react';
import { Animated, type StyleProp, type ViewStyle } from 'react-native';
import { useReduceMotionPreference } from '../navigation/navigationTransitions';

const FADE_MS = 200;
const REDUCED_FADE_MS = 140;

/**
 * A page's own tabs switching (Progress's sections, Find People's tabs): what comes in fades up
 * over what was there, rather than cutting (Harbir's call, 2026-12-03 -- "no instant swaps"). Only
 * a change of `swapKey` fades; the page opening is left to its own arrival. Opacity alone, on the
 * native thread, so nothing moves or reflows; under Reduce Motion it's quicker, never a slide.
 */
export function CrossFade({
  swapKey,
  children,
  style,
  testID,
  from,
}: {
  swapKey: string;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
  /**
   * The side what comes in slides from as it fades (tabs in a row: the next one from the right,
   * the one before from the left) -- a critically damped spring. Without it, a fade alone.
   */
  from?: 'left' | 'right';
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

/** How far what comes in slides, with a direction. */
const SLIDE = 28;
// Critically damped: it arrives without a bounce, as a page turning does.
const SLIDE_SPRING = { stiffness: 300, damping: 35, mass: 1 } as const;

function FadeUp({
  fade,
  from,
  children,
  style,
  testID,
}: {
  fade: boolean;
  from?: 'left' | 'right';
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}) {
  const reduceMotion = useReduceMotionPreference();
  const shown = useRef(new Animated.Value(fade ? 0 : 1)).current;
  const slides = Boolean(from) && !reduceMotion;
  useEffect(() => {
    if (!fade) return undefined;
    const animation = slides
      ? Animated.spring(shown, { toValue: 1, ...SLIDE_SPRING, useNativeDriver: true })
      : Animated.timing(shown, {
          toValue: 1,
          duration: reduceMotion ? REDUCED_FADE_MS : FADE_MS,
          useNativeDriver: true,
        });
    animation.start();
    return () => animation.stop();
  }, [fade, slides, reduceMotion, shown]);
  return (
    <Animated.View
      testID={testID}
      style={[
        style,
        slides
          ? {
              opacity: shown.interpolate({
                inputRange: [0, 0.5, 1],
                outputRange: [0, 1, 1],
                extrapolate: 'clamp',
              }),
              transform: [
                {
                  translateX: shown.interpolate({
                    inputRange: [0, 1],
                    outputRange: [from === 'left' ? -SLIDE : SLIDE, 0],
                  }),
                },
              ],
            }
          : { opacity: shown },
      ]}
    >
      {children}
    </Animated.View>
  );
}
