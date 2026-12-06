import { StyleSheet } from 'react-native';
import { colors, fonts, minTouchTarget, spacing, typeScale } from '../design/theme';

// WorkoutDetailScreen -- a finished workout as its record (Meet Day): one hero card -- its time
// big, the rest as a strip of mono figures -- then each exercise as a section on a hairline, its
// sets lit and its records marked. Token-only.
export const workoutDetailStyles = StyleSheet.create({
  // The page's one left edge (Meet Day): its card, tabs and sections all 16pt in from each side,
  // never against the screen's edge -- the shared Screen has no gutter of its own.
  content: {
    gap: spacing.lg,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xxl,
  },
  // While it's read: the same edges.
  loading: {
    paddingHorizontal: spacing.lg,
  },
  errorText: {
    ...typeScale.callout,
    color: colors.destructive,
  },

  // ---- The record ------------------------------------------------------------
  eyebrow: {
    ...typeScale.footnote,
    color: colors.textMuted,
    marginBottom: spacing.sm,
  },
  // Its time, the one big figure.
  heroFigure: {
    marginBottom: spacing.md,
  },
  heroValue: {
    ...typeScale.figureHero,
    color: colors.textPrimary,
  },
  // The rest, side by side on hairlines.
  figureStrip: {
    flexDirection: 'row',
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairline,
  },
  figureStripAlone: {
    paddingTop: 0,
    borderTopWidth: 0,
  },
  figure: {
    flex: 1,
    gap: 2,
  },
  figureDivider: {
    paddingLeft: spacing.md,
    borderLeftWidth: StyleSheet.hairlineWidth,
    borderLeftColor: colors.hairline,
  },
  figureValue: {
    ...typeScale.figureM,
    color: colors.textPrimary,
  },
  figureLabel: {
    ...typeScale.footnote,
    color: colors.textMuted,
  },

  // ---- An exercise: a section on a hairline, never a card of its own ---------
  exerciseSection: {
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairlineStrong,
  },
  exerciseTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    minHeight: minTouchTarget,
  },
  exerciseTitleBody: {
    flex: 1,
  },
  exerciseTitle: {
    ...typeScale.title3,
    color: colors.textPrimary,
  },
  exerciseMuscle: {
    ...typeScale.footnote,
    color: colors.textMuted,
    marginTop: 2,
  },
  // The heaviest logged set, one line in the accent above the sets.
  topSetBlock: {
    marginTop: spacing.sm,
  },
  topSet: {
    ...typeScale.figureS,
    fontFamily: fonts.monoBold,
  },

  sets: {
    marginTop: spacing.sm,
  },
  setRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 44,
    paddingVertical: spacing.xs,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairline,
  },
  // A warm-up: shown, a little quieter, never counted.
  warmupRow: {
    opacity: 0.6,
  },
  // A drop set: tucked in under the set it drops from, with no line between them.
  dropRow: {
    paddingLeft: spacing.md,
    paddingTop: 0,
    borderTopWidth: 0,
  },
  setLabel: {
    ...typeScale.footnote,
    color: colors.textMuted,
    width: 56,
  },
  // A unilateral set's side, Left or Right, before its figures.
  setSide: {
    ...typeScale.footnote,
    color: colors.textSecondary,
    width: 40,
  },
  // A unilateral set's right side: tucked in under its left, with no line between them.
  sideRow: {
    paddingTop: 0,
    borderTopWidth: 0,
  },
  setValue: {
    ...typeScale.figureM,
    color: colors.textPrimary,
    flex: 1,
  },
  // Its three lights, at the row's end, lined up down the sets.
  setLights: {
    width: 36,
    alignItems: 'flex-end',
  },
  // Where it was done, at the foot of the summary: a pin in the accent, the gym, its address --
  // a 44pt tap opening the gym picker. Your own workouts only.
  gymLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    minHeight: 44,
    marginTop: spacing.sm,
    paddingTop: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.divider,
  },
  gymName: {
    ...typeScale.callout,
    fontFamily: fonts.semibold,
    color: colors.textPrimary,
    flexShrink: 1,
  },
  gymAddress: {
    ...typeScale.secondary,
    color: colors.textSecondary,
    flex: 1,
  },
});
