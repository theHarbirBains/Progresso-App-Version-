import { StyleSheet } from 'react-native';
import { colors, minTouchTarget, radii, spacing, typeScale, widgetGap } from '../design/theme';

// Shared styles for the Live Workout experience: ActiveWorkoutScreen, its
// stats strip, exercise blocks and set rows, and the Add Exercise picker.
// Token-only -- no hardcoded colors or font sizes. The user's Workout accent
// is always passed in by the screen as a prop, never referenced here.
//
// Design intent: this is the screen used mid-set, one-handed, between sets.
// So: big numeric inputs (48pt tall, mono readout) and exactly one filled
// button (Finish Workout). Meet Day: the live workout is the lifter's attempt
// card -- a slim bar on top (the name, the clock, sets done), then each exercise
// as a section on a hairline: its name, its all-time best, and its sets, each
// with last time's matching set faint beside it and its three lights.

/**
 * The room either side of an exercise and its sets while they're logged -- the live workout,
 * Log a Past Workout and Edit Workout alike: wider than the app's 16pt gutter (Harbir's call,
 * 2026-12-03 -- the text sat too close to the screen's sides).
 */
export const WORKOUT_GUTTER = spacing.xxl;

/** The set number's column: its key -- the number and a down-arrow -- with room to breathe. */
export const SET_NUMBER_WIDTH = 40;
/** A set row's three lights, glowing once lit, at the row's end. */
const SET_LIGHTS_WIDTH = 44;

export const liveWorkoutStyles = StyleSheet.create({
  // ---- Frame ---------------------------------------------------------------
  // The scrolling body: exercise blocks, then the add-exercise actions.
  flex: {
    flex: 1,
  },
  // The live workout's exercises: sections on hairlines, in the workout's own gutter.
  liveContent: {
    paddingHorizontal: WORKOUT_GUTTER,
    paddingBottom: spacing.xxl,
    gap: spacing.sm,
  },
  // The exercise widgets, `widgetGap` apart.
  content: {
    paddingHorizontal: spacing.xxl,
    paddingTop: spacing.xs,
    paddingBottom: spacing.xxl,
    gap: widgetGap,
  },
  errorText: {
    ...typeScale.subhead,
    color: colors.destructive,
    marginTop: spacing.md,
  },
  emptyWrap: {
    paddingTop: spacing.xl,
  },
  // Add Exercise / Create Custom / Cancel Workout, after the last exercise.
  endActions: {
    paddingTop: spacing.xl,
    gap: spacing.xs,
  },
  // The duration, set count and exercise count, three neutral mono readouts in a row.
  statsBar: {
    flexDirection: 'row',
  },
  statCell: {
    flex: 1,
    alignItems: 'center',
  },
  statValue: {
    ...typeScale.figureM,
    color: colors.textPrimary,
  },
  statLabel: {
    ...typeScale.caption,
    color: colors.textMuted,
    marginTop: 2,
  },
  // The live workout's slim bar (LiveWorkoutBar): its name on the left, the clock and the sets
  // done in mono on the right -- one line, so the exercises get the room.
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.sm,
  },
  // With Back before the name, the button's own room stands in for the gutter.
  barWithBack: {
    paddingLeft: spacing.xs,
    gap: spacing.xs,
  },
  barName: {
    ...typeScale.title3,
    color: colors.textPrimary,
    flex: 1,
  },
  barFigures: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: spacing.sm,
  },
  barClock: {
    ...typeScale.figureM,
    color: colors.textPrimary,
  },
  barSets: {
    ...typeScale.figureS,
    color: colors.textMuted,
  },
  // Lifting / Cardio, under the bar.
  pageTabs: {
    paddingHorizontal: spacing.lg,
  },
  // The Lifting page's muscle tabs, over its exercises, scrolling sideways when they don't fit.
  muscleTabs: {
    paddingLeft: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.xs,
  },
  rangeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.md,
    paddingTop: spacing.xs,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairline,
  },
  rangeBody: {
    flex: 1,
  },
  rangeText: {
    ...typeScale.subhead,
    color: colors.textSecondary,
  },
  rangeValue: {
    ...typeScale.figureM,
    color: colors.textPrimary,
  },
  rangeNote: {
    ...typeScale.caption,
    color: colors.textMuted,
  },
  // Pinned above the bottom navigation: the one primary action. The bottom
  // navigation pads for the device inset itself, so this adds none.
  footer: {
    paddingHorizontal: spacing.xxl,
    paddingTop: spacing.md,
    paddingBottom: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairline,
  },

  // ---- Exercise section ------------------------------------------------------
  // One exercise of the live workout: a section on a hairline, never a card of its own.
  exerciseSection: {
    paddingTop: spacing.lg,
    paddingBottom: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairlineStrong,
  },
  exerciseHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  exerciseTitleBlock: {
    flex: 1,
  },
  exerciseName: {
    ...typeScale.title3,
    color: colors.textPrimary,
  },
  exerciseMuscle: {
    ...typeScale.footnote,
    color: colors.textMuted,
    marginTop: 2,
  },
  // Only an exercise with a rep range of its own says so, in the accent.
  // Explicit "weight is per side" note for a unilateral exercise -- makes the
  // per-side convention obvious rather than leaving it to the Left/Right
  // labels alone.
  perSideNote: {
    ...typeScale.footnote,
    color: colors.textMuted,
    marginTop: 2,
  },
  // Edit Workout's and Log a Past Workout's reorder/remove glyphs, side by side.
  exerciseActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  // A bare glyph (the "more" glyph, reorder, remove), but a full 44pt target.
  exerciseAction: {
    width: 40,
    height: minTouchTarget,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // The grip at a card's right: held (or the name held), it picks the card up to drag.
  exerciseGrip: {
    width: 32,
    height: minTouchTarget,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Log a Past Workout's and Edit Workout's exercises, on a page whose widgets reach its edges:
  // the hairline from edge to edge, the exercise and its sets in the workout's gutter.
  pastExerciseGutter: {
    paddingHorizontal: WORKOUT_GUTTER,
  },
  // A section held for a drag: lifted onto the raised surface, its edge in the accent (set inline).
  cardDragged: {
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    paddingHorizontal: spacing.sm,
    borderWidth: 1.5,
    shadowColor: '#000',
    shadowOpacity: 0.35,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
  },
  // The exercise's actions, opened from its "more" glyph: a row of glyph-over-label targets.
  menuRow: {
    flexDirection: 'row',
    marginTop: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radii.md,
    backgroundColor: colors.surfaceLift,
  },
  menuAction: {
    flex: 1,
    minHeight: minTouchTarget,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  menuActionLabel: {
    ...typeScale.caption,
  },

  // The exercise's record and last time, each one quiet line over its sets: a muted label, the
  // figure in mono (the accent once today's beats it), and when.
  // What to aim for, on one line: the rep range and the PR (figures in mono, words quiet), and
  // History on the right.
  targetLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    marginTop: spacing.md,
    minHeight: 28,
  },
  targets: {
    flexDirection: 'row',
    alignItems: 'baseline',
    flexWrap: 'wrap',
    columnGap: spacing.sm,
    flexShrink: 1,
  },
  target: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: spacing.xs,
  },
  targetLabel: {
    ...typeScale.footnote,
    color: colors.textMuted,
  },
  targetValue: {
    ...typeScale.figureS,
    color: colors.textPrimary,
  },
  historyText: {
    ...typeScale.footnote,
    fontFamily: typeScale.label.fontFamily,
  },
  // Last time's top set, past the range: one line on what to do today.
  cueLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  cueText: {
    ...typeScale.subhead,
    fontFamily: typeScale.label.fontFamily,
    flex: 1,
  },

  // ---- Set rows --------------------------------------------------------------
  setHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: spacing.md,
    paddingBottom: spacing.xs,
  },
  setHeaderIndex: {
    width: SET_NUMBER_WIDTH,
    ...typeScale.caption,
    color: colors.textMuted,
  },
  setHeaderInput: {
    flex: 1,
    ...typeScale.caption,
    color: colors.textMuted,
    textAlign: 'center',
  },
  setHeaderComplete: {
    width: minTouchTarget,
  },
  // The live rows' lights, under no heading (a live set swipes away, so there's no remove).
  setHeaderLights: {
    width: SET_LIGHTS_WIDTH,
  },
  // Log a Past Workout's and Edit Workout's LAST column: what the set was last time, tapped to
  // copy it in (LastCell). A unilateral exercise's heading leaves room for its rows' L/R tag.
  setHeaderLast: {
    width: 64,
    ...typeScale.caption,
    color: colors.textMuted,
    textAlign: 'center',
  },
  setHeaderSide: {
    width: 24 + spacing.xs,
  },
  setLastCell: {
    width: 64,
    minHeight: minTouchTarget,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Last time's set, faint, as on an attempt card -- a tap copies it in.
  setLastText: {
    ...typeScale.figureS,
    color: colors.textMuted,
  },
  setLastNone: {
    ...typeScale.figureS,
    color: colors.textMuted,
  },
  setRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.xs,
  },
  setIndex: {
    width: SET_NUMBER_WIDTH,
    ...typeScale.figureM,
    color: colors.textSecondary,
  },
  // The number being logged is the hero of the row: a 48pt-tall attempt box (Meet Day: 6pt
  // corners, a hairline edge, the ground's fill) with a large mono readout.
  setInput: {
    flex: 1,
    marginHorizontal: spacing.xs,
    height: minTouchTarget + spacing.xs,
    borderRadius: radii.sm - 2,
    borderWidth: 1,
    borderColor: colors.hairlineStrong,
    backgroundColor: colors.background,
    color: colors.textPrimary,
    fontFamily: typeScale.figureL.fontFamily,
    fontSize: 20,
    textAlign: 'center',
  },
  // A set done: its boxes fill with the raised surface (Meet Day's attempt box, done).
  setInputDone: {
    backgroundColor: colors.surfaceRaised,
    borderColor: colors.hairline,
  },
  // A set's three lights, at the row's end: unlit until it's done -- a record's mark over them.
  setLights: {
    width: SET_LIGHTS_WIDTH,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  // A timed set's one time field, across both columns.
  setInputWide: {
    flex: 2,
  },
  // In the live workout, a timed set's second column is its timer: Start / Pause / Resume.
  setTimerButton: {
    flex: 1,
    marginHorizontal: spacing.xs,
    height: minTouchTarget + spacing.xs,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.hairlineStrong,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
  },
  setTimerLabel: {
    ...typeScale.label,
    color: colors.textSecondary,
  },
  // A bodyweight set's weight column: "BW", no field -- the exercise records reps only.
  setBodyweightCell: {
    flex: 1,
    marginHorizontal: spacing.xs,
    height: minTouchTarget + spacing.xs,
    alignItems: 'center',
    justifyContent: 'center',
  },
  setBodyweightText: {
    ...typeScale.label,
    color: colors.textMuted,
  },
  // A set ticked done where sets don't save as they're typed (Log a Past Workout, Edit Workout, a
  // group's editor): it fills exactly as a live set does once done -- the raised surface, today's
  // figure in ink (Meet Day), never an amber tint.
  setInputCompleted: {
    backgroundColor: colors.surfaceRaised,
    borderColor: colors.hairline,
  },
  setCompleteButton: {
    width: minTouchTarget,
    height: minTouchTarget,
    borderRadius: radii.pill,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // A set swiped away waits here with Undo (setRemovals.ts): one quiet line where its row was.
  undoLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: minTouchTarget,
    paddingLeft: spacing.xs,
    marginVertical: spacing.xs,
    borderRadius: radii.sm - 2,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.hairlineStrong,
  },
  undoText: {
    ...typeScale.subhead,
    color: colors.textSecondary,
  },
  undoButton: {
    minHeight: minTouchTarget,
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
  },
  undoButtonText: {
    ...typeScale.buttonLabel,
  },

  // A logical unilateral set: a Left and a Right row sharing one set number
  // and one complete button.
  unilateralSetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.xs,
    gap: spacing.xs,
  },
  unilateralSideRows: {
    flex: 1,
    gap: spacing.xs,
  },
  unilateralSideRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  // "L"/"R" -- each row's weight is that side's own, never a combined total.
  unilateralSideLabel: {
    width: 24,
    textAlign: 'center',
    ...typeScale.label,
    color: colors.textSecondary,
  },
  addSet: {
    marginTop: spacing.sm,
  },
  // Add Set and Drop Set side by side, sharing the row.
  addSetRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  addSetButton: {
    flex: 1,
  },

  // ---- Progression (workouts/progression.ts) ---------------------------------
  // Quiet text, never a card or a badge: the one accent is the small glyph.
  sessionCue: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  sessionCueText: {
    ...typeScale.subhead,
    color: colors.textSecondary,
    flex: 1,
  },

  // ---- Add Exercise picker ---------------------------------------------------
  pickerBody: {
    flex: 1,
    paddingHorizontal: spacing.xxl,
  },
  pickerBrowser: {
    flex: 1,
  },
  // Add Exercise's Last Time / All Exercises, under its header.
  pickerTabs: {
    paddingHorizontal: spacing.xxl,
    paddingBottom: spacing.sm,
  },
  // Last Time's two cards, scrolling together, with room under the last.
  previousContent: {
    paddingBottom: spacing.xxl,
  },
  // A tab not chosen: kept mounted, out of sight.
  hidden: {
    display: 'none',
  },
});
