import { useEffect, useRef } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
import { haptic } from '../design/haptics';
import { Text } from '../design/Text';
import { colors, radii, spacing, typeScale } from '../design/theme';
import { useReduceMotionPreference } from '../navigation/navigationTransitions';
import { withAlpha } from '../theme/accentColor';
import { useAppTheme } from '../theme/appThemeContext';
import { springs } from '../design/motion';

export interface BoxOption<T> {
  value: T;
  /** What VoiceOver reads ("4 days"). */
  label: string;
  /** The figure in the box ("4", "45-60"). */
  figure: string;
  /** A word under the figure ("days"). */
  unit?: string;
}

// Chosen, the box gives a little and comes back lit.
const POP_FROM = 0.94;
const POP_SPRING = springs.pop;

/**
 * A number question's answers as one row of attempt boxes (Meet Day, section 9 -- Harbir's
 * pick): each box its figure in mono with a word under it, on the ground with a hairline edge;
 * the one chosen lit -- the accent's edge, tint and figure -- popping as it's chosen, with a
 * selection tick. Each box is `${boxPrefix}-${value}`. Under Reduce Motion it just lights.
 */
export function AnswerBoxes<T extends string | number>({
  testID,
  boxPrefix,
  options,
  isSelected,
  onPress,
}: {
  testID: string;
  boxPrefix: string;
  options: BoxOption<T>[];
  isSelected: (value: T) => boolean;
  onPress: (value: T) => void;
}) {
  return (
    <View testID={testID} style={styles.row}>
      {options.map((option) => (
        <AnswerBox
          key={String(option.value)}
          testID={`${boxPrefix}-${option.value}`}
          option={option}
          selected={isSelected(option.value)}
          onPress={() => onPress(option.value)}
        />
      ))}
    </View>
  );
}

function AnswerBox<T>({
  testID,
  option,
  selected,
  onPress,
}: {
  testID: string;
  option: BoxOption<T>;
  selected: boolean;
  onPress: () => void;
}) {
  const { accent } = useAppTheme();
  const reduceMotion = useReduceMotionPreference();
  const scale = useRef(new Animated.Value(1)).current;
  const wasSelected = useRef(selected);

  useEffect(() => {
    const becameSelected = selected && !wasSelected.current;
    wasSelected.current = selected;
    if (!becameSelected || reduceMotion) return undefined;
    scale.setValue(POP_FROM);
    const animation = Animated.spring(scale, { toValue: 1, ...POP_SPRING, useNativeDriver: true });
    animation.start();
    return () => animation.stop();
  }, [selected, reduceMotion, scale]);

  return (
    <Pressable
      testID={testID}
      onPress={() => {
        haptic('selection');
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={option.label}
      accessibilityState={{ selected }}
      style={styles.cell}
    >
      {({ pressed }) => (
        <Animated.View
          style={[
            styles.box,
            pressed && !selected && styles.pressed,
            selected && {
              borderColor: accent.accent,
              backgroundColor: withAlpha(accent.accent, 0.14),
            },
            { transform: [{ scale }] },
          ]}
        >
          <Text
            style={[styles.figure, selected && { color: accent.accent }]}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.6}
          >
            {option.figure}
          </Text>
          {option.unit ? <Text style={styles.unit}>{option.unit}</Text> : null}
        </Animated.View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  cell: {
    flex: 1,
  },
  // An attempt box, sized to tap: 6pt corners, a hairline edge, the ground's fill.
  box: {
    minHeight: 72,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    paddingHorizontal: spacing.xs,
    borderRadius: radii.sm - 2,
    borderCurve: 'continuous',
    borderWidth: 1,
    borderColor: colors.hairlineStrong,
    backgroundColor: colors.background,
  },
  pressed: {
    backgroundColor: colors.surfaceRaised,
  },
  figure: {
    ...typeScale.figureL,
    color: colors.textPrimary,
  },
  unit: {
    ...typeScale.footnote,
    color: colors.textSecondary,
  },
});
