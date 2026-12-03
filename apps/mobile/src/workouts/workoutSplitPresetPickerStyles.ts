import { StyleSheet } from 'react-native';
import { colors, spacing, typeScale } from '../design/theme';

// Local to WorkoutSplitPresetPicker (Meet Day, section 9): its quiet headings, and the lines its
// answer rows carry under their names.
export const workoutSplitPresetPickerStyles = StyleSheet.create({
  errorText: {
    ...typeScale.footnote,
    color: colors.destructive,
    marginBottom: spacing.lg,
  },
  heading: {
    ...typeScale.headline,
    color: colors.textMuted,
    paddingBottom: spacing.xs,
  },
  presetList: {
    marginBottom: spacing.xl,
  },
  days: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.xs,
  },
  day: {
    ...typeScale.footnote,
    color: colors.textMuted,
  },
  dayDot: {
    ...typeScale.footnote,
    color: colors.textMuted,
  },
  createOwnDescription: {
    ...typeScale.subhead,
    color: colors.textSecondary,
  },
});
