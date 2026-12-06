import { StyleSheet } from 'react-native';
import { colors, minTouchTarget, radii, spacing, typeScale, widgetGap } from '../design/theme';

// Shared by the three split screens -- the list (WorkoutSplitsScreen), the
// read-only view (WorkoutSplitViewScreen) and the form (WorkoutSplitForm-
// Screen). The frame (safe area, header, scroll) is the shared `Screen`; a
// split's days and muscle groups are plain rows and text on the screen, so this
// file only holds what those rows need.

/**
 * The split and program pages' side margin (Harbir's call, 2026-12-04 -- edge to edge, their
 * widgets and text sat too close to the screen's sides): the app's 16pt gutter. Every page under
 * Workout Splits -- the splits, a split, a day's plan, the split form and the program pages --
 * keeps its content this far in; a sideways scroller there runs to the edges (`bleed`).
 */
export const SPLITS_GUTTER = spacing.lg;

export const workoutSplitStyles = StyleSheet.create({
  // A page's content, in the gutter (the program pages, which have no other content style).
  page: {
    paddingHorizontal: SPLITS_GUTTER,
  },
  // A sideways scroller on one of these pages: out to the screen's edges, its content starting
  // in the gutter.
  bleed: {
    marginHorizontal: -SPLITS_GUTTER,
  },
  bleedContent: {
    paddingHorizontal: SPLITS_GUTTER,
  },
  errorText: {
    ...typeScale.subhead,
    color: colors.destructive,
  },

  // ---- Splits list ---------------------------------------------------------
  // Every split is its own widget (a card), `widgetGap` apart, with the
  // "Create Workout Split" button beneath the last one.
  listContent: {
    gap: widgetGap,
    paddingHorizontal: SPLITS_GUTTER,
  },

  // ---- Split view (read-only) ----------------------------------------------
  dayName: {
    ...typeScale.headline,
    color: colors.textPrimary,
  },
  // A day's planned exercises, and the way into its plan.
  planLink: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.sm,
  },
  planAction: {
    ...typeScale.footnote,
  },
  // A day's muscle groups as plain text in a wrapping line -- no chips or
  // badges: they are read-only information, not controls.
  muscleLine: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: spacing.sm,
    rowGap: 2,
    marginTop: spacing.xs,
  },
  muscleLabel: {
    ...typeScale.footnote,
    color: colors.textSecondaryBright,
  },
  muscleSeparator: {
    ...typeScale.footnote,
    color: colors.textMuted,
  },
  noGroups: {
    ...typeScale.footnote,
    color: colors.textMuted,
    marginTop: spacing.xs,
  },

  // ---- Split form ----------------------------------------------------------
  formDayName: {
    flex: 1,
  },
  fieldLabel: {
    ...typeScale.label,
    color: colors.textSecondary,
    marginTop: spacing.md,
    marginBottom: spacing.xs,
  },
  // Muscle-group toggles ARE controls (multi-select), so they are chips: a
  // 36pt pill with a 44pt touch area, filled with the mode accent when on.
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  chip: {
    minHeight: minTouchTarget - spacing.sm,
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.hairlineStrong,
    backgroundColor: colors.surfaceRaised,
  },
  chipText: {
    ...typeScale.footnote,
    fontFamily: typeScale.label.fontFamily,
    color: colors.textSecondary,
  },
});
