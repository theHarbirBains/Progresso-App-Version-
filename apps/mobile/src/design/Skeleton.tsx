import { useEffect, useRef, useState } from 'react';
import { LinearGradient } from 'expo-linear-gradient';
import {
  Animated,
  Easing,
  StyleSheet,
  View,
  type DimensionValue,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useReduceMotionPreference } from '../navigation/navigationTransitions';
import { colors, radii, spacing, widgetGap } from './theme';

interface SkeletonProps {
  width?: DimensionValue;
  height?: number;
  radius?: number;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** One pass of the shimmer's light across a placeholder, and the rest before the next. */
export const SHIMMER_MS = 1100;
const SHIMMER_REST_MS = 500;
// The light's own width, as a share of the block it crosses.
const BAND = 0.6;

// A placeholder block for content that is loading. It exists so a screen can
// keep its own layout while data arrives (no jump when the real content
// lands) instead of replacing everything with a centred spinner. A soft light
// sweeps across it (Harbir's pick: shimmer loading) -- a faint chalk band on
// the native driver, every placeholder on the page in step -- and under Reduce
// Motion it's a still block.
export function Skeleton({
  width = '100%',
  height = 16,
  radius = radii.sm,
  style,
  testID,
}: SkeletonProps) {
  const reduceMotion = useReduceMotionPreference();
  const sweep = useRef(new Animated.Value(0)).current;
  const [blockWidth, setBlockWidth] = useState(0);

  useEffect(() => {
    if (reduceMotion) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(sweep, {
          toValue: 1,
          duration: SHIMMER_MS,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.delay(SHIMMER_REST_MS),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [reduceMotion, sweep]);

  const band = blockWidth * BAND;
  return (
    <View
      testID={testID}
      onLayout={(event) => setBlockWidth(event.nativeEvent.layout.width)}
      style={[
        styles.block,
        { width, height, borderRadius: radius, backgroundColor: colors.surfaceRaised },
        style,
      ]}
    >
      {reduceMotion || blockWidth === 0 ? null : (
        <Animated.View
          testID={testID ? `${testID}-shimmer` : undefined}
          pointerEvents="none"
          style={[
            styles.band,
            {
              width: band,
              transform: [
                {
                  translateX: sweep.interpolate({
                    inputRange: [0, 1],
                    outputRange: [-band, blockWidth],
                  }),
                },
              ],
            },
          ]}
        >
          <LinearGradient
            colors={['transparent', SHIMMER_LIGHT, 'transparent']}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={styles.fill}
          />
        </Animated.View>
      )}
    </View>
  );
}

// The light: the chalk of the lights, barely there.
const SHIMMER_LIGHT = 'rgba(236, 231, 221, 0.07)';

interface SkeletonRowsProps {
  count?: number;
  testID?: string;
}

// The loading stand-in for a ListRow group: an icon well plus two text lines
// per row, at ListRow's own height, so the swap to real rows doesn't shift
// the layout.
export function SkeletonRows({ count = 4, testID }: SkeletonRowsProps) {
  return (
    <View
      testID={testID}
      // One announcement for the whole placeholder, not one per block.
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel="Loading"
      style={styles.rows}
    >
      {Array.from({ length: count }, (_, i) => (
        <View key={i} style={styles.row}>
          <Skeleton width={36} height={36} radius={radii.md} />
          <View style={styles.lines}>
            <Skeleton width="55%" height={14} />
            <Skeleton width="35%" height={11} />
          </View>
        </View>
      ))}
    </View>
  );
}

interface SkeletonCardsProps {
  /** Card heights, top to bottom. Defaults to one taller card and two shorter ones -- a typical page. */
  heights?: number[];
  testID?: string;
}

// The loading stand-in for a page of cards (Card/AppCard): plain card-shaped
// blocks at the cards' own corner and spacing, so a page that is still
// loading already has its shape and the content lands in place.
export function SkeletonCards({ heights = [168, 112, 112], testID }: SkeletonCardsProps) {
  return (
    <View
      testID={testID}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel="Loading"
      style={styles.cards}
    >
      {heights.map((height, i) => (
        <Skeleton key={i} height={height} radius={radii.xl} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  // The light stays inside the block's own corners.
  block: {
    overflow: 'hidden',
  },
  band: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
  },
  fill: {
    flex: 1,
  },
  cards: {
    gap: widgetGap,
  },
  rows: {
    gap: spacing.xs,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 56,
    paddingVertical: spacing.sm,
  },
  lines: {
    flex: 1,
    gap: spacing.xs + 2,
  },
});
