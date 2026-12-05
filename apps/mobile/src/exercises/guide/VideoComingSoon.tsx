import { Feather } from '@expo/vector-icons';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Text } from '../../design/Text';
import { colors, spacing, typeScale } from '../../design/theme';

/** The stage behind a demonstration video: Harbir's videos' own white, so it runs edge to edge. */
export const VIDEO_STAGE_WHITE = '#FFFFFF';

/**
 * Where an exercise's demonstration video goes until Harbir's is in (his ask, 2026-12-05): a quiet
 * video glyph and "Video demo coming soon", centred in the room it's given -- never a generated
 * picture. The Exercise Guide's stage and an exercise page's top both show it.
 */
export function VideoComingSoon({
  style,
  testID,
}: {
  style?: StyleProp<ViewStyle>;
  testID?: string;
}) {
  return (
    <View
      testID={testID}
      accessible
      accessibilityLabel="Video demo coming soon"
      style={[styles.soon, style]}
    >
      <Feather name="video" size={26} color={colors.textMuted} />
      <Text style={styles.text}>Video demo coming soon</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  soon: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  text: {
    ...typeScale.subhead,
    color: colors.textMuted,
  },
});
