import { StyleSheet } from 'react-native';
import { colors, spacing, typeScale } from '../design/theme';

// Shared styles for the Settings hub's subpages (Meet Day, section 8). A page of rows uses
// settings/SettingsList.tsx (rows to the edges under quiet headings); a form page keeps this
// 16pt gutter (`categoryGap`) with its groups as Parts. Settings is app-level, so its one dynamic
// colour (the primary button) is always the theme's accent, passed in.
export const settingsStyles = StyleSheet.create({
  categoryGap: {
    gap: spacing.xl,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xxl,
  },
  // Settings' Feedback & Suggestions: a line on what it's for, then Send Feedback.
  feedback: {
    gap: spacing.md,
    paddingBottom: spacing.md,
  },
  // A plain line on what a group is for, above its rows or choices.
  intro: {
    ...typeScale.subhead,
    color: colors.textSecondary,
  },
  errorText: {
    ...typeScale.footnote,
    color: colors.destructive,
  },

  // A row drawn by hand on a Settings page (most use SettingsRow): to the screen's edges, the
  // gutter inside, like SettingsRow.
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
  },
  rowDivider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairlineStrong,
  },
  rowIconWrap: {
    width: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowBody: {
    flex: 1,
  },
  rowTitle: {
    ...typeScale.headline,
    color: colors.textPrimary,
  },
  rowSubtitle: {
    ...typeScale.footnote,
    color: colors.textSecondary,
    marginTop: 2,
  },
  // A sheet's own title.
  sheetTitle: {
    ...typeScale.title3,
    color: colors.textPrimary,
  },
});
