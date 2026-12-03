import { StyleSheet } from 'react-native';
import { colors, spacing, typeScale } from '../design/theme';

// FindPeopleScreen (Meet Day, section 6). The frame is the shared `Screen`, which has no gutter:
// the tabs reach the edges, the search, Your Friends / Suggested, headings and states take the
// page's gutter, and people are rows reaching the screen's edges with the gutter inside each
// (`PeopleList`'s `edge`, `peopleRowStyles`).
export const findPeopleStyles = StyleSheet.create({
  searchRow: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
  },
  gutter: {
    paddingHorizontal: spacing.lg,
  },
  subTab: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
  },
  // A list's quiet heading, its count in mono.
  heading: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.xs,
  },
  headingText: {
    ...typeScale.headline,
    color: colors.textMuted,
  },
  headingCount: {
    ...typeScale.figureM,
    color: colors.textSecondary,
  },
  requestActions: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  // Invite, the last row, on a hairline after the list.
  invite: {
    marginTop: spacing.lg,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairlineStrong,
  },
});
