import { StyleSheet } from 'react-native';
import { colors, spacing, typeScale } from '../design/theme';

// FoodSearchScreen (Meet Day -- section 5): the search pinned under the header, and the results
// as rows reaching the screen's edges on hairlines, no card -- as the Food Library's.
export const foodSearchStyles = StyleSheet.create({
  searchRow: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
  },
  gutter: {
    paddingHorizontal: spacing.lg,
  },
  // A result: the gutter inside the row, so it lights edge to edge.
  resultRow: {
    paddingHorizontal: spacing.lg,
  },
  resultsHead: {
    ...typeScale.headline,
    color: colors.textMuted,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xs,
  },
  // A result's own page: the food's facts, its vitamins and Log Food, 16pt from each side.
  detailPage: {
    paddingHorizontal: spacing.lg,
  },
  detail: {
    gap: spacing.xl,
  },
  logButtonWrap: {
    marginTop: spacing.xxl,
  },
  correctedText: {
    ...typeScale.footnote,
    color: colors.textSecondary,
    paddingHorizontal: spacing.lg,
    marginBottom: spacing.sm,
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingTop: spacing.md,
    paddingHorizontal: spacing.lg,
  },
  footerText: {
    ...typeScale.footnote,
    color: colors.textMuted,
  },
  noResultsActions: {
    gap: spacing.sm,
    paddingTop: spacing.md,
  },
});
