import { StyleSheet, View } from 'react-native';
import { Text } from '../design/Text';
import { colors, radii, spacing, typeScale } from '../design/theme';
import { useAppTheme } from '../theme/appThemeContext';

/**
 * A day's name as a chip has room for: a program's day names say what each day is after a dash
 * ("Upper A – Chest & Triceps", "Full Body B – Hypertrophy Emphasis"), so its chip is the name
 * before it ("Upper A"). A name with no such dash is kept whole.
 */
export function shortDayName(name: string): string {
  const [head] = name.split(/\s[–—]\s/);
  return head && head.trim().length > 0 ? head.trim() : name;
}

/**
 * A split's days as quiet pills, in their order ("Push", "Pull", "Legs") -- named, never numbered
 * (Harbir's call). Workout Splits' active split and Browse Splits' programs. Every day is shown,
 * wrapping onto another row where they need it. Decorative to VoiceOver: what holds them names the
 * days in its own label. `current`, the day up next, is edged and named in the accent -- the one
 * touch of it.
 */
export function SplitDayChips({
  names,
  current,
  testID,
}: {
  names: readonly string[];
  current?: number;
  testID?: string;
}) {
  const { accent } = useAppTheme();
  if (names.length === 0) return null;
  return (
    <View
      testID={testID}
      style={styles.chips}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
    >
      {names.map((name, i) => (
        <View
          key={`${name}-${i}`}
          testID={i === current && testID ? `${testID}-current` : undefined}
          style={[styles.chip, i === current && { borderColor: accent.accent }]}
        >
          <Text
            style={[styles.chipText, i === current && { color: accent.accent }]}
            numberOfLines={1}
          >
            {name}
          </Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  chip: {
    paddingHorizontal: spacing.md - 1,
    paddingVertical: 4,
    borderRadius: radii.pill,
    backgroundColor: colors.surfaceRaised,
    // Room for the edge of the day up next, so it never shifts the row.
    borderWidth: 1,
    borderColor: 'transparent',
    maxWidth: '100%',
  },
  chipText: {
    ...typeScale.footnote,
    color: colors.textSecondaryBright,
  },
});
