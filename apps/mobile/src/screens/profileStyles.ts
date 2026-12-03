import { StyleSheet } from 'react-native';
import { colors, spacing, typeScale } from '../design/theme';

// The You tab's own parts only (screens/ProfileScreen.tsx) -- the profile
// itself is PersonProfilePage's (personProfileStyles.ts).
export const profileStyles = StyleSheet.create({
  // Above the page: a profile or a photo that didn't save, lined up with the
  // page's own words.
  notices: {
    paddingHorizontal: spacing.lg,
  },

  errorText: {
    ...typeScale.footnote,
    color: colors.destructive,
  },
  // Meet Day (section 7): your parts of Stats -- today's calories and macros, this week, all time,
  // your most-trained groups -- each a Part on a hairline with its figures as a mono strip.
  parts: {
    gap: spacing.xl,
  },
  pressed: {
    opacity: 0.7,
  },
  emptyText: {
    ...typeScale.subhead,
    color: colors.textMuted,
  },
  muscleGroupRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    minHeight: 44,
  },
  divider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairlineStrong,
  },
  muscleGroupLabel: {
    ...typeScale.subhead,
    color: colors.textPrimary,
  },
  muscleGroupCount: {
    ...typeScale.figureS,
    color: colors.textSecondary,
  },

  // Profile picture BottomSheet (Choose Photo / Remove Photo).
  avatarSheetTitle: {
    ...typeScale.sectionHeading,
    color: colors.textMuted,
    marginBottom: spacing.md,
  },
});
