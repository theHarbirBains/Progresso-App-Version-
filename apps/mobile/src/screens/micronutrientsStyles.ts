import { StyleSheet } from 'react-native';
import { colors, fonts, spacing, typeScale } from '../design/theme';

// MicronutrientsScreen and NutrientDetailScreen (Meet Day -- section 5). Token-only; the frame is
// the shared `Screen`, each topic a `Part` on a hairline (a nutrient's figure the one hero card),
// the bars `AnimatedBar`. The Nutrition accent is passed in by the screen.
export const micronutrientsStyles = StyleSheet.create({
  // The parts, 16pt from each side.
  content: {
    gap: spacing.xl,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xxl,
  },
  // Who the values are for: a row between hairlines.
  referenceRow: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.hairlineStrong,
  },

  // The day (or week) shown, with a step either way.
  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  dateText: {
    flex: 1,
    alignItems: 'center',
  },
  dateCaption: {
    ...typeScale.footnote,
    color: colors.textMuted,
    textAlign: 'center',
  },
  dateTitle: {
    ...typeScale.title3,
    color: colors.textPrimary,
    textAlign: 'center',
  },
  coverage: {
    ...typeScale.footnote,
    color: colors.textSecondary,
    textAlign: 'center',
  },

  // A nutrient's row: its name and figures, its bar, what the figure is of. It lights while it's
  // pressed, out to the screen's edges.
  row: {
    paddingVertical: spacing.md,
    marginHorizontal: -spacing.lg,
    paddingHorizontal: spacing.lg,
    gap: spacing.xs,
  },
  rowDivider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairline,
  },
  rowPressed: {
    backgroundColor: colors.surfaceRaised,
  },
  rowTop: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  rowName: {
    ...typeScale.subhead,
    fontFamily: fonts.semibold,
    color: colors.textPrimary,
    flexShrink: 1,
  },
  rowRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  rowFigure: {
    ...typeScale.figureS,
    color: colors.textPrimary,
  },
  rowCaption: {
    ...typeScale.footnote,
    color: colors.textSecondary,
  },
  // Under the bar: its percentage, and how many foods it's from.
  rowBottom: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  rowQuiet: {
    ...typeScale.footnote,
    color: colors.textMuted,
  },

  errorText: {
    ...typeScale.footnote,
    color: colors.textSecondary,
    marginTop: spacing.md,
  },

  // Notes and plain words.
  body: {
    ...typeScale.subhead,
    color: colors.textSecondary,
  },
  quiet: {
    ...typeScale.footnote,
    color: colors.textMuted,
  },
  cardTitle: {
    ...typeScale.title3,
    color: colors.textPrimary,
  },
  sectionGap: {
    gap: spacing.md,
  },
  // A text's paragraphs, one under another.
  paragraphs: {
    gap: spacing.sm,
  },
  // The page's one line on what the values are, under its widgets.
  footnote: {
    ...typeScale.footnote,
    color: colors.textMuted,
    textAlign: 'center',
    paddingHorizontal: spacing.lg,
  },

  // The detail page's figure: the amount, large, and what it's of.
  figureRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: spacing.sm,
  },
  figureValue: {
    ...typeScale.figureHero,
    color: colors.textPrimary,
  },
  figureOf: {
    ...typeScale.subhead,
    color: colors.textSecondary,
  },
  limitValue: {
    ...typeScale.figureM,
    color: colors.textPrimary,
  },

  // A food's part in the day's total.
  foodRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingVertical: spacing.xs,
  },
  foodName: {
    ...typeScale.subhead,
    color: colors.textSecondary,
    flexShrink: 1,
  },
  foodAmount: {
    ...typeScale.figureS,
    color: colors.textPrimary,
  },

  // A source: its title as a link, and who published it.
  source: {
    paddingVertical: spacing.xs,
    gap: 2,
  },
  sourceTitle: {
    ...typeScale.subhead,
    color: colors.textPrimary,
    textDecorationLine: 'underline',
  },
  sourceMeta: {
    ...typeScale.footnote,
    color: colors.textMuted,
  },

  // The sheet that sets which reference values apply.
  sheetBody: {
    gap: spacing.md,
  },
});
