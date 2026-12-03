import { StyleSheet } from 'react-native';
import { colors, fonts, spacing, typeScale } from '../design/theme';

// NutritionGoalsScreen (Meet Day -- section 5). Token-only; the frame is the shared `Screen`, Your
// Details is the one hero card, each step a `Part` on a hairline, the estimates are `ChoiceTile`s
// and the macros are TargetsEditor's `MacroTargets`. The Nutrition accent is only ever passed in
// by the screen.
export const nutritionGoalsStyles = StyleSheet.create({
  // Your Details, then the three steps and the notes, 16pt from each side.
  content: {
    gap: spacing.xl,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xxl,
  },

  // Your Details: a title with Edit, then the four as a strip of figures and the activity level.
  infoHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  infoTitle: {
    ...typeScale.title3,
    color: colors.textPrimary,
  },
  detailGrid: {
    marginTop: spacing.xs,
  },
  activityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginTop: spacing.md,
  },
  activityText: {
    ...typeScale.footnote,
    color: colors.textSecondary,
  },
  infoIncomplete: {
    ...typeScale.footnote,
    color: colors.textMuted,
  },

  // A numbered step's heading: its number in mono, the title, a line under.
  stepHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
  },
  stepNumber: {
    ...typeScale.figureL,
    color: colors.textMuted,
  },
  stepBody: {
    flex: 1,
  },
  stepTitle: {
    ...typeScale.title3,
    color: colors.textPrimary,
  },
  stepDetail: {
    ...typeScale.footnote,
    color: colors.textSecondary,
    marginTop: 2,
  },

  // The four estimates, two by two.
  grid: {
    gap: spacing.sm,
  },
  gridRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  gridCell: {
    flex: 1,
  },
  optionTitle: {
    ...typeScale.subhead,
    fontFamily: fonts.semibold,
    color: colors.textPrimary,
    marginTop: spacing.sm,
  },
  optionValue: {
    ...typeScale.figureL,
    color: colors.textPrimary,
    marginTop: spacing.xs,
  },
  optionMeta: {
    ...typeScale.footnote,
    color: colors.textSecondary,
    marginTop: 2,
  },
  customField: {
    marginTop: spacing.xs,
  },

  incomplete: {
    alignItems: 'stretch',
    gap: spacing.md,
  },

  // Step 3: the four targets as one strip between hairlines.
  summary: {
    paddingVertical: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.hairline,
  },
  actions: {
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  errorText: {
    ...typeScale.footnote,
    color: colors.destructive,
  },
  savedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
  },
  savedText: {
    ...typeScale.subhead,
    color: colors.textSecondary,
  },
  note: {
    ...typeScale.footnote,
    color: colors.textSecondary,
  },
});
