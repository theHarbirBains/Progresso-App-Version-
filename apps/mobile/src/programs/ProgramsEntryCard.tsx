import { Feather } from '@expo/vector-icons';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View, type AccessibilityState } from 'react-native';
import { Badge } from '../design/Badge';
import { Text } from '../design/Text';
import { colors, spacing, typeScale } from '../design/theme';
import { useAppTheme } from '../theme/appThemeContext';
import { PROGRAMS_OPEN } from './programsAvailability';

/** What Browse Program Library says until a program's chosen there (Harbir's words, 2026-12-06). */
export const BROWSE_LIBRARY_LINE =
  'Looking for something different? Explore the program library and find another training split.';

/**
 * A way on from onboarding's split question, as a row between hairlines to the screen's edges: a
 * plain glyph, its title and a line on what it's for (as long as it needs), and what's at its end
 * -- a chevron, a tick, or (for something to come) a badge. Rows stacked share their hairlines.
 */
export function StepLinkRow({
  icon,
  iconColor = colors.textMuted,
  title,
  line,
  end,
  onPress,
  last = true,
  accessibilityLabel,
  accessibilityState,
  testID,
}: {
  icon: keyof typeof Feather.glyphMap;
  iconColor?: string;
  title: string;
  line: string;
  end: ReactNode;
  /** Without it the row is still (Coming Soon). */
  onPress?: () => void;
  /** The last of the rows stacked together: a hairline under it too. */
  last?: boolean;
  accessibilityLabel?: string;
  accessibilityState?: AccessibilityState;
  testID?: string;
}) {
  const body = (
    <>
      <View style={styles.glyph}>
        <Feather name={icon} size={20} color={iconColor} />
      </View>
      <View style={styles.text}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.line}>{line}</Text>
      </View>
      {end}
    </>
  );
  const frame = [styles.row, last && styles.last];
  if (!onPress) {
    return (
      <View
        testID={testID}
        style={frame}
        accessible
        accessibilityLabel={accessibilityLabel ?? `${title}. ${line}`}
      >
        {body}
      </View>
    );
  }
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? `${title}. ${line}`}
      accessibilityState={accessibilityState}
      style={({ pressed }) => [frame, pressed && styles.pressed]}
    >
      {body}
    </Pressable>
  );
}

/**
 * The way into the Split Library from onboarding's split question, after its recommendations (Meet
 * Day, section 9): **Browse Program Library** and what it's for -- or, once a program's chosen
 * there, which. Never how many splits the library holds (Harbir, 2026-12-06: it's met by what it
 * does). While programs are closed (PROGRAMS_OPEN), it says Coming Soon and opens nothing.
 */
export function ProgramsEntryCard({
  onPress,
  chosen = null,
  last = true,
  testID,
}: {
  onPress: () => void;
  /** The program chosen there already (onboarding), by its split's name. */
  chosen?: string | null;
  /** Another row follows it, sharing its hairline. */
  last?: boolean;
  testID?: string;
}) {
  const accent = useAppTheme().accent.accent;
  if (!PROGRAMS_OPEN) {
    return (
      <StepLinkRow
        testID={testID}
        icon="book-open"
        title="Workout Programs"
        line="Hand-written programs are on their way."
        last={last}
        accessibilityLabel="Workout Programs. Coming soon"
        end={
          <Badge
            testID={testID ? `${testID}-coming-soon` : undefined}
            label="Coming Soon"
            color={colors.textMuted}
            backgroundColor={colors.surfaceRaised}
          />
        }
      />
    );
  }
  return (
    <StepLinkRow
      testID={testID}
      icon="book-open"
      iconColor={accent}
      title="Browse Program Library"
      line={chosen ? `Chosen: ${chosen}` : BROWSE_LIBRARY_LINE}
      last={last}
      onPress={onPress}
      end={
        <Feather
          name={chosen ? 'check-circle' : 'chevron-right'}
          size={chosen ? 20 : 18}
          color={chosen ? accent : colors.textMuted}
        />
      }
    />
  );
}

const styles = StyleSheet.create({
  // To the screen's edges from onboarding's 16pt gutter, a hairline over it.
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 56,
    paddingVertical: spacing.md,
    marginHorizontal: -spacing.lg,
    paddingHorizontal: spacing.lg,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: colors.hairlineStrong,
  },
  last: {
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  pressed: {
    backgroundColor: colors.surfaceRaised,
  },
  glyph: {
    width: 28,
    alignItems: 'center',
  },
  text: {
    flex: 1,
    gap: 2,
  },
  title: {
    ...typeScale.headline,
    color: colors.textPrimary,
  },
  line: {
    ...typeScale.subhead,
    color: colors.textSecondary,
  },
});
