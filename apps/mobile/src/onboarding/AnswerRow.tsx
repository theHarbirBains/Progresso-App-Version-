import { Feather } from '@expo/vector-icons';
import { useEffect, useRef, type ReactNode } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
import { haptic } from '../design/haptics';
import { Text } from '../design/Text';
import { colors, radii, spacing, typeScale } from '../design/theme';
import { useReduceMotionPreference } from '../navigation/navigationTransitions';
import { withAlpha } from '../theme/accentColor';
import { useAppTheme } from '../theme/appThemeContext';
import { springs } from '../design/motion';

type Glyph = keyof typeof Feather.glyphMap;

export interface AnswerRowProps {
  testID?: string;
  title: string;
  /** A line or two that tells it apart ("Barbells, racks, cables and machines"). */
  description?: string;
  /** A short fact in an accent pill under the name ("7,500-10,000 steps a day"). */
  pill?: string;
  /** Anything else under its name (a country's "Your location"). */
  extra?: ReactNode;
  /** A plain glyph at its left. */
  glyph?: Glyph;
  /** Any other mark in the glyph's place (a sex's symbol, a level meter). */
  leading?: ReactNode;
  selected: boolean;
  /** Can't be picked right now (a pick-several question already has its most): dimmed. */
  disabled?: boolean;
  onPress: () => void;
  /** The first of its list: no hairline above it. */
  first?: boolean;
  /**
   * How far the screen's edge is beyond the content it sits in (onboarding's 16pt gutter, a
   * sheet's 24pt): the row reaches it, with that much gutter inside, so its hairline and a press
   * run edge to edge.
   */
  edge?: number;
  /** What VoiceOver reads, where the words on it wouldn't read well alone. */
  accessibilityLabel?: string;
  /** The lit check's testID, while it's chosen. */
  checkTestID?: string;
}

// Lit, the check lands with a little give, as a chosen tile's does.
const POP_SPRING = springs.pop;
const CHECK = 24;

/**
 * One answer to an onboarding question (Meet Day, section 9 -- Harbir's pick: rows, not tiles):
 * a row on a hairline with a plain glyph (or its own mark) at its left, its name, an optional pill
 * and line, and at its right a check -- an empty ring until it's chosen, then lit in the accent,
 * springing in. A tap gives a selection tick. Under Reduce Motion the check just lights.
 */
export function AnswerRow({
  testID,
  title,
  description,
  pill,
  extra,
  glyph,
  leading,
  selected,
  disabled = false,
  onPress,
  first = false,
  edge = 0,
  accessibilityLabel,
  checkTestID,
}: AnswerRowProps) {
  const { accent } = useAppTheme();
  return (
    <Pressable
      testID={testID}
      onPress={() => {
        haptic('selection');
        onPress();
      }}
      // Only passed when it is: Pressable adds its own state for any value given.
      disabled={disabled || undefined}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ selected, disabled }}
      style={({ pressed }) => [
        styles.row,
        { marginHorizontal: -edge, paddingHorizontal: edge },
        !first && styles.divider,
        pressed && styles.pressed,
        disabled && styles.disabled,
      ]}
    >
      {leading || glyph ? (
        <View style={styles.leading}>
          {leading ?? (
            <Feather
              name={glyph!}
              size={20}
              color={selected ? accent.accent : colors.textSecondary}
            />
          )}
        </View>
      ) : null}
      <View style={styles.body}>
        <Text style={styles.title}>{title}</Text>
        {pill ? (
          <View style={[styles.pill, { backgroundColor: withAlpha(accent.accent, 0.14) }]}>
            <Text style={[styles.pillText, { color: accent.accent }]}>{pill}</Text>
          </View>
        ) : null}
        {description ? <Text style={styles.description}>{description}</Text> : null}
        {extra}
      </View>
      <AnswerCheck
        selected={selected}
        color={accent.accent}
        onColor={accent.onAccent}
        testID={selected ? checkTestID : undefined}
      />
    </Pressable>
  );
}

/** An empty ring, lit in the accent with a check as its answer is chosen. */
function AnswerCheck({
  selected,
  color,
  onColor,
  testID,
}: {
  selected: boolean;
  color: string;
  onColor: string;
  testID?: string;
}) {
  const reduceMotion = useReduceMotionPreference();
  const lit = useRef(new Animated.Value(selected ? 1 : 0)).current;
  const wasSelected = useRef(selected);

  useEffect(() => {
    const becameSelected = selected && !wasSelected.current;
    wasSelected.current = selected;
    if (reduceMotion || !becameSelected) {
      lit.setValue(selected ? 1 : 0);
      return undefined;
    }
    lit.setValue(0);
    const animation = Animated.spring(lit, { toValue: 1, ...POP_SPRING, useNativeDriver: true });
    animation.start();
    return () => animation.stop();
  }, [selected, reduceMotion, lit]);

  return (
    // Read with its row (the row's Pressable groups it): the row says whether it's chosen.
    <View style={styles.check}>
      <View style={[styles.checkFill, styles.ring]} />
      <Animated.View
        testID={testID}
        style={[
          styles.checkFill,
          {
            backgroundColor: color,
            opacity: lit.interpolate({
              inputRange: [0, 0.4, 1],
              outputRange: [0, 1, 1],
              extrapolate: 'clamp',
            }),
            transform: [{ scale: lit.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) }],
          },
        ]}
      >
        <Feather name="check" size={14} color={onColor} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 56,
    paddingVertical: spacing.md,
  },
  divider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairlineStrong,
  },
  pressed: {
    backgroundColor: colors.surfaceRaised,
  },
  disabled: {
    opacity: 0.45,
  },
  // A glyph's 28pt column; a mark of its own (an area on the figure) takes the room it needs.
  leading: {
    minWidth: 28,
    alignItems: 'center',
  },
  body: {
    flex: 1,
    gap: spacing.xs,
  },
  title: {
    ...typeScale.headline,
    color: colors.textPrimary,
  },
  pill: {
    alignSelf: 'flex-start',
    borderRadius: radii.pill,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
  },
  pillText: {
    ...typeScale.footnote,
  },
  description: {
    ...typeScale.subhead,
    color: colors.textSecondary,
  },
  check: {
    width: CHECK,
    height: CHECK,
  },
  checkFill: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: CHECK / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ring: {
    borderWidth: 1.5,
    borderColor: colors.hairlineStrong,
  },
});
