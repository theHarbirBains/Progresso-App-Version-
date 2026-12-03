import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { useReduceMotionPreference } from '../navigation/navigationTransitions';
import { colors } from './theme';

interface Props {
  /** How full, 0 to 1; anything outside is held to that. */
  fraction: number;
  color: string;
  /** The bar's thickness: 4 for a row's bar, 8 for a widget's one figure. */
  height?: 4 | 8;
  /**
   * Whether the figure has reached its target (Meet Day's "targets light up", Nutrition): the fill
   * lights up in chalk once it gets there. Never a judgement -- just the light that says it's met.
   */
  lit?: boolean;
  /** Called as the light comes on because the figure just reached its target -- a soft tick. */
  onLit?: () => void;
  /**
   * What the bar measures (the day shown): when it changes, the bar moves to the new figure but a
   * light coming on isn't news, so `onLit` stays quiet.
   */
  resetKey?: string;
  /** The fill's; the track is `${testID}-track`, the light `${testID}-lit`. */
  testID?: string;
}

const SPRING = { stiffness: 110, damping: 20, mass: 1, overshootClamping: true } as const;
/** How long the light takes to come on, once the fill gets there. */
const LIGHT_MS = 220;

/**
 * A bar of the way there, in one colour on a quiet track, never past full. It fills in when it
 * first appears and glides to a new length when its figure changes. Under Reduce Motion it is
 * simply drawn at its length. With `lit`, it lights up in chalk once the fill arrives.
 *
 * The fill is the track's full width slid left out of view, so its rounded end is never squashed
 * and the motion runs on the native driver.
 */
export function AnimatedBar({ fraction, color, height = 4, lit, onLit, resetKey, testID }: Props) {
  const reduceMotion = useReduceMotionPreference();
  const target = Math.max(0, Math.min(1, Number.isFinite(fraction) ? fraction : 0));
  const length = useRef(new Animated.Value(0)).current;
  const light = useRef(new Animated.Value(lit && reduceMotion ? 1 : 0)).current;
  const [trackWidth, setTrackWidth] = useState(0);
  // What the bar last showed: the light is news only when it comes on for the same figure.
  const last = useRef({ lit: Boolean(lit), resetKey });
  const onLitRef = useRef(onLit);
  onLitRef.current = onLit;

  useEffect(() => {
    const news = Boolean(lit) && !last.current.lit && last.current.resetKey === resetKey;
    last.current = { lit: Boolean(lit), resetKey };
    if (!lit) light.setValue(0);
    if (reduceMotion) {
      length.setValue(target);
      if (lit) {
        light.setValue(1);
        if (news) onLitRef.current?.();
      }
      return undefined;
    }
    const animation = Animated.spring(length, {
      toValue: target,
      ...SPRING,
      useNativeDriver: true,
    });
    animation.start(({ finished }) => {
      if (!finished || !lit) return;
      Animated.timing(light, {
        toValue: 1,
        duration: LIGHT_MS,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }).start();
      if (news) onLitRef.current?.();
    });
    return () => animation.stop();
  }, [target, lit, resetKey, reduceMotion, length, light]);

  const radius = height / 2;
  return (
    <View
      testID={testID ? `${testID}-track` : undefined}
      style={[styles.track, { height, borderRadius: radius }]}
      onLayout={(event) => setTrackWidth(event.nativeEvent.layout.width)}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Animated.View
        testID={testID}
        style={[
          styles.fill,
          {
            borderRadius: radius,
            backgroundColor: color,
            // Not drawn until the track's width is known, so it never flashes full.
            opacity: trackWidth > 0 ? 1 : 0,
            transform: [
              {
                translateX: length.interpolate({
                  inputRange: [0, 1],
                  outputRange: [-trackWidth, 0],
                }),
              },
            ],
          },
        ]}
      >
        {lit ? (
          <Animated.View
            testID={testID ? `${testID}-lit` : undefined}
            style={[
              StyleSheet.absoluteFill,
              { borderRadius: radius, backgroundColor: colors.chalk, opacity: light },
            ]}
          />
        ) : null}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    backgroundColor: colors.surfaceRaised,
    overflow: 'hidden',
  },
  fill: {
    width: '100%',
    height: '100%',
  },
});
