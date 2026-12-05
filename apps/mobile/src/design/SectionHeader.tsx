import { StyleSheet } from 'react-native';
import { Text } from './Text';
import { colors, spacing, typeScale } from './theme';

interface Props {
  label: string;
  testID?: string;
}

export function SectionHeader({ label, testID }: Props) {
  return (
    <Text testID={testID} style={styles.label} accessibilityRole="header">
      {label}
    </Text>
  );
}

// Meet Day's quiet heading (Settings' groups have it too): `headline` in `textMuted`, never
// capitals -- a tracked all-caps label over a group was the eyebrow look the no-AI-slop
// critique (2026-12-05, F5) flagged, and a second heading style beside Part's.
const styles = StyleSheet.create({
  label: {
    ...typeScale.headline,
    color: colors.textMuted,
    marginBottom: spacing.sm,
  },
});
