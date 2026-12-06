import { StyleSheet } from 'react-native';
import { colors, minTouchTarget, radii, spacing, typeScale } from '../design/theme';

// AiFoodSearchScreen (Meet Day -- section 5). Token-only -- the frame is the shared `Screen`,
// the input/estimate form sits on the page 16pt from each side with no card, so this only holds
// the page's gutter, the group's internal spacing, the amount-and-unit row (its unit dropdown is
// the food form's), the unit sheet and the error text.
export const aiFoodSearchStyles = StyleSheet.create({
  page: {
    paddingHorizontal: spacing.lg,
  },
  group: {
    gap: spacing.lg,
  },
  description: {
    ...typeScale.subhead,
    color: colors.textSecondary,
  },
  guidance: {
    ...typeScale.footnote,
    color: colors.textMuted,
  },
  servingRow: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  amountCell: {
    flex: 1,
  },
  unitCell: {
    flex: 1,
  },
  fieldLabel: {
    ...typeScale.label,
    color: colors.textSecondary,
    marginBottom: spacing.xs,
  },
  unitButton: {
    minHeight: minTouchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.xs,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.hairlineStrong,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
  },
  unitValue: {
    ...typeScale.subhead,
    color: colors.textPrimary,
    flexShrink: 1,
  },
  sheetContent: {
    gap: spacing.sm,
    padding: spacing.lg,
  },
  sheetTitle: {
    ...typeScale.title3,
    color: colors.textPrimary,
  },
  sheetList: {
    maxHeight: 420,
  },
  clarificationText: {
    ...typeScale.subhead,
    color: colors.textPrimary,
  },
  errorText: {
    ...typeScale.footnote,
    color: colors.destructive,
  },
});
