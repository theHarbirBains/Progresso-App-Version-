import { StyleSheet } from 'react-native';
import { colors, minTouchTarget, radii, spacing, typeScale, widgetGap } from '../design/theme';

// PersonProfileScreen, and the You tab's own profile on it (Meet Day, section 7 -- Harbir's
// layout kept). The top -- photo, name, bio, counts and buttons -- sits on the page 16pt from each
// side; the four figures are one mono strip on hairlines; the rank is a row on a hairline (its
// emblem, its name in the tier's colour, the AP in mono, a slim bar) -- no glass anywhere.
export const personProfileStyles = StyleSheet.create({
  content: {
    gap: widgetGap,
    paddingBottom: spacing.xxl,
  },

  top: {
    paddingHorizontal: spacing.lg,
    gap: spacing.md,
  },
  // The photo, and beside it who they are, level with its middle.
  identity: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
  },
  avatarInitial: {
    ...typeScale.display,
    color: colors.textSecondary,
  },
  // Your own: the photo's place while a new one saves, and the camera saying it can be changed,
  // sitting on the ring's lower right, ringed in the background.
  avatarSaving: {
    width: 72,
    height: 72,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarEditBadge: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: 28,
    height: 28,
    borderRadius: radii.pill,
    borderWidth: 2,
    borderColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  identityText: {
    flex: 1,
    gap: spacing.xs,
  },
  // `title1`, shrinking to fit.
  name: {
    ...typeScale.title1,
    color: colors.textPrimary,
  },
  // "@sam · 12 workouts".
  subline: {
    ...typeScale.subhead,
    color: colors.textSecondaryBright,
  },
  bio: {
    ...typeScale.subhead,
    color: colors.textPrimary,
  },
  // "Private Profile" under the name of someone else's private profile: a quiet outlined pill.
  privateBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radii.pill,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.hairlineStrong,
  },
  privateBadgeText: {
    ...typeScale.footnote,
    color: colors.textSecondary,
  },
  // "12 followers • 2 requests • 3 following", on one line (wrapping on a narrow phone).
  counts: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: spacing.sm,
    marginTop: -spacing.sm,
  },
  count: {
    minHeight: minTouchTarget,
    justifyContent: 'center',
  },
  countText: {
    ...typeScale.subhead,
    color: colors.textPrimary,
  },
  countDot: {
    ...typeScale.subhead,
    color: colors.textSecondary,
  },
  mutuals: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: spacing.sm,
    minHeight: minTouchTarget,
    marginTop: -spacing.sm,
  },
  mutualAvatars: {
    flexDirection: 'row',
  },
  // Each after the first tucks under the one before, ringed in the background.
  mutualAvatar: {
    borderRadius: radii.pill,
    borderWidth: 2,
    borderColor: colors.background,
  },
  mutualAvatarOverlap: {
    marginLeft: -10,
  },
  mutualText: {
    ...typeScale.subhead,
    color: colors.textPrimary,
    flexShrink: 1,
  },

  request: {
    gap: spacing.sm,
  },
  requestText: {
    ...typeScale.subhead,
    color: colors.textPrimary,
  },
  requestActions: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  // Follow (or Following, Requested) filling the row, a small Share at its own width beside it.
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  action: {
    flex: 1,
  },
  // The four figures: one mono strip between hairlines, in the page's gutter.
  strip: {
    marginHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.hairlineStrong,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
  },
  cardTitle: {
    ...typeScale.cardTitle,
    color: colors.textPrimary,
  },
  viewAll: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    minHeight: minTouchTarget,
    paddingLeft: spacing.md,
  },
  viewAllLabel: {
    ...typeScale.label,
  },
  ranksEarned: {
    ...typeScale.caption,
    color: colors.textSecondary,
  },
  // An earned achievement: its emblem at its level, name, what it's for, its level and when --
  // and the AP its levels brought, in the accent.
  achievement: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm,
  },
  achievementWhen: {
    ...typeScale.caption,
    color: colors.textSecondary,
  },
  achievementAp: {
    ...typeScale.statSmall,
  },
  // Their rank, under the buttons: a row on a hairline.
  rank: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairlineStrong,
  },
  rankText: {
    flex: 1,
    gap: spacing.xs,
  },
  rankLine: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  rankLabel: {
    ...typeScale.headline,
  },
  rankPoints: {
    ...typeScale.footnote,
    color: colors.textSecondary,
    flexShrink: 1,
  },
  rankFigure: {
    ...typeScale.figureS,
    color: colors.textPrimary,
  },
  rankNext: {
    ...typeScale.footnote,
    color: colors.textMuted,
  },

  lift: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm,
  },
  liftDivider: {
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
  liftText: {
    flex: 1,
  },
  liftName: {
    ...typeScale.callout,
    color: colors.textPrimary,
  },
  liftMachine: {
    ...typeScale.caption,
    color: colors.textMuted,
  },
  liftValue: {
    ...typeScale.statSmall,
  },
  liftSearch: {
    marginBottom: spacing.sm,
  },
  liftNone: {
    ...typeScale.secondary,
    color: colors.textMuted,
    paddingVertical: spacing.sm,
  },
  statGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: widgetGap,
  },
  statCell: {
    // Two to a row, the gap between them shared.
    width: '48.5%',
  },

  sheetTitle: {
    ...typeScale.cardTitle,
    color: colors.textPrimary,
  },
  sheetSubtitle: {
    ...typeScale.secondary,
    color: colors.textSecondary,
    marginTop: 2,
    marginBottom: spacing.md,
  },
});
