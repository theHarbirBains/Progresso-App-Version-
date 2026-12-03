import { StyleSheet } from 'react-native';
import { colors, minTouchTarget, spacing, typeScale } from '../design/theme';

// Local to the Start Workout screen (day-selection only -- see
// NewWorkoutScreen.tsx). The frame (safe area, scroll, horizontal padding) is
// the shared `Screen`; only what is unique to this screen lives here.
export const startWorkoutStyles = StyleSheet.create({
  // Vertical rhythm between the screen's groups (today's workout, Custom Workout, the days, other
  // ways to train), above the Start button pinned below.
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

  // Today's Workout: the one card on this screen -- the day chosen, as an attempt card (Feed's).
  heroEyebrow: {
    ...typeScale.footnote,
    color: colors.textMuted,
    marginBottom: spacing.xs,
  },
  heroHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  heroDayName: {
    ...typeScale.title1,
    color: colors.textPrimary,
    flexShrink: 1,
  },
  heroStatus: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  heroStatusText: {
    ...typeScale.footnote,
    color: colors.textSecondary,
  },
  heroDetail: {
    ...typeScale.subhead,
    color: colors.textSecondary,
    marginTop: 2,
  },
  // Custom Workout's name, in the card.
  customName: {
    marginTop: spacing.lg,
  },

  // The split's days: named rows on hairlines, lit while pressed (Meet Day's list row).
  dayRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: minTouchTarget + spacing.md,
    paddingVertical: spacing.sm,
  },
  dayDivider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairlineStrong,
  },
  dayPressed: {
    backgroundColor: colors.surfaceRaised,
  },
  dayText: {
    flex: 1,
  },
  dayName: {
    ...typeScale.headline,
    color: colors.textPrimary,
  },
  dayMuscles: {
    ...typeScale.footnote,
    color: colors.textMuted,
    marginTop: 2,
  },
  dayNext: {
    ...typeScale.footnote,
    color: colors.textSecondary,
  },
  dayCheck: {
    width: 24,
    alignItems: 'flex-end',
  },
});
