import { useRef } from 'react';
import { ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';
import { Text } from '../design/Text';
import { colors, radii, spacing, typeScale } from '../design/theme';
import { useAppTheme } from '../theme/appThemeContext';

/**
 * A split's days as quiet pills, in their order ("Push", "Pull", "Legs") -- named, never numbered
 * (Harbir's call). Workout Splits' active split and Browse Splits' programs. Decorative to
 * VoiceOver: what holds them names the days in its own label. `current`, the day up next, is
 * edged and named in the accent -- the one touch of it. `oneLine` keeps them to one row that
 * slides sideways, opening on the day up next (Workout Splits, which fits on one screen: long day
 * names would otherwise wrap onto two or three rows).
 */
export function SplitDayChips({
  names,
  current,
  oneLine = false,
  testID,
}: {
  names: readonly string[];
  current?: number;
  oneLine?: boolean;
  testID?: string;
}) {
  const { accent } = useAppTheme();
  const row = useRef<ScrollViewInstance>(null);
  if (names.length === 0) return null;
  const chips = names.map((name, i) => (
    <View
      key={`${name}-${i}`}
      testID={i === current && testID ? `${testID}-current` : undefined}
      style={[styles.chip, i === current && { borderColor: accent.accent }]}
      // In one row, the day up next is brought into view (its left edge a chip's gap in).
      onLayout={
        oneLine && i === current && i > 0
          ? (event) =>
              row.current?.scrollTo({
                x: Math.max(0, event.nativeEvent.layout.x - spacing.sm),
                animated: false,
              })
          : undefined
      }
    >
      <Text style={[styles.chipText, i === current && { color: accent.accent }]} numberOfLines={1}>
        {name}
      </Text>
    </View>
  ));
  if (oneLine) {
    return (
      <ScrollView
        ref={row}
        testID={testID}
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
      >
        {chips}
      </ScrollView>
    );
  }
  return (
    <View
      testID={testID}
      style={styles.chips}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
    >
      {chips}
    </View>
  );
}

const styles = StyleSheet.create({
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  row: {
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
