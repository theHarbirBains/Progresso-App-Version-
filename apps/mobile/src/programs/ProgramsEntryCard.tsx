import { Feather } from '@expo/vector-icons';
import { Pressable, StyleSheet, View } from 'react-native';
import { Badge } from '../design/Badge';
import { Text } from '../design/Text';
import { colors, spacing, typeScale } from '../design/theme';
import { useAppTheme } from '../theme/appThemeContext';
import { WORKOUT_PROGRAMS } from './programCatalog';
import { LIBRARY_SPLIT_COUNT, PROGRAM_LIBRARY, readySplitCount } from './programLibrary';
import { PROGRAMS_OPEN } from './programsAvailability';

/**
 * The way into the Split Library (Meet Day, section 9): a row between hairlines -- a plain
 * `book-open` glyph, "Split Library", how many splits it has and how many are ready to use (or
 * that their workouts are coming) -- or, once one's chosen in onboarding, which. On onboarding's
 * split question. While programs are closed (PROGRAMS_OPEN), it says Coming Soon and opens nothing.
 */
export function ProgramsEntryCard({
  onPress,
  chosen = null,
  testID,
}: {
  onPress: () => void;
  /** The program chosen already (onboarding), by its split's name. */
  chosen?: string | null;
  testID?: string;
}) {
  const accent = useAppTheme().accent.accent;
  if (!PROGRAMS_OPEN) {
    return (
      <View
        testID={testID}
        style={styles.row}
        accessible
        accessibilityLabel="Workout Programs. Coming soon"
      >
        <View style={styles.glyph}>
          <Feather name="book-open" size={20} color={colors.textMuted} />
        </View>
        <View style={styles.text}>
          <Text style={styles.title}>Workout Programs</Text>
          <Text style={styles.line}>Hand-written programs are on their way.</Text>
        </View>
        <Badge
          testID={testID ? `${testID}-coming-soon` : undefined}
          label="Coming Soon"
          color={colors.textMuted}
          backgroundColor={colors.surfaceRaised}
        />
      </View>
    );
  }
  const ready = readySplitCount(WORKOUT_PROGRAMS);
  const library = `${LIBRARY_SPLIT_COUNT} splits in ${PROGRAM_LIBRARY.length} categories`;
  const line = chosen
    ? `Chosen: ${chosen}`
    : ready > 0
      ? `${library}, ${ready} ready to use`
      : `${library}. Workouts coming soon.`;
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Split Library. ${line}`}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <View style={styles.glyph}>
        <Feather name="book-open" size={20} color={accent} />
      </View>
      <View style={styles.text}>
        <Text style={styles.title}>Split Library</Text>
        <Text style={styles.line}>{line}</Text>
      </View>
      <Feather
        name={chosen ? 'check-circle' : 'chevron-right'}
        size={chosen ? 20 : 18}
        color={chosen ? accent : colors.textMuted}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // To the screen's edges from onboarding's 16pt gutter, between hairlines.
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 56,
    paddingVertical: spacing.md,
    marginHorizontal: -spacing.lg,
    paddingHorizontal: spacing.lg,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.hairlineStrong,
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
