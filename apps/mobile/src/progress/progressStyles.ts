import { StyleSheet } from 'react-native';
import { colors, fonts, minTouchTarget, radii, spacing, typeScale } from '../design/theme';

// Shared styles for the Progress section (Strength/Top Sets/1RM/PRs/
// Exercises + their reusable components). Layout/spacing/radii/typography
// all come from the same design/theme.ts tokens every other screen uses --
// only the accent color varies, and it's always passed in as a prop
// (the user's Workout Mode color), never hardcoded here.
export const progressStyles = StyleSheet.create({
  // A section (PRs/Exercises/Top Sets/1RM) that owns a FlatList rather than
  // sharing Strength's own ScrollView -- this gives that FlatList a
  // properly flexed parent so it fills the remaining space below whatever
  // fixed header content (a count, a search bar) precedes it, without
  // nesting two same-orientation scroll containers.
  sectionFill: {
    flex: 1,
  },
  // Progress's page (ProgressOverviewScreen): the section under the title and tabs, which sit over
  // it on the page's ground and fold up as it scrolls; what's pushed up is clipped at the bar.
  page: {
    flex: 1,
    overflow: 'hidden',
  },
  pageTop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    backgroundColor: colors.background,
  },
  pageTitle: {
    paddingTop: spacing.xs,
    paddingBottom: spacing.sm,
  },
  pageError: {
    ...typeScale.footnote,
    color: colors.destructive,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
  },
  // A part of a Progress tab (Meet Day): a section on a hairline, 24pt below the one before, its
  // title plain (title3) with a link beside it where it has one.
  part: {
    marginTop: spacing.xxl,
    paddingTop: spacing.md,
    gap: spacing.xs,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairlineStrong,
  },
  partFirst: {
    marginTop: 0,
    paddingTop: 0,
    borderTopWidth: 0,
  },
  partHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    minHeight: minTouchTarget,
  },
  partTitle: {
    ...typeScale.title3,
    color: colors.textPrimary,
    flexShrink: 1,
  },
  // Overview's one scroll: its This Week / All Time / Nutrition switch over whichever is chosen.
  overviewPage: {
    gap: spacing.lg,
    paddingBottom: spacing.xxxl,
  },

  // A trainer's view of a client (TrainerClientDetailScreen): its section tabs, then the
  // section in a card filling the rest.
  tabsWrap: {
    paddingHorizontal: 0,
  },
  sectionCard: {
    flex: 1,
    marginHorizontal: 0,
    marginTop: spacing.sm,
    marginBottom: spacing.lg,
  },

  // ProgressExerciseDetailScreen's scrolling body (the frame is `Screen`).
  detailContent: {
    paddingBottom: spacing.xxl,
  },

  // Featured exercise (ProgressExerciseDetailScreen)
  featuredCurrent: {
    ...typeScale.statMedium,
    fontFamily: fonts.monoBold,
    color: colors.textPrimary,
    marginTop: spacing.sm,
  },
  featuredDelta: {
    ...typeScale.secondary,
    marginTop: 2,
  },

  // MetricCard
  metricsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
  },
  metricCard: {
    flexBasis: '47%',
    flexGrow: 1,
  },
  metricLabel: {
    ...typeScale.secondary,
    fontFamily: fonts.semibold,
    color: colors.textSecondary,
    marginBottom: spacing.xs,
  },
  metricValue: {
    ...typeScale.statMedium,
    fontFamily: fonts.monoBold,
    color: colors.textPrimary,
  },
  metricUnit: {
    ...typeScale.secondary,
    color: colors.textSecondary,
  },
  metricEmpty: {
    ...typeScale.secondary,
    color: colors.textMuted,
  },

  // ProgressExerciseDetailScreen's Top Sets: each workout's heaviest set, newest first, as divided
  // rows -- the date, and the set as a mono readout.
  workoutTopSetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingVertical: spacing.sm,
  },
  workoutTopSetDivider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.divider,
  },
  workoutTopSetDate: {
    ...typeScale.callout,
    color: colors.textSecondary,
  },
  workoutTopSetValue: {
    ...typeScale.statSmall,
    color: colors.textPrimary,
  },
  // The value and the pencil saying the row opens to edit.
  workoutTopSetEnd: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },

  // Milestones (Progression Journey)
  milestoneRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm,
  },
  milestoneDot: {
    width: 8,
    height: 8,
    borderRadius: radii.pill,
  },
  milestoneLabel: {
    ...typeScale.callout,
    fontFamily: fonts.semibold,
    color: colors.textPrimary,
  },
  milestoneDate: {
    ...typeScale.secondary,
    color: colors.textMuted,
    marginTop: 1,
  },

  // PRRow: a record on a hairline -- photo, name (headline), muted lines, then its figure in mono
  // with its record mark right after it.
  recordRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 52,
    paddingVertical: spacing.md,
    gap: spacing.md,
  },
  recordRowDivider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairline,
  },
  recordRowBody: {
    flex: 1,
    gap: 2,
  },
  recordRowTitle: {
    ...typeScale.headline,
    color: colors.textPrimary,
  },
  recordRowMeta: {
    ...typeScale.footnote,
    color: colors.textMuted,
  },
  recordRowFigure: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  recordRowValue: {
    ...typeScale.figureM,
    color: colors.textPrimary,
  },

  // Top Sets' own compact intro -- deliberately small (cardTitle scale, not
  // screenTitle) since the shared ProgressHeader above the tab row already
  // carries the screen's real title; this is just a one-line label for
  // which tab's content the user is looking at, not a second page header.
  topSetsSectionTitle: {
    ...typeScale.cardTitle,
    color: colors.textPrimary,
  },
  topSetsSectionSubtitle: {
    ...typeScale.secondary,
    color: colors.textSecondary,
    marginTop: 2,
    marginBottom: spacing.md,
  },

  // Search row (Top Sets/Exercises): the shared TextInput, with space below.
  searchWrap: {
    marginBottom: spacing.md,
  },

  // TopSetRow -- a standalone glass card per exercise (not a divided list
  // like PRRow/ExerciseProgressRow), per the Top Sets page's own design
  // spec. Consistent AppCard spacing between cards comes from FlatList's
  // ItemSeparatorComponent (see TopSetsSection.tsx), not a margin here, so
  // this card's own footprint stays identical to every other AppCard.
  topSetCard: {
    minHeight: 56,
    justifyContent: 'center',
    paddingVertical: spacing.md,
  },
  // Hairline between Top Set rows.
  separator: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.divider,
  },
  topSetRowContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  topSetRowLeft: {
    flex: 1,
  },
  topSetExerciseName: {
    ...typeScale.body,
    fontFamily: fonts.semibold,
    color: colors.textPrimary,
  },
  topSetMuscleGroup: {
    ...typeScale.secondary,
    color: colors.textSecondary,
    marginTop: 2,
  },
  topSetRowRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  topSetValueColumn: {
    alignItems: 'flex-end',
  },
  topSetValue: {
    ...typeScale.statSmall,
    fontFamily: fonts.monoBold,
  },
  topSetCaption: {
    ...typeScale.caption,
    color: colors.textMuted,
    marginTop: 2,
  },

  emptyStateWrap: {
    paddingVertical: spacing.xxxl,
  },

  errorText: {
    ...typeScale.callout,
    color: colors.destructive,
    marginBottom: spacing.md,
  },

  // OverviewSection's two top-level cards ("Your Progress", "Recent
  // Milestones") -- a single AppCard each, never a card nested inside
  // another card: the metric tiles/PR rows inside them stay subtle/dark
  // (statTile below has no background of its own; PRRow's own rows use the
  // shared divider pattern), not separate bright cards.
  overviewCard: {
    marginBottom: spacing.xxl,
  },
  overviewCardHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    marginBottom: spacing.lg,
  },
  overviewCardIconWrap: {
    width: 36,
    height: 36,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  overviewCardTitleColumn: {
    flex: 1,
  },
  overviewCardTitle: {
    ...typeScale.cardTitle,
    color: colors.textPrimary,
  },
  overviewCardSubtitle: {
    ...typeScale.secondary,
    color: colors.textSecondary,
    marginTop: 2,
  },

  // Compact lifetime-stats row (shared with ProfileScreen's own stat grid)
  statsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  statTile: {
    flexBasis: '47%',
    flexGrow: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  statTileValue: {
    ...typeScale.statMedium,
    color: colors.textPrimary,
  },
  statTileLabel: {
    ...typeScale.secondary,
    color: colors.textSecondary,
  },

  // "View All" link on a section header
  viewAllText: {
    ...typeScale.secondary,
    fontFamily: fonts.semibold,
  },

  // All Time (AllTimeSection) and the other parts of Progress's tabs: the big figure's words with a
  // figure in them, the strip under it, and rows on hairlines -- each a name (headline), a muted
  // line, and its figure in mono on the right; a row that opens something lights on press.
  heroNote: {
    ...typeScale.footnote,
    color: colors.textSecondary,
  },
  figureInline: {
    fontFamily: fonts.mono,
    color: colors.textPrimary,
  },
  stripGap: {
    marginTop: spacing.lg,
  },
  partNote: {
    ...typeScale.footnote,
    color: colors.textMuted,
    marginTop: -spacing.xs,
    marginBottom: spacing.xs,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 52,
    paddingVertical: spacing.sm,
  },
  rowRule: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairline,
  },
  rowPressed: {
    backgroundColor: colors.surfaceRaised,
  },
  rowBody: {
    flex: 1,
    gap: 2,
  },
  rowName: {
    ...typeScale.headline,
    color: colors.textPrimary,
  },
  rowLabel: {
    ...typeScale.subhead,
    color: colors.textPrimary,
  },
  rowMeta: {
    ...typeScale.footnote,
    color: colors.textMuted,
  },
  rowValue: {
    ...typeScale.figureM,
    color: colors.textPrimary,
  },
  rowRank: {
    ...typeScale.figureS,
    color: colors.textMuted,
    minWidth: 16,
  },
  rowDate: {
    ...typeScale.figureS,
    color: colors.textMuted,
  },
  // A row with a bar under it (Muscle Group Volume): its name and figure, then the bar.
  barRow: {
    gap: spacing.sm,
    paddingVertical: spacing.sm,
  },
  barRowLine: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  barRowLabel: {
    ...typeScale.subhead,
    color: colors.textPrimary,
  },
  barRowValue: {
    ...typeScale.figureS,
    color: colors.textSecondary,
  },

  // Shareable Progress
  shareButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radii.pill,
    borderWidth: 1,
  },
  shareButtonText: {
    ...typeScale.secondary,
    fontFamily: fonts.semibold,
  },
});
