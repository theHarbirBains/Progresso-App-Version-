import { useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { haptic } from '../design/haptics';
import { colors } from '../design/theme';
import { useReduceMotionPreference } from '../navigation/navigationTransitions';
import { springs } from '../design/motion';

/** The little burst a like gives off: this many sparks, flying this far from the heart. */
const SPARKS = 6;
const SPARK_REACH = 15;
const SPARK = 4;

/**
 * A like's pop (Harbir's pick for Feed, on a workout's page too since section 6): the heart
 * springs up and back with a little bounce, sparks in the accent burst from it, and a light tap
 * is felt, all on the same frame as the tap. Unliking just settles the heart back, with a softer
 * tick. Under Reduce Motion the heart simply changes; the haptics stay.
 */
export function useLikePop() {
  const reduceMotion = useReduceMotionPreference();
  const scale = useRef(new Animated.Value(1)).current;
  const burst = useRef(new Animated.Value(0)).current;

  function pop(liking: boolean) {
    haptic(liking ? 'light' : 'selection');
    if (reduceMotion) return;
    scale.stopAnimation();
    burst.stopAnimation();
    if (liking) {
      burst.setValue(0);
      Animated.parallel([
        Animated.sequence([
          Animated.timing(scale, {
            toValue: 1.35,
            duration: 110,
            easing: Easing.out(Easing.quad),
            useNativeDriver: true,
          }),
          // A tap with momentum earns a little bounce on the way back.
          Animated.spring(scale, {
            toValue: 1,
            ...springs.pop,
            useNativeDriver: true,
          }),
        ]),
        Animated.timing(burst, {
          toValue: 1,
          duration: 520,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]).start(() => burst.setValue(0));
    } else {
      Animated.sequence([
        Animated.timing(scale, { toValue: 0.86, duration: 80, useNativeDriver: true }),
        Animated.spring(scale, { toValue: 1, friction: 9, tension: 160, useNativeDriver: true }),
      ]).start();
    }
  }

  return { pop, scale, burst };
}

/** Feather's own heart, drawn here so a liked one can fill (the icon font only has its outline). */
const HEART_PATH =
  'M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z';

/** The heart itself, with its sparks: filled in the accent once liked (Harbir's ask, 2026-12-05). */
export function LikeHeart({
  liked,
  accentColor,
  size,
  pop,
  sparkTestID,
}: {
  liked: boolean;
  accentColor: string;
  size: number;
  pop: ReturnType<typeof useLikePop>;
  /** Each spark's testID is this with its number after it. */
  sparkTestID: string;
}) {
  const { scale, burst } = pop;
  return (
    <View style={[styles.heart, { width: size, height: size }]}>
      {Array.from({ length: SPARKS }, (_, i) => {
        const angle = (i / SPARKS) * 2 * Math.PI - Math.PI / 2;
        return (
          <Animated.View
            key={i}
            testID={`${sparkTestID}-${i}`}
            pointerEvents="none"
            style={[
              styles.spark,
              {
                left: size / 2 - SPARK / 2,
                top: size / 2 - SPARK / 2,
                backgroundColor: accentColor,
                opacity: burst.interpolate({
                  inputRange: [0, 0.15, 1],
                  outputRange: [0, 1, 0],
                }),
                transform: [
                  {
                    translateX: burst.interpolate({
                      inputRange: [0, 1],
                      outputRange: [0, Math.cos(angle) * SPARK_REACH],
                    }),
                  },
                  {
                    translateY: burst.interpolate({
                      inputRange: [0, 1],
                      outputRange: [0, Math.sin(angle) * SPARK_REACH],
                    }),
                  },
                  {
                    scale: burst.interpolate({ inputRange: [0, 1], outputRange: [1, 0.3] }),
                  },
                ],
              },
            ]}
          />
        );
      })}
      <Animated.View style={{ transform: [{ scale }] }}>
        <Svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <Path
            d={HEART_PATH}
            stroke={liked ? accentColor : colors.textSecondary}
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            fill={liked ? accentColor : 'none'}
          />
        </Svg>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  // The heart's own square: the sparks start from its middle.
  heart: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  spark: {
    position: 'absolute',
    width: SPARK,
    height: SPARK,
    borderRadius: SPARK / 2,
  },
});
