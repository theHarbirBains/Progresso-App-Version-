import { StyleSheet } from 'react-native';
import { colors, spacing, typeScale, widgetGap } from '../design/theme';

// FeedScreen. Token-only. The frame (safe area, header, scrolling body) is
// the shared `Screen`; the workouts are rows of their own (feed/WorkoutFeedCard.tsx),
// so this holds the page's own pieces: the greeting, Activity's heading, and the
// empty state's.
export const feedStyles = StyleSheet.create({
  content: {
    gap: widgetGap,
  },
  // The greeting at the top (feed/FeedGreeting.tsx): straight on the photo, its words lined up
  // with the cards' own text below it, and a little more room under it than between widgets.
  greeting: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xs,
    paddingBottom: spacing.sm,
  },
  // With the Daily Steps widget beside it: the words take the rest of the row, the widget its
  // own width on the right, the two centred on each other.
  greetingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingRight: 0,
  },
  greetingWords: {
    flex: 1,
    minWidth: 0,
  },
  // The headline, and the holidays' star beside it.
  greetingHeadlineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  greetingHeadline: {
    ...typeScale.title3,
    flexShrink: 1,
  },
  greetingLine: {
    ...typeScale.subhead,
    marginTop: 2,
  },
  // Activity's heading: its title on the left, lined up with the rows' text column's
  // gutter, and Find People as a quiet link on the right.
  activityHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
  },
  activityTitle: {
    ...typeScale.title2,
    color: colors.textPrimary,
  },

  // The "Next Workout" widget pinned above everything else -- the redesign's
  // one bold hero, a photo `hero` Card (the warm gym photo) rather than a
  // neutral surface, so these are layout-only: color comes from
  // `colors.textPrimary` at render time (FeedScreen), off-white over the
  // photo's darkened text side.
  nextWorkoutEyebrow: {
    ...typeScale.sectionHeading,
    marginBottom: spacing.xs,
  },
  nextWorkoutDayName: {
    ...typeScale.screenTitle,
  },
  nextWorkoutMuscles: {
    ...typeScale.secondary,
    marginTop: 2,
  },
  nextWorkoutMeta: {
    ...typeScale.secondary,
    marginTop: spacing.sm,
  },
  nextWorkoutAction: {
    marginTop: spacing.lg,
  },
});
