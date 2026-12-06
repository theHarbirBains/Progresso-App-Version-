import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { Text } from './Text';
import { GlassBackground } from './GlassBackground';
import { haptic } from './haptics';
import { colors, fonts, radii, spacing, typeScale } from './theme';
import { useAppTheme } from '../theme/appThemeContext';
import { useReduceMotionPreference } from '../navigation/navigationTransitions';
import { Press } from './Press';
import { springs } from './motion';

interface Option<T extends string> {
  label: string;
  value: T;
  /** Read by assistive tech instead of `label` -- for an abbreviated visible label ("4W"). */
  accessibilityLabel?: string;
  /** A small glyph before the label, drawn in the label's colour (selected or not). */
  icon?: (color: string) => ReactNode;
}

interface Props<T extends string> {
  options: Option<T>[];
  /** null renders every segment unselected -- for a choice that genuinely has no default yet (e.g. a required field the user hasn't answered). */
  value: T | null;
  onChange: (value: T) => void;
  disabled?: boolean;
  /** Defaults to the app theme's accent. */
  accentColor?: string;
  onAccentColor?: string;
  /** Across the whole width, its segments sharing it equally (a row of many short choices). */
  stretch?: boolean;
  /**
   * Meet Day's control (Progress first -- Harbir's pick, section 4): one amber thumb that slides
   * to the segment chosen, with a selection haptic, on a solid track. Under Reduce Motion the
   * thumb moves without sliding.
   */
  sliding?: boolean;
  testID?: string;
}

/**
 * The amber thumb under the chosen segment, sliding to each new one (Meet Day's `settle`) on the
 * native thread -- so a page busy drawing what was chosen never holds it up -- with the labels
 * again in the ink that reads on it, clipped to it, so a label changes colour exactly as the
 * thumb passes under it rather than before it gets there.
 */
function useThumb(sliding: boolean, value: string | null) {
  const reduceMotion = useReduceMotionPreference();
  const [spots, setSpots] = useState<Record<string, { x: number; width: number }>>({});
  const [trackWidth, setTrackWidth] = useState(0);
  const x = useRef(new Animated.Value(0)).current;
  // The labels under it go the other way, so they stay where the segments are.
  const back = useRef(Animated.multiply(x, -1)).current;
  // Its width: one segment's, moving (on the JS thread -- a width can't go native) only between
  // segments of different widths.
  const width = useRef(new Animated.Value(0)).current;
  const widthNow = useRef<number | null>(null);
  const spot = sliding && value !== null ? spots[value] : undefined;
  // Before paint, so it sets off in the frame the choice is drawn.
  useLayoutEffect(() => {
    if (!spot) return undefined;
    if (widthNow.current === null || reduceMotion) {
      // Where it starts, and every move under Reduce Motion: there, without sliding.
      x.setValue(spot.x);
      width.setValue(spot.width);
      widthNow.current = spot.width;
      return undefined;
    }
    const moves = [
      Animated.spring(x, { ...springs.settle, toValue: spot.x, useNativeDriver: true }),
    ];
    if (Math.abs(spot.width - widthNow.current) > 0.5) {
      moves.push(
        Animated.spring(width, { ...springs.settle, toValue: spot.width, useNativeDriver: false }),
      );
    }
    widthNow.current = spot.width;
    const slide = Animated.parallel(moves);
    slide.start();
    return () => slide.stop();
  }, [spot, reduceMotion, x, width]);
  const measure = (key: string, layout: { x: number; width: number }) =>
    setSpots((now) =>
      now[key]?.x === layout.x && now[key]?.width === layout.width
        ? now
        : { ...now, [key]: { x: layout.x, width: layout.width } },
    );
  return { shown: !!spot && trackWidth > 0, x, back, width, trackWidth, setTrackWidth, measure };
}

/** A segment's label (and glyph), in the colour given. */
function SegmentLabel<T extends string>({ option, color }: { option: Option<T>; color: string }) {
  const label = <Text style={[styles.label, { color }]}>{option.label}</Text>;
  return option.icon ? (
    <View style={styles.withIcon}>
      {option.icon(color)}
      {label}
    </View>
  ) : (
    label
  );
}

// Component Logic: one pill-shaped row of equal-weight segments, generalizing
// the kg/lb and cm/ft-in toggles that were previously hand-rolled three
// separate times -- generic `options`/`value`/`onChange` rather than any
// weight/height-specific terminology, so any small choose-one set can use it.

const SEGMENT_HIT_SLOP = { top: 4, bottom: 4, left: 0, right: 0 };
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  disabled,
  accentColor: accentColorProp,
  onAccentColor: onAccentColorProp,
  stretch = false,
  sliding = false,
  testID,
}: Props<T>) {
  // Unless told otherwise, the app theme's accent and the ink that reads on it.
  const themeAccent = useAppTheme().accent;
  const accentColor = accentColorProp ?? themeAccent.accent;
  const onAccentColor = onAccentColorProp ?? themeAccent.onAccent;
  const thumb = useThumb(sliding, value);
  return (
    <View
      testID={testID}
      style={[
        styles.track,
        sliding && styles.solidTrack,
        stretch && styles.stretchTrack,
        disabled && styles.disabled,
      ]}
      onLayout={
        sliding ? (event) => thumb.setTrackWidth(event.nativeEvent.layout.width) : undefined
      }
    >
      {sliding ? null : <GlassBackground />}
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Press
            key={option.value}
            testID={testID ? `${testID}-${option.value}` : undefined}
            style={[
              styles.segment,
              stretch && styles.stretchSegment,
              // The thumb is the selection once it's placed; until then, the segment itself.
              selected && !thumb.shown && { backgroundColor: accentColor },
            ]}
            onLayout={
              sliding ? (event) => thumb.measure(option.value, event.nativeEvent.layout) : undefined
            }
            // A 36pt segment, its touch reaching the 44pt minimum (the track's padding is the rest).
            hitSlop={SEGMENT_HIT_SLOP}
            onPress={() => {
              if (disabled) return;
              if (sliding && !selected) haptic('selection');
              onChange(option.value);
            }}
            disabled={disabled}
            accessibilityRole="button"
            accessibilityState={{ selected, disabled: Boolean(disabled) }}
            accessibilityLabel={option.accessibilityLabel ?? option.label}
          >
            {/* Under the thumb, its own copy (below) is what shows. */}
            <SegmentLabel
              option={option}
              color={selected && !thumb.shown ? onAccentColor : colors.textSecondary}
            />
          </Press>
        );
      })}
      {thumb.shown ? (
        <Animated.View
          testID={testID ? `${testID}-thumb` : undefined}
          pointerEvents="none"
          style={[styles.thumb, { transform: [{ translateX: thumb.x }] }]}
        >
          <Animated.View
            style={[styles.thumbFill, { width: thumb.width, backgroundColor: accentColor }]}
          >
            <Animated.View
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              style={[
                styles.thumbLabels,
                { width: thumb.trackWidth, transform: [{ translateX: thumb.back }] },
              ]}
            >
              {options.map((option) => (
                <View key={option.value} style={[styles.segment, stretch && styles.stretchSegment]}>
                  <SegmentLabel option={option} color={onAccentColor} />
                </View>
              ))}
            </Animated.View>
          </Animated.View>
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  withIcon: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  track: {
    flexDirection: 'row',
    alignSelf: 'flex-start',
    borderRadius: radii.pill,
    padding: 4,
    overflow: 'hidden',
  },
  stretchTrack: {
    alignSelf: 'stretch',
  },
  // Meet Day's: solid, no glass.
  solidTrack: {
    backgroundColor: colors.surfaceRaised,
  },
  // Over the segments (they're its ink's twins underneath), touched through.
  thumb: {
    position: 'absolute',
    top: 4,
    bottom: 4,
    left: 0,
  },
  thumbFill: {
    flex: 1,
    borderRadius: radii.pill,
    overflow: 'hidden',
  },
  // The segments again, laid out as the track lays them out (its 4pt either side), held still.
  thumbLabels: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    flexDirection: 'row',
    paddingHorizontal: 4,
  },
  disabled: {
    opacity: 0.5,
  },
  // 36 + the track's own 4pt padding top and bottom = the 44pt minimum touch
  // target (theme.minTouchTarget), so a segment is comfortable to hit without
  // the control looking any taller than it did.
  segment: {
    minHeight: 36,
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
    borderRadius: radii.pill,
  },
  stretchSegment: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: spacing.xs,
  },
  label: {
    ...typeScale.subhead,
    fontFamily: fonts.semibold,
    color: colors.textSecondary,
  },
});
