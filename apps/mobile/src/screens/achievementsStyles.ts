import { StyleSheet } from 'react-native';
import { colors, fonts, minTouchTarget, spacing, typeScale } from '../design/theme';

// AchievementsScreen (Meet Day, section 7 -- Harbir's pick): the rank as the page's one hero
// (its emblem, its name in the tier's colour, the AP as the big mono figure, the bar to the next
// division), the filter, then Earned and Not Started as Parts of rows on hairlines -- the emblem,
// name and level, what it's for, the bar to its next level, and the AP it's brought, in mono.
export const achievementsStyles = StyleSheet.create({
  content: {
    gap: spacing.xl,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xxl,
  },

  rank: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
  },
  rankText: {
    flex: 1,
    gap: spacing.xs,
  },
  rankLabel: {
    ...typeScale.title3,
  },
  rankPoints: {
    ...typeScale.figureHero,
    color: colors.textPrimary,
  },
  rankUnit: {
    ...typeScale.footnote,
    color: colors.textMuted,
  },
  rankNext: {
    ...typeScale.footnote,
    color: colors.textMuted,
  },
  count: {
    ...typeScale.footnote,
    color: colors.textSecondary,
    marginTop: spacing.md,
  },

  // Without Nutrition in the membership: why nutrition achievements aren't here -- a note on a
  // hairline, no card.
  noteFrame: {
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairlineStrong,
  },
  note: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
  },
  noteText: {
    flex: 1,
    gap: spacing.xs,
  },
  noteTitle: {
    ...typeScale.headline,
    color: colors.textPrimary,
  },
  noteBody: {
    ...typeScale.subhead,
    color: colors.textSecondary,
  },
  noteLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    minHeight: minTouchTarget,
  },
  noteLinkLabel: {
    ...typeScale.subhead,
    fontFamily: fonts.semibold,
  },

  sectionNote: {
    ...typeScale.footnote,
    color: colors.textMuted,
  },

  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    paddingVertical: spacing.md,
  },
  rowDivider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairlineStrong,
  },
  rowText: {
    flex: 1,
    gap: 2,
  },
  rowTitleLine: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  rowTitle: {
    ...typeScale.headline,
    color: colors.textPrimary,
    flexShrink: 1,
  },
  rowLevel: {
    ...typeScale.figureS,
    color: colors.textMuted,
  },
  rowLevelEarned: {
    color: colors.textPrimary,
  },
  rowDescription: {
    ...typeScale.subhead,
    color: colors.textSecondary,
  },
  rowNext: {
    ...typeScale.footnote,
    color: colors.textSecondaryBright,
  },
  rowDone: {
    color: colors.chalk,
  },
  rowEarned: {
    ...typeScale.footnote,
    color: colors.textMuted,
  },
  rowProgress: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  rowBar: {
    flex: 1,
  },
  rowProgressLabel: {
    ...typeScale.figureS,
    color: colors.textMuted,
  },
});
