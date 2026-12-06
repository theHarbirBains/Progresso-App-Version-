import { View } from 'react-native';
import { Text } from '../design/Text';
import { liveWorkoutStyles as styles } from '../screens/liveWorkoutStyles';
import { Press } from '../design/Press';

/**
 * A set row's LAST cell on Log a Past Workout and Edit Workout: what the same set was last time
 * ("100×8"), tapped to copy it into the set; a quiet dash where there's nothing to compare (a
 * warm-up, a drop, or a set past what last time had) -- never a made-up 0.
 */
export function LastCell({
  value,
  onCopy,
  label,
  testID,
}: {
  value: string | null;
  onCopy?: () => void;
  /** The set it's beside, as VoiceOver names it ("Set 2 Left"). */
  label: string;
  testID?: string;
}) {
  if (!value) {
    return (
      <View style={styles.setLastCell} importantForAccessibility="no-hide-descendants">
        <Text style={styles.setLastNone} accessibilityElementsHidden>
          —
        </Text>
      </View>
    );
  }
  return (
    <Press
      testID={testID ? `${testID}-last` : undefined}
      style={styles.setLastCell}
      onPress={onCopy}
      accessibilityRole="button"
      accessibilityLabel={`${label}, last time ${value}`}
      accessibilityHint="Copies it into this set"
      hitSlop={{ top: 4, bottom: 4 }}
    >
      <Text
        style={styles.setLastText}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.8}
      >
        {value}
      </Text>
    </Press>
  );
}
