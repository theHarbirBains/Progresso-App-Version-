import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Text } from './Text';
import { GlassBackground } from './GlassBackground';
import { haptic } from './haptics';
import { colors, fonts, radii, spacing, typeScale } from './theme';
import { useAppTheme } from '../theme/appThemeContext';
import { useReduceMotionPreference } from '../navigation/navigationTransitions';

// Meet Day's default spring: no bounce, about 0.3s (damping ratio 1, response 0.3).
const SLIDE = { stiffness: 438, damping: 42, mass: 1, useNativeDriver: false } as const;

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

/** The amber thumb under the chosen segment, sliding to each new one. */
function useThumb(sliding: boolean, value: string | null) {
  const reduceMotion = useReduceMotionPreference();
  const [spots, setSpots] = useState<Record<string, { x: number; width: number }>>({});
  const x = useRef(new Animated.Value(0)).current;
  const width = useRef(new Animated.Value(0)).current;
  const placed = useRef(false);
  const spot = sliding && value !== null ? spots[value] : undefined;
  useEffect(() => {
    if (!spot) return;
    if (!placed.current || reduceMotion) {
      // Where it starts, and every move under Reduce Motion: there, without sliding.
      placed.current = true;
      x.setValue(spot.x);
      width.setValue(spot.width);
      return;
    }
    const slide = Animated.parallel([
      Animated.spring(x, { ...SLIDE, toValue: spot.x }),
      Animated.spring(width, { ...SLIDE, toValue: spot.width }),
    ]);
    slide.start();
    return () => slide.stop();
  }, [spot, reduceMotion, x, width]);
  const measure = (key: string, layout: { x: number; width: number }) =>
    setSpots((now) =>
      now[key]?.x === layout.x && now[key]?.width === layout.width
        ? now
        : { ...now, [key]: { x: layout.x, width: layout.width } },
    );
  return { shown: !!spot, x, width, measure };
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
    >
      {sliding ? null : <GlassBackground />}
      {thumb.shown ? (
        <Animated.View
          testID={testID ? `${testID}-thumb` : undefined}
          pointerEvents="none"
          style={[
            styles.thumb,
            { backgroundColor: accentColor, left: thumb.x, width: thumb.width },
          ]}
        />
      ) : null}
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <TouchableOpacity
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
            activeOpacity={sliding ? 1 : 0.8}
            accessibilityRole="button"
            accessibilityState={{ selected, disabled: Boolean(disabled) }}
            accessibilityLabel={option.accessibilityLabel ?? option.label}
          >
            {option.icon ? (
              <View style={styles.withIcon}>
                {option.icon(selected ? onAccentColor : colors.textSecondary)}
                <Text style={[styles.label, selected && { color: onAccentColor }]}>
                  {option.label}
                </Text>
              </View>
            ) : (
              <Text style={[styles.label, selected && { color: onAccentColor }]}>
                {option.label}
              </Text>
            )}
          </TouchableOpacity>
        );
      })}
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
  thumb: {
    position: 'absolute',
    top: 4,
    bottom: 4,
    borderRadius: radii.pill,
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
    ...typeScale.callout,
    fontFamily: fonts.semibold,
    color: colors.textSecondary,
  },
});
