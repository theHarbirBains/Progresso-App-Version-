import { StyleSheet } from 'react-native';
import { colors, radii, spacing, typeScale } from '../design/theme';

// Shared by Feedback & Suggestions' pages and the admins' inbox (Meet Day, section 8): the lists
// are Settings rows to the edges (settings/SettingsList), a piece of feedback a page in the gutter
// (settingsListStyles.form) with these few extras.
export const feedbackStyles = StyleSheet.create({
  title: {
    ...typeScale.title2,
    color: colors.textPrimary,
  },
  meta: {
    ...typeScale.footnote,
    color: colors.textSecondary,
    marginTop: spacing.xs,
  },
  body: {
    ...typeScale.reading,
    color: colors.textPrimary,
    marginTop: spacing.md,
  },
  caption: {
    ...typeScale.footnote,
    color: colors.textMuted,
  },
  error: {
    ...typeScale.footnote,
    color: colors.destructive,
  },
  screenshot: {
    width: '100%',
    height: 240,
    borderRadius: radii.md,
    borderCurve: 'continuous',
    backgroundColor: colors.surfaceRaised,
    marginTop: spacing.md,
  },
  headRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  headText: {
    flex: 1,
  },
  historyRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    gap: spacing.md,
    paddingVertical: spacing.md,
  },
  historyDivider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairlineStrong,
  },
  historyStatus: {
    ...typeScale.subhead,
    color: colors.textPrimary,
  },
  historyDate: {
    ...typeScale.footnote,
    color: colors.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  gapSmall: {
    gap: spacing.sm,
  },
  gapMedium: {
    gap: spacing.md,
  },
  alignStart: {
    alignItems: 'flex-start',
  },
});
