import { useEffect, useRef, type ReactNode } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { colors } from '../../design/theme';
import { useReduceMotionPreference } from '../../navigation/navigationTransitions';
import { withAlpha } from '../../theme/accentColor';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

// Health's ring and sleep's stages. Its columns, stacked bar and sleep-window strip went with
// Harbir's ask (2026-12-05: "the bar charts are pointless everywhere") -- figures are square
// widgets now (design/StatTiles). Meet Day: an amount in chalk, what's now in the theme's accent.

/** A ring's empty track. */
const TRACK = withAlpha(colors.chalk, 0.1);

/** How long the ring takes to draw round to its figure. */
const RING_DRAW_MS = 800;

/**
 * A ring filled to `progress` (0-1) in the accent on a faint track, with its middle free -- drawn
 * round from the top to its figure as it first shows (Health's load-in), there at once under
 * Reduce Motion.
 */
export function Ring({
  size,
  stroke,
  progress,
  color,
  children,
  testID,
}: {
  size: number;
  stroke: number;
  progress: number;
  color: string;
  children?: ReactNode;
  testID?: string;
}) {
  const reduceMotion = useReduceMotionPreference();
  const drawn = useRef(new Animated.Value(reduceMotion ? 1 : 0)).current;
  useEffect(() => {
    if (reduceMotion) {
      drawn.setValue(1);
      return undefined;
    }
    const draw = Animated.timing(drawn, {
      toValue: 1,
      duration: RING_DRAW_MS,
      delay: 160,
      easing: Easing.out(Easing.cubic),
      // An SVG stroke's dash: not a property the native thread animates.
      useNativeDriver: false,
    });
    draw.start();
    return () => draw.stop();
  }, [reduceMotion, drawn]);
  const r = (size - stroke) / 2;
  const circumference = 2 * Math.PI * r;
  const filled = Math.max(0, Math.min(1, progress)) * circumference;
  return (
    <View testID={testID} style={{ width: size, height: size }}>
      <Svg width={size} height={size}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={TRACK} strokeWidth={stroke} fill="none" />
        {filled > 0 ? (
          <AnimatedCircle
            cx={size / 2}
            cy={size / 2}
            r={r}
            stroke={color}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={`${circumference} ${circumference}`}
            strokeDashoffset={drawn.interpolate({
              inputRange: [0, 1],
              outputRange: [circumference, circumference - filled],
            })}
            fill="none"
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        ) : null}
      </Svg>
      <View style={[StyleSheet.absoluteFill, styles.ringMiddle]}>{children}</View>
    </View>
  );
}

/**
 * Sleep's stages in shades of chalk (Harbir's pick, 2026-12-05 -- an amount is chalk in Meet Day,
 * the accent kept for now): deep fullest, then core / light, REM, and awake the faintest.
 */
export const STAGE_COLORS: Record<'deep' | 'light' | 'rem' | 'awake', string> = {
  deep: colors.chalk,
  light: withAlpha(colors.chalk, 0.6),
  rem: withAlpha(colors.chalk, 0.35),
  awake: withAlpha(colors.chalk, 0.14),
};

/** The night's stages as the bar draws them -- only the ones its source gave. */
export function stageParts(night: {
  awakeS: number | null;
  remS: number | null;
  lightS: number | null;
  deepS: number | null;
}): { key: keyof typeof STAGE_COLORS; value: number; color: string }[] {
  return (
    [
      ['deep', night.deepS],
      ['light', night.lightS],
      ['rem', night.remS],
      ['awake', night.awakeS],
    ] as const
  )
    .filter(([, seconds]) => seconds !== null && seconds > 0)
    .map(([key, seconds]) => ({ key, value: seconds!, color: STAGE_COLORS[key] }));
}

const styles = StyleSheet.create({
  ringMiddle: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
