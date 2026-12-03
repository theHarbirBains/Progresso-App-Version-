import { useEffect, useRef, type ReactNode } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { useReduceMotionPreference } from '../navigation/navigationTransitions';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/** How long the ring takes to go all the way round. */
const DRAW_MS = 750;

/**
 * The avatar ring draws in (Harbir's pick for section 7): a ring of `color` round a photo, drawn
 * clockwise from the top as the profile opens rather than simply being there; `gap` is the room
 * between the ring and the photo. Under Reduce Motion it's whole from the start.
 */
export function RingDraw({
  size,
  stroke = 3,
  gap = 3,
  color,
  children,
  testID,
}: {
  /** The photo's own size, inside the ring. */
  size: number;
  stroke?: number;
  gap?: number;
  color: string;
  children: ReactNode;
  testID?: string;
}) {
  const reduceMotion = useReduceMotionPreference();
  const outer = size + 2 * (gap + stroke);
  const radius = (outer - stroke) / 2;
  const round = 2 * Math.PI * radius;
  const drawn = useRef(new Animated.Value(reduceMotion ? 1 : 0)).current;

  useEffect(() => {
    if (reduceMotion) {
      drawn.setValue(1);
      return undefined;
    }
    const draw = Animated.timing(drawn, {
      toValue: 1,
      duration: DRAW_MS,
      easing: Easing.out(Easing.cubic),
      // An SVG stroke's dash: not a property the native thread animates.
      useNativeDriver: false,
    });
    draw.start();
    return () => draw.stop();
  }, [reduceMotion, drawn]);

  return (
    <View testID={testID} style={{ width: outer, height: outer }}>
      <Svg
        width={outer}
        height={outer}
        style={[StyleSheet.absoluteFill, styles.fromTop]}
        pointerEvents="none"
      >
        <AnimatedCircle
          cx={outer / 2}
          cy={outer / 2}
          r={radius}
          stroke={color}
          strokeWidth={stroke}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${round} ${round}`}
          strokeDashoffset={drawn.interpolate({ inputRange: [0, 1], outputRange: [round, 0] })}
        />
      </Svg>
      <View style={[styles.photo, { padding: gap + stroke }]}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  // The stroke starts at the top and goes round clockwise.
  fromTop: {
    transform: [{ rotate: '-90deg' }],
  },
  photo: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
