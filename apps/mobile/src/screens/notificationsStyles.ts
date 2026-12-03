import { StyleSheet } from 'react-native';
import { colors, fonts, spacing, typeScale } from '../design/theme';

// NotificationsScreen (Meet Day, section 6). The frame is the shared `Screen`, which has no
// gutter: headings and states take the page's gutter, and every notification is a row reaching
// the screen's edges, the gutter inside it so a pressed row lights edge to edge, on hairlines --
// no cards, no icon circles.
export const notificationsStyles = StyleSheet.create({
  content: {
    gap: spacing.lg,
  },
  gutter: {
    paddingHorizontal: spacing.lg,
  },
  // A list's quiet heading, Mark All as Read at its right.
  heading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    minHeight: 36,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xs,
  },
  headingText: {
    ...typeScale.headline,
    color: colors.textMuted,
  },
  row: {
    paddingHorizontal: spacing.lg,
  },
  divider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairlineStrong,
  },
  pressed: {
    backgroundColor: colors.surfaceRaised,
  },
  // A For You row's glyph: plain, in the avatars' width so the words line up with Activity's.
  glyph: {
    width: 40,
    alignItems: 'center',
  },
  activityRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    paddingVertical: spacing.md,
  },
  // An unread row's light, in the gutter level with the avatar's middle.
  light: {
    position: 'absolute',
    left: 4,
    top: spacing.md + 16,
  },
  itemBody: {
    flex: 1,
    gap: 2,
  },
  // Its push's title, small, over what happened.
  itemKicker: {
    ...typeScale.footnote,
    color: colors.textMuted,
  },
  itemTitle: {
    ...typeScale.subhead,
    fontFamily: fonts.semibold,
    color: colors.textPrimary,
  },
  itemTitleRead: {
    fontFamily: fonts.body,
    color: colors.textSecondaryBright,
  },
  itemMeta: {
    ...typeScale.footnote,
    color: colors.textMuted,
  },
  itemActions: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
});
