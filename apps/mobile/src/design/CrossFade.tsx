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
}: {
  swapKey: string;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}) {
  const firstKey = useRef(swapKey);
  const swapped = useRef(false);
  if (swapKey !== firstKey.current) swapped.current = true;
  return (
    <FadeUp key={swapKey} fade={swapped.current} style={style} testID={testID}>
      {children}
    </FadeUp>
  );
}

function FadeUp({
  fade,
  children,
  style,
  testID,
}: {
  fade: boolean;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}) {
  const reduceMotion = useReduceMotionPreference();
  const opacity = useRef(new Animated.Value(fade ? 0 : 1)).current;
  useEffect(() => {
    if (!fade) return undefined;
    const animation = Animated.timing(opacity, {
      toValue: 1,
      duration: reduceMotion ? REDUCED_FADE_MS : FADE_MS,
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [fade, reduceMotion, opacity]);
  return (
    <Animated.View testID={testID} style={[style, { opacity }]}>
      {children}
    </Animated.View>
  );
}
