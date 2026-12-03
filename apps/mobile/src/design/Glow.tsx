import { useEffect, useRef, type ReactNode } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { useReduceMotionPreference } from '../navigation/navigationTransitions';
import { useScreenFocused } from '../navigation/useScreenFocused';
import { radii } from './theme';

/** One breath of the glow, in and out. */
export const GLOW_BREATH_MS = 2800;

interface Props {
  /** The glow's colour -- the action's own (the theme's accent for the amber Start). */
  color: string;
  /** The corners of what glows, so the halo follows its shape. */
  radius?: number;
  children: ReactNode;
  testID?: string;
}

/**
 * A slow, faint glow breathing around the one action that should draw the eye (Harbir's pick:
 * Feed's amber Start) -- a soft halo of its own colour behind it, fading in and out. It rests
 * while its page isn't the one in view, and isn't there at all under Reduce Motion.
 */
export function Glow({ color, radius = radii.md, children, testID }: Props) {
  const reduceMotion = useReduceMotionPreference();
  const inView = useScreenFocused();
  const breath = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (reduceMotion || !inView) return;
    const half = GLOW_BREATH_MS / 2;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(breath, {
          toValue: 1,
          duration: half,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(breath, {
          toValue: 0,
          duration: half,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [reduceMotion, inView, breath]);

  return (
    <View>
      {reduceMotion ? null : (
        <Animated.View
          testID={testID}
          pointerEvents="none"
          style={[
            styles.halo,
            {
              borderRadius: radius,
              backgroundColor: color,
              shadowColor: color,
              opacity: breath.interpolate({ inputRange: [0, 1], outputRange: [0.18, 0.55] }),
            },
          ]}
        />
      )}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  // The action's own shape behind it: only its shadow shows, as a halo.
  halo: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    shadowOffset: { width: 0, height: 0 },
    shadowRadius: 16,
    shadowOpacity: 0.9,
  },
});
