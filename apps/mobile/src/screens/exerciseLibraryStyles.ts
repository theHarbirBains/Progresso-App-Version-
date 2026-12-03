import { StyleSheet } from 'react-native';
import { colors, minTouchTarget, spacing, typeScale } from '../design/theme';
import { SCRUBBER_WIDTH } from '../exercises/LetterScrubber';

// The Exercise Library's page (ExerciseBrowser, the library's and every picker's): one list, no
// cards (Meet Day, section 3). Everything above the rows -- search, filters, sources, the count,
// Browse by Muscle -- sits in the page's gutter and scrolls with them; each row's hairline runs the
// full width with its content in the gutter, as Feed's rows.
export const exerciseLibraryStyles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  page: {
    flex: 1,
  },
  gutter: {
    paddingHorizontal: spacing.lg,
  },
  listContent: {
    paddingBottom: spacing.xxl,
  },
  browse: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xs,
  },
  // Vertical breathing room around the filter pills -- guarded by a regression test (must stay
  // positive).
  chipsWrap: {
    marginVertical: spacing.sm,
  },

  // All / Built-in / Mine / Friends: four equal segments on a hairline, the chosen one's line
  // sliding under it.
  sources: {
    flexDirection: 'row',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.hairlineStrong,
  },
  source: {
    flex: 1,
    minHeight: minTouchTarget + spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.xs,
  },
  sourceLabel: {
    ...typeScale.subhead,
    fontFamily: typeScale.buttonLabel.fontFamily,
    color: colors.textSecondary,
  },
  sourceLabelChosen: {
    color: colors.textPrimary,
  },
  sourceCount: {
    ...typeScale.figureS,
    color: colors.textMuted,
  },
  sourceLine: {
    position: 'absolute',
    left: 0,
    bottom: -StyleSheet.hairlineWidth,
    height: 2,
  },

  // "396 exercises" / "3 matches · 5 related": quiet, its figures in mono.
  countText: {
    ...typeScale.figureS,
    color: colors.textMuted,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
  },

  // A letter (or Best Matches / Related Exercises) over its rows; it sticks at the top while its
  // rows scroll under it, so it has the ground's fill.
  sectionHead: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.xs,
    backgroundColor: colors.background,
  },
  sectionHeadText: {
    ...typeScale.headline,
    color: colors.textMuted,
  },

  // An exercise: its photo, its name over what it is, the (i) on the right.
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: minTouchTarget + spacing.xl,
    paddingVertical: spacing.md,
    paddingLeft: spacing.lg,
    paddingRight: spacing.lg,
    backgroundColor: colors.background,
  },
  // With the letters down the edge, the row ends short of them.
  rowIndexed: {
    paddingRight: SCRUBBER_WIDTH,
  },
  rowDivider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairlineStrong,
  },
  rowPressed: {
    backgroundColor: colors.surfaceRaised,
  },
  rowDisabled: {
    opacity: 0.5,
  },
  rowName: {
    ...typeScale.headline,
    color: colors.textPrimary,
  },
  rowLine: {
    ...typeScale.footnote,
    color: colors.textMuted,
    marginTop: 2,
  },
  // The (i) on a row's right: 44pt to tap, the glyph centred in it.
  infoButton: {
    width: 36,
    height: 44,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
});
