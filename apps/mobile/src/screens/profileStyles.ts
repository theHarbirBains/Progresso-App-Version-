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
  // Your workout parts of Stats are social/TrainingFigures' (a friend's show the same).
  pressed: {
    opacity: 0.7,
  },

  // Profile picture BottomSheet (Choose Photo / Remove Photo).
  avatarSheetTitle: {
    ...typeScale.sectionHeading,
    color: colors.textMuted,
    marginBottom: spacing.md,
  },
});
