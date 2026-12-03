import { StyleSheet } from 'react-native';
import { colors, spacing, typeScale, widgetGap } from '../design/theme';

// WorkoutHistoryScreen ("Workouts"). Token-only. The frame (safe area, fixed
// header, scrolling body) is the shared `Screen`; the page is a stack of
// widgets -- what's next (resume, the next day, or a start) over the calendar
// with its month summary, as one widget; the selected day; and the recent
// workouts -- `widgetGap` apart, the same rhythm
// as the dashboards. Workouts themselves are rows as Feed's (WorkoutRow) inside a widget.
export const workoutHistoryStyles = StyleSheet.create({
  // Recent Workouts' muscle filter, under its heading, sliding sideways.
  muscleFilter: {
    marginBottom: spacing.sm,
  },
  // ---- A workout, as Feed's row ----------------------------------------------
  row: {
    paddingVertical: spacing.md,
  },
  rowDivider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairlineStrong,
  },
  rowPressed: {
    backgroundColor: colors.surfaceRaised,
  },
  rowHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  rowWhen: {
    ...typeScale.footnote,
    color: colors.textMuted,
    flexShrink: 1,
  },
  rowTitle: {
    ...typeScale.title3,
    color: colors.textPrimary,
    marginTop: 2,
  },
  rowMuscles: {
    ...typeScale.footnote,
    color: colors.textMuted,
  },
  rowFigures: {
    ...typeScale.subhead,
    color: colors.textSecondary,
    marginTop: spacing.xs,
  },
  rowFigure: {
    fontFamily: typeScale.figureS.fontFamily,
    color: colors.textPrimary,
  },

  content: {
    gap: widgetGap,
  },

  // The line above the one primary button ("Ready to train?", "You have a
  // workout in progress") -- layout-only: its colour comes at render time
  // (WorkoutHistoryScreen), at the top of the calendar widget.
  actionLine: {
    ...typeScale.callout,
    marginBottom: spacing.sm,
  },
  // Choose a Workout Split, under Start New Workout when there's no split.
  chooseSplitWrap: {
    alignItems: 'center',
    marginTop: spacing.sm,
  },
  // Between what's next and the month's calendar, in their one widget.
  planDivider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.divider,
    marginVertical: spacing.lg,
  },

  // Monthly summary: three raised stat blocks, `widgetGap` apart.
  summaryRow: {
    flexDirection: 'row',
    gap: widgetGap,
  },
  errorText: {
    ...typeScale.callout,
    color: colors.destructive,
  },
});
