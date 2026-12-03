import { StyleSheet } from 'react-native';
import { colors, fonts, spacing, typeScale } from '../design/theme';

// NutritionHistoryScreen (Meet Day -- section 5). Token-only. The frame (safe area, fixed header,
// scrolling body) is the shared Screen; the page is the calendar card -- Workout History's month,
// days with food logged lit in chalk, swiped month to month -- with its month summary as a strip,
// then the chosen day as a part on a hairline, 16pt from each side.
export const nutritionHistoryStyles = StyleSheet.create({
  content: {
    gap: spacing.xl,
    paddingHorizontal: spacing.lg,
  },
  summaryRow: {
    marginTop: spacing.md,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairline,
  },
  errorText: {
    ...typeScale.footnote,
    color: colors.destructive,
  },
  logRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
  },
  logRowDivider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairline,
  },
  logInfo: {
    flex: 1,
  },
  logName: {
    ...typeScale.subhead,
    fontFamily: fonts.semibold,
    color: colors.textPrimary,
  },
  logMeta: {
    ...typeScale.footnote,
    color: colors.textSecondary,
    marginTop: 2,
  },
  // Open Full Day, under the chosen day's foods.
  openDay: {
    marginTop: spacing.xs,
  },
});
