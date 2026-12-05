import { StyleSheet, View } from 'react-native';
import { Text } from '../design/Text';
import { colors, radii, spacing, typeScale } from '../design/theme';

/**
 * A split's days as quiet pills, in their order ("Push", "Pull", "Legs") -- named, never numbered
 * (Harbir's call). Workout Splits' active split and Browse Splits' programs. Decorative to
 * VoiceOver: what holds them names the days in its own label.
 */
export function SplitDayChips({ names, testID }: { names: readonly string[]; testID?: string }) {
  if (names.length === 0) return null;
  return (
    <View
      testID={testID}
      style={styles.chips}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
    >
      {names.map((name, i) => (
        <View key={`${name}-${i}`} style={styles.chip}>
          <Text style={styles.chipText} numberOfLines={1}>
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
    paddingHorizontal: spacing.md,
    paddingVertical: 5,
    borderRadius: radii.pill,
    backgroundColor: colors.surfaceRaised,
    maxWidth: '100%',
  },
  chipText: {
    ...typeScale.footnote,
    color: colors.textSecondaryBright,
  },
});
