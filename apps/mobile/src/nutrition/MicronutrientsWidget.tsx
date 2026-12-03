import { Feather } from '@expo/vector-icons';
import { Pressable, StyleSheet } from 'react-native';
import { Text } from '../design/Text';
import { colors, minTouchTarget, spacing, typeScale } from '../design/theme';

interface Props {
  onPress: () => void;
  testID?: string;
}

/**
 * The Nutrition screen's way to its micronutrients, at the foot of its hero (Meet Day): one row on
 * a hairline -- "Micronutrients", "Vitamins & minerals" and a chevron -- that lights while it's
 * pressed. No figures of its own: the screen stays on calories and macros, and the vitamins and
 * minerals are a tap away (MicronutrientsScreen).
 */
export function MicronutrientsWidget({ onPress, testID = 'nutrition-micronutrients' }: Props) {
  return (
    <Pressable
      testID={`${testID}-open`}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      accessibilityRole="button"
      accessibilityLabel="Micronutrients. Vitamins, minerals and more."
    >
      <Text testID={testID} style={styles.title}>
        Micronutrients
      </Text>
      <Text style={styles.line} numberOfLines={1}>
        Vitamins & minerals
      </Text>
      <Feather name="chevron-right" size={16} color={colors.textMuted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: minTouchTarget,
    marginHorizontal: -spacing.lg,
    paddingHorizontal: spacing.lg,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairline,
  },
  pressed: {
    backgroundColor: colors.surfaceRaised,
  },
  title: {
    ...typeScale.subhead,
    color: colors.textPrimary,
  },
  line: {
    ...typeScale.footnote,
    color: colors.textMuted,
    flex: 1,
    textAlign: 'right',
  },
});
