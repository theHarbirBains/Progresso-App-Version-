import { StyleSheet } from 'react-native';
import { colors, radii, spacing, typeScale } from '../design/theme';

// RankProgressionScreen (Meet Day, section 7): How Ranks Work as a part, then each rank -- its
// emblem, its name in its colour, its AP range in mono -- on a hairline, the one you're in the
// page's one hero Card; its five divisions side by side as boxes, edged in the rank's colour once
// reached.
export const rankProgressionStyles = StyleSheet.create({
  content: {
    gap: spacing.xl,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xxl,
  },
  intro: {
    ...typeScale.subhead,
    color: colors.textSecondaryBright,
  },
  tier: {
    paddingTop: spacing.lg,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairlineStrong,
  },
  tierHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  tierText: {
    flex: 1,
    gap: 2,
  },
  tierName: {
    ...typeScale.title3,
  },
  tierRange: {
    ...typeScale.figureS,
    color: colors.textSecondary,
  },
  here: {
    ...typeScale.footnote,
  },
  divisions: {
    flexDirection: 'row',
    gap: spacing.xs,
    marginTop: spacing.md,
  },
  division: {
    flex: 1,
    alignItems: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radii.sm,
    borderCurve: 'continuous',
    paddingVertical: spacing.sm,
    gap: 2,
  },
  divisionName: {
    ...typeScale.headline,
  },
  divisionFloor: {
    ...typeScale.figureS,
    color: colors.textMuted,
  },
  legacyNote: {
    ...typeScale.footnote,
    color: colors.textMuted,
    marginTop: spacing.sm,
  },
});
