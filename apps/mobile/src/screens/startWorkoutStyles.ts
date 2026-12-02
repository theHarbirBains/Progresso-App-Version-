import { StyleSheet } from 'react-native';
import { colors, spacing, typeScale } from '../design/theme';

// Local to the Start Workout screen (day-selection only -- see
// NewWorkoutScreen.tsx). The frame (safe area, scroll, horizontal padding) is
// the shared `Screen`; only what is unique to this screen lives here.
export const startWorkoutStyles = StyleSheet.create({
  // Vertical rhythm between the screen's groups (where you're training, today's workout, the
  // days, other ways to train), above the Start button pinned below.
  content: {
    gap: spacing.xxl,
    paddingHorizontal: spacing.xxl,
    paddingTop: spacing.sm,
    paddingBottom: spacing.xxl,
  },
  errorText: {
    ...typeScale.callout,
    color: colors.destructive,
    marginBottom: spacing.sm,
  },
  conflictBlock: {
    gap: spacing.sm,
  },

  // Today's Workout: the one card on this screen -- the day chosen.
  heroEyebrow: {
    ...typeScale.sectionHeading,
    color: colors.textSecondary,
    marginBottom: spacing.xs,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.xs,
  },
  heroDayCount: {
    ...typeScale.statSmall,
  },
  heroDayName: {
    ...typeScale.screenTitle,
    color: colors.textPrimary,
  },
  heroMuscles: {
    ...typeScale.secondary,
    color: colors.textSecondaryBright,
    marginTop: 2,
  },
  heroMeta: {
    ...typeScale.secondary,
    color: colors.textSecondary,
    marginTop: spacing.sm,
  },
  // The day's planned exercises, under a hairline: each name with its sets, then "+2 more".
  planList: {
    marginTop: spacing.lg,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.divider,
    gap: spacing.sm,
  },
  planRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  planName: {
    ...typeScale.callout,
    color: colors.textPrimary,
    flex: 1,
  },
  planSets: {
    ...typeScale.label,
    color: colors.textSecondary,
  },
  planMore: {
    ...typeScale.caption,
    color: colors.textSecondary,
  },
  // Something Else's name, in the card.
  customName: {
    marginTop: spacing.lg,
  },
});
