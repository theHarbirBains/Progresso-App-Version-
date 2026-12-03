import { StyleSheet } from 'react-native';
import { colors, fonts, minTouchTarget, spacing, typeScale } from '../design/theme';

// PersonExerciseScreen (Meet Day, section 7): their exercise as your own exercise page shows it --
// the one hero Card (the picture, the name, and the latest top set as the big mono figure), then
// Records and Top Sets as Parts of rows on hairlines, each figure in ink mono on the right.
export const personExerciseStyles = StyleSheet.create({
  content: {
    gap: spacing.xl,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xxl,
  },
  summary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginBottom: spacing.md,
  },
  summaryText: {
    flex: 1,
    gap: 2,
  },
  name: {
    ...typeScale.title3,
    color: colors.textPrimary,
  },
  machine: {
    ...typeScale.footnote,
    color: colors.textMuted,
  },
  count: {
    ...typeScale.footnote,
    color: colors.textSecondary,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: minTouchTarget,
    paddingVertical: spacing.sm,
  },
  rowDivider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairlineStrong,
  },
  rowText: {
    flex: 1,
  },
  rowLabel: {
    ...typeScale.subhead,
    fontFamily: fonts.semibold,
    color: colors.textPrimary,
    flex: 1,
  },
  rowDate: {
    ...typeScale.footnote,
    color: colors.textMuted,
  },
  rowValue: {
    ...typeScale.figureS,
    color: colors.textPrimary,
  },
  empty: {
    ...typeScale.subhead,
    color: colors.textMuted,
  },
});
