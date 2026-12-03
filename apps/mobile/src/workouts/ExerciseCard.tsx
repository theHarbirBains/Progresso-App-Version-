import { Feather } from '@expo/vector-icons';
import { memo, useCallback, useRef, useState } from 'react';
import { TouchableOpacity, View } from 'react-native';
import { SecondaryButton } from '../design/Button';
import { haptic } from '../design/haptics';
import { RiseIn } from '../design/RiseIn';
import { foldSmoothly } from '../design/smoothLayout';
import { Text } from '../design/Text';
import { colors } from '../design/theme';
import { ExercisePhoto } from '../exercises/ExercisePhoto';
import { useBuiltinExtras } from '../exercises/builtinExtras';
import { HowToPill } from '../exercises/HowToPill';
import { changeOwnPhoto } from '../exercises/ownPhotoActions';
import { canKeepOwnPhotos, useOwnPhoto } from '../exercises/ownPhotos';
import { machineLine } from '../exercises/machineDetails';
import type { LoadType, Pulley, PulleyPosition } from '../exercises/machineLoad';
import type { MeasurementType, MovementType } from '../exercises/movementTypes';
import { MUSCLE_GROUP_LABELS, type MuscleGroup } from '../exercises/muscleGroups';
import { useReduceMotionPreference } from '../navigation/navigationTransitions';
import { liveWorkoutStyles as styles } from '../screens/liveWorkoutStyles';
import { rowsRemovedWith, setLabels } from './dropSets';
import {
  lastTimeValue,
  pairWithLastTime,
  previousPairs,
  previousSets,
  type LastTimeValue,
  type PreviousSession,
} from './lastTimePairing';
import type { AllTimeBest, RecordMark } from './progression';
import { PER_SIDE_NOTE, SetColumnHeader } from './SetColumnHeader';
import { SetRow } from './SetRow';
import { useUndoableRemoval, type RemoveSetNow } from './setRemovals';
import { formatSetValues } from './setValues';
import { UnilateralSetRow, type UnilateralSideInput } from './UnilateralSetRow';
import { DragHold } from './DragHold';
import { sameHandle, type DragHandle } from './useDragReorder';
import { WarmupHint } from './WarmupHint';
import { formatShortDate } from './workoutFormat';

const PHOTO_SIZE = 48;

/** One set from the user's last completed session with this exercise --
 * already fully formatted by the caller (ActiveWorkoutScreen), which knows
 * the weight unit; this component stays presentation-only. */
export interface PreviousSessionSet {
  setNumber: number;
  weightDisplay: string;
  unit: 'kg' | 'lb';
  reps: number;
  /** A timed exercise's set, as shown ("1:30"); null for every other set. */
  durationDisplay?: string | null;
  /** Only present for a unilateral exercise's set -- shown as a small "L"/"R" tag so two same-numbered-look rows aren't ambiguous. */
  side: 'left' | 'right' | null;
}

export interface PreviousSessionDisplay {
  dateDisplay: string;
  /** That session's top set, as shown ("72.5 lb × 7"); null when it has none to show. */
  topSetDisplay?: string | null;
  /** Which of `sets` (by setNumber) was the top set. */
  topSetNumber?: number | null;
  sets: PreviousSessionSet[];
}

export interface ExerciseCardSet {
  id: string;
  setIndex: number;
  weight: string;
  reps: string;
  /** A timed set's duration as typed. */
  duration?: string;
  completed: boolean;
  canComplete: boolean;
  /** Marked a warm-up (shown as W). */
  isWarmup?: boolean;
  /** A drop set: shown under the set above it, with no number of its own. */
  isDrop?: boolean;
}

export interface UnilateralExerciseCardSet {
  setIndex: number;
  /** Marked a warm-up (both sides together, shown as W). */
  isWarmup?: boolean;
  /** A drop set (both sides): shown under the set above it. */
  isDrop?: boolean;
  /** Same shape/validity semantics as ExerciseCardSet -- computed by the
   * caller (ActiveWorkoutScreen's isValidDraft), never re-derived here from
   * raw weight/reps strings. */
  left: UnilateralSideInput & { completed: boolean; canComplete: boolean };
  right: UnilateralSideInput & { completed: boolean; canComplete: boolean };
}

interface Props {
  exerciseName: string;
  /** The exercise itself: a built-in shows its illustrated instructor, opening how to do it. */
  exerciseId?: string;
  muscleGroup: MuscleGroup;
  movementType: MovementType;
  /** What the exercise is logged as: weight and reps, reps only, or a time. Defaults to weight and reps. */
  measurementType?: MeasurementType;
  /** The exercise's machine photo, when it has one: beside its name, opening full size on a tap. */
  photoUrl?: string | null;
  /** Its gym, handle, loading and pulley, when it has them: after its muscle, as in the
   * Exercise Library. */
  gym?: string | null;
  grip?: string | null;
  attachment?: string | null;
  loadType?: LoadType | null;
  pulleyPosition?: PulleyPosition | null;
  pulley?: Pulley | null;
  /** The unit the all-time best is shown in. */
  weightUnit?: 'kg' | 'lb';
  /** Every set from the user's last completed session with this exercise
   * (never today's own in-progress sets) -- null/omitted when there's no
   * prior session yet, in which case Last Time is omitted entirely. */
  previousSession?: PreviousSessionDisplay | null;
  /**
   * Last time's sets as logged (the session before today's), each shown faint beside today's
   * matching set -- the k-th working set beside last time's k-th -- and copied in on a tap.
   * Null/omitted with nothing before: no Last column. Compared by reference (it's the screen's
   * own state, unchanged while the workout goes).
   */
  lastTime?: PreviousSession | null;
  /** Opens this exercise's full history (Progress > Exercise Detail). Only
   * rendered when a previous session exists to link out from. */
  onViewHistory?: () => void;
  /** The best set ever, within the person's rep range (progression.ts's allTimeBest). */
  allTimeBest?: AllTimeBest | null;
  /** What to aim for today, from the last session (workouts/progression.ts), under Last Time. */
  /** On a set of Last Time's that reached the top of the range: what to do today ("Hit 10! Go up to 77.5 lb today."), by its setNumber. */
  lastTimeFlags?: Record<number, string> | null;
  /** Said once today's own top set reaches the top of the range, under today's sets. */
  sessionCue?: string | null;
  /** Today's sets that are records as they're logged (progression.ts's liveRecordMarks), by set id. */
  recordMarks?: Record<string, RecordMark> | null;
  /** Only for an exercise with a rep range of its own ("Own range 3–5"); the person's own range is shown once, at the top of the workout. */
  ownRangeText?: string | null;
  /** Opens this exercise's own range and weight step, from its menu. Must be stable (see arePropsEqual). */
  onEditProgression?: () => void;
  /** Used when movementType is 'bilateral' -- one row per set, unchanged from before unilateral support existed. */
  sets: ExerciseCardSet[];
  /** Used when movementType is 'unilateral' -- one row per LOGICAL set (both sides), never a separate exercise per side. */
  unilateralSets: UnilateralExerciseCardSet[];
  onChangeWeight: (setId: string, text: string) => void;
  onChangeReps: (setId: string, text: string) => void;
  onChangeDuration?: (setId: string, text: string) => void;
  /** `timed`: the time a set's timer stopped at, by set id, when its check finished it. */
  /** Omitted where sets save as they're typed (the live workouts): then a set has no check. */
  onToggleComplete?: (setId: string, timed?: Record<string, string>) => void;
  /** Gives a timed exercise's sets a timer -- the live workout only (workouts/setTimers.ts). */
  setTimers?: boolean;
  /** Only used for a unilateral exercise -- completes/uncompletes both sides of one logical set together, since a unilateral set is one unit, not two independent ones. */
  onAddSet: () => void;
  /**
   * Removes a set now -- a working set with the drops under it, a unilateral set's two sides --
   * resolving the ids removed. A set swiped away waits with Undo first (setRemovals.ts), so this
   * is only called once it's really going. Omitted where removing a set mid-workout isn't offered.
   */
  onRemoveSet?: RemoveSetNow;
  /**
   * Marks or unmarks a set as a warm-up by tapping its number (a unilateral set's left side id
   * stands for both). Omitted where warm-ups aren't offered.
   */
  onToggleWarmup?: (setId: string) => void;
  /** Shows the one-time tip on how to mark a warm-up (the live workout's first exercise). */
  warmupHint?: { onDismiss: () => void } | null;
  /**
   * Adds a drop set under the last set filled in (a weighted exercise's, once one is). Omitted
   * where drop sets aren't offered.
   */
  onAddDropSet?: () => void;
  onRemoveExercise: () => void;
  /** Up and Down in its menu -- a group workout's; the live workout drags instead (`reorder`). */
  onMoveUp?: () => void;
  onMoveDown?: () => void;
  /**
   * Drag to reorder (useDragReorder): the grip at its right, or its name, held picks it up, and
   * while one is dragged every card shrinks to its row. Left out where the order isn't changed by
   * hand -- a guided split day (its plan's order) or a group workout.
   */
  reorder?: DragHandle;
  accentColor: string;
  onAccentColor: string;
  testID?: string;
}

/** One action in an exercise's menu: a glyph over a short label, a 44pt target. */
function MenuAction({
  testID,
  icon,
  label,
  accessibilityLabel,
  onPress,
  destructive,
}: {
  testID?: string;
  icon: keyof typeof Feather.glyphMap;
  label: string;
  accessibilityLabel: string;
  onPress: () => void;
  destructive?: boolean;
}) {
  const color = destructive ? colors.destructive : colors.textSecondary;
  return (
    <TouchableOpacity
      testID={testID}
      style={styles.menuAction}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
    >
      <Feather name={icon} size={18} color={color} />
      <Text style={[styles.menuActionLabel, { color }]}>{label}</Text>
    </TouchableOpacity>
  );
}

/** Where a set swiped away was, while it waits: what went, and Undo. */
function UndoLine({
  label,
  onUndo,
  accentColor,
  testID,
}: {
  label: string;
  onUndo: () => void;
  accentColor: string;
  testID?: string;
}) {
  return (
    <View testID={testID} style={styles.undoLine}>
      <Text style={styles.undoText}>{label}</Text>
      <TouchableOpacity
        testID={testID ? `${testID}-undo` : undefined}
        style={styles.undoButton}
        onPress={onUndo}
        accessibilityRole="button"
        accessibilityLabel={`Undo, ${label}`}
      >
        <Text style={[styles.undoButtonText, { color: accentColor }]}>Undo</Text>
      </TouchableOpacity>
    </View>
  );
}

// One exercise in the live workout (Meet Day: a section on a hairline, never a card of its own):
// - its photo (tap for full size) or initial, name, muscle group, and -- only when it has one --
//   its own rep range; a "more" glyph opens a row of actions inside it (Rep Range, Remove -- and
//   Up and Down in a group workout), so nothing opens over the workout; and a grip at its right
//   that, held (or the name held), shrinks every exercise to its row to drag it
//   (`reorder`, useDragReorder);
// - its record, All-Time Best (the best set ever within the rep range, with its date, or
//   "Today" in the accent once today's beats it), as one line;
// - Last time's date, with View History, and -- when a set of last time's reached the top of the
//   range -- what to do about it today ("Hit 10! Go up in weight today."), as one line;
// - today's sets to log, as rows that never move: each with last time's matching set faint
//   beside it (Harbir's pick: inside each set, the Last Time carousel gone), a tap copying it in,
//   and its three lights -- each swiped left to remove it, Undo waiting where it was for a moment
//   (VoiceOver: Remove on its lights); then Add Set.
function ExerciseCardComponent({
  exerciseName,
  exerciseId,
  muscleGroup,
  movementType,
  measurementType = 'weight_reps',
  photoUrl = null,
  gym = null,
  grip = null,
  attachment = null,
  loadType = null,
  pulleyPosition = null,
  pulley = null,
  weightUnit = 'lb',
  previousSession = null,
  lastTime = null,
  onViewHistory,
  allTimeBest = null,
  lastTimeFlags = null,
  sessionCue = null,
  recordMarks = null,
  ownRangeText = null,
  onEditProgression,
  sets,
  unilateralSets,
  onChangeWeight,
  onChangeReps,
  onChangeDuration,
  onToggleComplete,
  setTimers = false,
  onAddSet,
  onRemoveSet,
  onToggleWarmup,
  warmupHint,
  onAddDropSet,
  onRemoveExercise,
  onMoveUp,
  onMoveDown,
  reorder,
  accentColor,
  onAccentColor,
  testID,
}: Props) {
  const [menuOpen, setMenuOpen] = useState(false);
  // Shrunk to its row while a card is dragged: its header stays (so the touch does), the rest goes.
  const compact = reorder?.compact ?? false;
  // A built-in takes a photo of the person's own machine, shown in place of its drawing.
  const builtin = !!useBuiltinExtras(exerciseId);
  const ownPhoto = useOwnPhoto(builtin ? exerciseId : null);
  const isUnilateral = movementType === 'unilateral';
  const hasRows = isUnilateral ? unilateralSets.length > 0 : sets.length > 0;
  const id = (suffix: string) => (testID ? `${testID}-${suffix}` : undefined);
  // Last time, each set beside today's matching one (Log a Past Workout's own pairing): the k-th
  // working set beside last time's k-th, a warm-up or a drop none.
  const showLast = (lastTime?.sets.length ?? 0) > 0;
  const lastRows: (LastTimeValue | null)[] =
    showLast && !isUnilateral
      ? pairWithLastTime(sets, previousSets(lastTime!)).map((set) =>
          set ? lastTimeValue(set, measurementType, weightUnit) : null,
        )
      : [];
  const lastPairs =
    showLast && isUnilateral
      ? pairWithLastTime(unilateralSets, previousPairs(lastTime!)).map((pair) =>
          pair
            ? {
                left: lastTimeValue(pair.left, measurementType, weightUnit),
                right: lastTimeValue(pair.right, measurementType, weightUnit),
              }
            : null,
        )
      : [];
  const lastDate =
    previousSession?.dateDisplay ?? (lastTime ? formatShortDate(lastTime.performedAt) : null);
  // What to do today, from the first of last time's sets that reached the top of the range.
  const cue = lastTimeFlags ? (Object.values(lastTimeFlags)[0] ?? null) : null;
  // A tap on last time's set copies it into today's -- typed in, as if by hand.
  const copyLast = (setId: string, values: LastTimeValue['values']) => {
    if (values.weight !== undefined) onChangeWeight(setId, values.weight);
    if (values.reps !== undefined) onChangeReps(setId, values.reps);
    if (values.duration !== undefined) onChangeDuration?.(setId, values.duration);
  };
  // Working sets numbered by position, so removing one never leaves a gap (1, 3); a drop set sits
  // under the set it drops from, with that set's number and none of its own.
  const labels = setLabels(isUnilateral ? unilateralSets : sets);
  // A drop needs a weighted set filled in to drop from -- a warm-up isn't one.
  const canDrop =
    measurementType === 'weight_reps' &&
    (isUnilateral
      ? unilateralSets.some(
          (set) =>
            !set.isWarmup &&
            (set.left.completed || set.left.canComplete) &&
            (set.right.completed || set.right.canComplete),
        )
      : sets.some((set) => !set.isWarmup && (set.completed || set.canComplete)));
  const showDrop = onAddDropSet !== undefined && canDrop;

  function fromMenu(action: () => void) {
    return () => {
      setMenuOpen(false);
      action();
    };
  }

  const setCount = isUnilateral ? unilateralSets.length : sets.length;

  // A set swiped away: hidden (with the drops under it) behind Undo for a moment, then removed.
  const reduceMotion = useReduceMotionPreference();
  const removal = useUndoableRemoval(onRemoveSet);
  const { hold, undo } = removal;
  const rowKeys = isUnilateral
    ? unilateralSets.map((set) => ({ key: set.left.id, isDrop: set.isDrop }))
    : sets.map((set) => ({ key: set.id, isDrop: set.isDrop }));
  const latest = useRef({ rowKeys, labels, reduceMotion });
  latest.current = { rowKeys, labels, reduceMotion };
  // Stable, so the rows' memo still skips the ones that didn't change.
  const startRemoval = useCallback(
    (setId: string) => {
      const now = latest.current;
      const position = now.rowKeys.findIndex((row) => row.key === setId);
      if (position < 0) return;
      const going = rowsRemovedWith(now.rowKeys, position);
      const label = now.labels[position];
      foldSmoothly(now.reduceMotion);
      hold({
        key: setId,
        hidden: going.map((row) => row.key),
        label: label.drop
          ? 'Drop set removed'
          : going.length > 1
            ? `Set ${label.number} and its drop sets removed`
            : `Set ${label.number} removed`,
      });
    },
    [hold],
  );
  const undoRemoval = () => {
    foldSmoothly(reduceMotion);
    haptic('selection');
    undo();
  };
  const removeRow = onRemoveSet ? startRemoval : undefined;
  // A row waiting on its Undo: the one swiped away shows Undo in its place, the drops with it
  // nothing (false); a row that isn't waiting, undefined -- it shows as itself.
  const waitingRow = (key: string) => {
    const waiting = removal.waiting;
    if (!waiting?.hidden.includes(key)) return undefined;
    return waiting.key === key && !waiting.going ? (
      <UndoLine
        key={`undo-${key}`}
        testID={id('removed')}
        label={waiting.label}
        onUndo={undoRemoval}
        accentColor={accentColor}
      />
    ) : (
      false
    );
  };

  return (
    <View
      testID={testID}
      style={[
        styles.exerciseSection,
        reorder?.dragged ? [styles.cardDragged, { borderColor: accentColor }] : null,
      ]}
    >
      <View style={styles.exerciseHeader}>
        <ExercisePhoto
          testID={id('photo')}
          uri={photoUrl}
          name={exerciseName}
          size={PHOTO_SIZE}
          exerciseId={exerciseId}
        />
        {/* Held, the name picks the card up too (`reorder`). */}
        <DragHold hold={reorder?.hold} testID={id('title')}>
          <View testID={id('title')} style={styles.exerciseTitleBlock}>
            <Text style={styles.exerciseName}>{exerciseName}</Text>
            <Text testID={id('muscle-group')} style={styles.exerciseMuscle}>
              {machineLine(
                { gym, grip, attachment, loadType, pulleyPosition, pulley },
                MUSCLE_GROUP_LABELS[muscleGroup],
              )}
              {compact ? ` · ${setCount} ${setCount === 1 ? 'set' : 'sets'}` : ''}
            </Text>
            {compact ? null : (
              <>
                {/* A built-in's guide -- how it's done, its technique and setup -- one tap away. */}
                <HowToPill
                  testID={id('how-to')}
                  exerciseId={exerciseId}
                  name={exerciseName}
                  accentColor={accentColor}
                />
                {ownRangeText ? (
                  <Text testID={id('own-range')} style={[styles.ownRange, { color: accentColor }]}>
                    {ownRangeText}
                  </Text>
                ) : null}
                {isUnilateral ? (
                  <Text testID={id('per-side-note')} style={styles.perSideNote}>
                    {PER_SIDE_NOTE[measurementType]}
                  </Text>
                ) : null}
              </>
            )}
          </View>
        </DragHold>
        {compact ? null : (
          <TouchableOpacity
            testID={id('menu')}
            style={styles.exerciseAction}
            onPress={() => setMenuOpen((open) => !open)}
            accessibilityRole="button"
            accessibilityLabel={`${exerciseName} options`}
            accessibilityState={{ expanded: menuOpen }}
          >
            <Feather
              name={menuOpen ? 'x' : 'more-horizontal'}
              size={18}
              color={colors.textSecondary}
            />
          </TouchableOpacity>
        )}
        {reorder ? (
          <DragHold hold={reorder.hold} testID={id('grip')}>
            <View
              testID={id('grip')}
              style={styles.exerciseGrip}
              accessible
              accessibilityLabel={`Move ${exerciseName}`}
              accessibilityHint="Hold and drag to move it"
              accessibilityActions={reorder.accessibilityActions}
              onAccessibilityAction={reorder.onAccessibilityAction}
            >
              <Feather
                name="menu"
                size={18}
                color={reorder.dragged ? accentColor : colors.textMuted}
              />
            </View>
          </DragHold>
        ) : null}
      </View>

      {compact ? null : (
        <>
          {menuOpen ? (
            <RiseIn>
              <View testID={id('actions')} style={styles.menuRow}>
                {onMoveUp ? (
                  <MenuAction
                    testID={id('move-up')}
                    icon="chevron-up"
                    label="Up"
                    accessibilityLabel="Move exercise up"
                    onPress={fromMenu(onMoveUp)}
                  />
                ) : null}
                {onMoveDown ? (
                  <MenuAction
                    testID={id('move-down')}
                    icon="chevron-down"
                    label="Down"
                    accessibilityLabel="Move exercise down"
                    onPress={fromMenu(onMoveDown)}
                  />
                ) : null}
                {onEditProgression ? (
                  <MenuAction
                    testID={id('range')}
                    icon="sliders"
                    label="Rep Range"
                    accessibilityLabel={`Change the rep range for ${exerciseName}`}
                    onPress={fromMenu(onEditProgression)}
                  />
                ) : null}
                {builtin && exerciseId && canKeepOwnPhotos() ? (
                  <MenuAction
                    testID={id('photo')}
                    icon="camera"
                    label={ownPhoto ? 'Photo' : 'Add Photo'}
                    accessibilityLabel={
                      ownPhoto
                        ? `Change your machine photo for ${exerciseName}`
                        : `Add a photo of your machine for ${exerciseName}`
                    }
                    onPress={fromMenu(() => changeOwnPhoto({ exerciseId, hasPhoto: !!ownPhoto }))}
                  />
                ) : null}
                <MenuAction
                  testID={id('remove')}
                  icon="trash-2"
                  label="Remove"
                  accessibilityLabel="Remove exercise"
                  onPress={fromMenu(onRemoveExercise)}
                  destructive
                />
              </View>
            </RiseIn>
          ) : null}

          {allTimeBest ? (
            <View
              testID={id('best')}
              style={styles.bestLine}
              accessible
              accessibilityLabel={`All-Time Best: ${formatSetValues(allTimeBest, weightUnit)}, ${
                allTimeBest.achievedAt ? formatShortDate(allTimeBest.achievedAt) : 'Today'
              }`}
            >
              <Text style={styles.lineLabel}>All-time best</Text>
              <Text
                style={[styles.bestValue, allTimeBest.achievedAt ? null : { color: accentColor }]}
              >
                {formatSetValues(allTimeBest, weightUnit)}
              </Text>
              <Text style={styles.lineLabel}>
                {allTimeBest.achievedAt ? formatShortDate(allTimeBest.achievedAt) : 'Today'}
              </Text>
            </View>
          ) : null}

          {showLast ? (
            <View testID={id('previous-session')} style={styles.lastLine}>
              <Text style={styles.lineLabel}>Last time · {lastDate}</Text>
              {onViewHistory ? (
                <TouchableOpacity
                  testID={id('view-history')}
                  onPress={onViewHistory}
                  accessibilityRole="button"
                  accessibilityLabel="View History"
                  hitSlop={{ top: 12, bottom: 12, left: 12, right: 0 }}
                >
                  <View style={styles.viewHistory}>
                    <Text style={[styles.viewHistoryText, { color: accentColor }]}>
                      View History
                    </Text>
                    <Feather name="chevron-right" size={14} color={accentColor} />
                  </View>
                </TouchableOpacity>
              ) : null}
            </View>
          ) : null}

          {cue ? (
            <View
              testID={id('progression-cue')}
              style={styles.cueLine}
              accessible
              accessibilityLabel={cue}
            >
              <Feather name="arrow-up-circle" size={16} color={accentColor} />
              <Text style={[styles.cueText, { color: accentColor }]}>{cue}</Text>
            </View>
          ) : null}

          <View>
            {warmupHint && onToggleWarmup && hasRows ? (
              <WarmupHint
                testID={id('warmup-hint')}
                accentColor={accentColor}
                onDismiss={warmupHint.onDismiss}
              />
            ) : null}
            {hasRows ? (
              <SetColumnHeader
                measurementType={measurementType}
                last={showLast}
                unilateral={isUnilateral}
                lights
              />
            ) : null}

            {isUnilateral
              ? unilateralSets.map(
                  (set, position) =>
                    waitingRow(set.left.id) ?? (
                      <UnilateralSetRow
                        // Keyed by the set, not its place: a drop set slotted in moves the places after it.
                        key={set.left.id}
                        testID={id(`set-${set.setIndex}`)}
                        setIndex={labels[position].number}
                        drop={labels[position].drop}
                        left={set.left}
                        right={set.right}
                        completed={set.left.completed && set.right.completed}
                        canComplete={set.left.canComplete && set.right.canComplete}
                        measurementType={measurementType}
                        onChangeWeight={onChangeWeight}
                        onChangeReps={onChangeReps}
                        onChangeDuration={onChangeDuration}
                        onToggleComplete={onToggleComplete}
                        onRemove={removeRow}
                        showLast={showLast}
                        lastLeft={lastPairs[position]?.left ?? null}
                        lastRight={lastPairs[position]?.right ?? null}
                        onCopyLast={copyLast}
                        record={recordMarks?.[set.left.id] ?? recordMarks?.[set.right.id] ?? null}
                        warmup={set.isWarmup}
                        // A drop set is part of the set above it, never a warm-up.
                        onToggleWarmup={set.isDrop ? undefined : onToggleWarmup}
                        timer={setTimers}
                        accentColor={accentColor}
                        onAccentColor={onAccentColor}
                      />
                    ),
                )
              : sets.map(
                  (set, position) =>
                    waitingRow(set.id) ?? (
                      <SetRow
                        key={set.id}
                        testID={id(`set-${set.id}`)}
                        setIndex={labels[position].number}
                        drop={labels[position].drop}
                        weight={set.weight}
                        reps={set.reps}
                        duration={set.duration ?? ''}
                        measurementType={measurementType}
                        completed={set.completed}
                        canComplete={set.canComplete}
                        setId={set.id}
                        onChangeWeight={onChangeWeight}
                        onChangeReps={onChangeReps}
                        onChangeDuration={onChangeDuration}
                        onToggleComplete={onToggleComplete}
                        onRemove={removeRow}
                        showLast={showLast}
                        last={lastRows[position] ?? null}
                        onCopyLast={copyLast}
                        record={recordMarks?.[set.id] ?? null}
                        warmup={set.isWarmup}
                        onToggleWarmup={set.isDrop ? undefined : onToggleWarmup}
                        timer={setTimers}
                        accentColor={accentColor}
                        onAccentColor={onAccentColor}
                      />
                    ),
                )}

            {sessionCue ? (
              <View
                testID={id('session-cue')}
                style={styles.sessionCue}
                accessible
                accessibilityLabel={sessionCue}
              >
                <Feather name="check-circle" size={16} color={accentColor} />
                <Text style={styles.sessionCueText}>{sessionCue}</Text>
              </View>
            ) : null}

            <View style={[styles.addSet, showDrop ? styles.addSetRow : null]}>
              <View style={showDrop ? styles.addSetButton : undefined}>
                <SecondaryButton
                  testID={id('add-set')}
                  size="md"
                  label="+ Add Set"
                  accessibilityLabel="Add Set"
                  onPress={onAddSet}
                />
              </View>
              {showDrop ? (
                <View style={styles.addSetButton}>
                  <SecondaryButton
                    testID={id('add-drop-set')}
                    size="md"
                    icon="corner-down-right"
                    label="Drop Set"
                    accessibilityLabel="Add a drop set under the last set"
                    onPress={onAddDropSet}
                  />
                </View>
              ) : null}
            </View>
          </View>
        </>
      )}
    </View>
  );
}

function arraysEqual<T>(a: T[], b: T[], elementEqual: (x: T, y: T) => boolean): boolean {
  if (a === b) return true;
  if (a.length !== b.length) return false;
  return a.every((item, i) => elementEqual(item, b[i]));
}

function setsEqual(a: ExerciseCardSet[], b: ExerciseCardSet[]): boolean {
  return arraysEqual(
    a,
    b,
    (set, other) =>
      set.id === other.id &&
      set.setIndex === other.setIndex &&
      set.weight === other.weight &&
      set.reps === other.reps &&
      set.duration === other.duration &&
      set.completed === other.completed &&
      set.canComplete === other.canComplete &&
      (set.isWarmup ?? false) === (other.isWarmup ?? false) &&
      (set.isDrop ?? false) === (other.isDrop ?? false),
  );
}

function unilateralSideEqual(
  a: UnilateralExerciseCardSet['left'],
  b: UnilateralExerciseCardSet['left'],
): boolean {
  return (
    a.weight === b.weight &&
    a.reps === b.reps &&
    a.duration === b.duration &&
    a.completed === b.completed &&
    a.canComplete === b.canComplete
  );
}

function unilateralSetsEqual(
  a: UnilateralExerciseCardSet[],
  b: UnilateralExerciseCardSet[],
): boolean {
  return arraysEqual(
    a,
    b,
    (set, other) =>
      set.setIndex === other.setIndex &&
      (set.isWarmup ?? false) === (other.isWarmup ?? false) &&
      (set.isDrop ?? false) === (other.isDrop ?? false) &&
      unilateralSideEqual(set.left, other.left) &&
      unilateralSideEqual(set.right, other.right),
  );
}

function previousSessionEqual(
  a: PreviousSessionDisplay | null | undefined,
  b: PreviousSessionDisplay | null | undefined,
): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  if (
    a.dateDisplay !== b.dateDisplay ||
    (a.topSetDisplay ?? null) !== (b.topSetDisplay ?? null) ||
    (a.topSetNumber ?? null) !== (b.topSetNumber ?? null)
  ) {
    return false;
  }
  return arraysEqual(
    a.sets,
    b.sets,
    (set, other) =>
      set.setNumber === other.setNumber &&
      set.weightDisplay === other.weightDisplay &&
      set.unit === other.unit &&
      set.reps === other.reps &&
      set.durationDisplay === other.durationDisplay &&
      set.side === other.side,
  );
}

function flagsEqual(a: Record<number, string> | null, b: Record<number, string> | null): boolean {
  if (a === b) return true;
  const aKeys = Object.keys(a ?? {});
  if (aKeys.length !== Object.keys(b ?? {}).length) return false;
  return aKeys.every((key) => a?.[Number(key)] === b?.[Number(key)]);
}

function marksEqual(
  a: Record<string, RecordMark> | null,
  b: Record<string, RecordMark> | null,
): boolean {
  if (a === b) return true;
  const aKeys = Object.keys(a ?? {});
  if (aKeys.length !== Object.keys(b ?? {}).length) return false;
  return aKeys.every((key) => a?.[key] === b?.[key]);
}

function allTimeBestEqual(a: AllTimeBest | null, b: AllTimeBest | null): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return (
    a.measurementType === b.measurementType &&
    a.weightKg === b.weightKg &&
    a.reps === b.reps &&
    a.durationSeconds === b.durationSeconds &&
    a.achievedAt === b.achievedAt
  );
}

// ActiveWorkoutScreen rebuilds `sets`/`unilateralSets`/`previousSession`/`allTimeBest` as
// fresh array/object literals on every render (they're derived from a single flat setInputs
// map covering every exercise in the workout), so a default reference-equality memo would
// never actually skip a re-render -- typing into one exercise's set would still re-render
// every OTHER exercise's widget too. This comparator checks those props by value instead. The
// set-mutation callbacks (onChangeWeight, onToggleComplete, onAddSet, ...) are deliberately
// not compared: each is either a pure functional state update (reads no stale closure state)
// or closes over this exercise/set, which the value checks above already confirm is unchanged
// -- so an old closure reference behaves identically to a new one. onMoveUp/onMoveDown are the
// one exception (see ActiveWorkoutScreen's own comment on why they're kept genuinely stable
// per position) and ARE compared, as is onEditProgression. Exported so its exact equality
// semantics -- the actual mechanism behind ExerciseCard's re-render fix -- can be unit tested
// directly and deterministically.
export function arePropsEqual(prev: Props, next: Props): boolean {
  return (
    prev.exerciseName === next.exerciseName &&
    prev.exerciseId === next.exerciseId &&
    prev.muscleGroup === next.muscleGroup &&
    prev.movementType === next.movementType &&
    prev.measurementType === next.measurementType &&
    Boolean(prev.setTimers) === Boolean(next.setTimers) &&
    (prev.photoUrl ?? null) === (next.photoUrl ?? null) &&
    (prev.gym ?? null) === (next.gym ?? null) &&
    (prev.grip ?? null) === (next.grip ?? null) &&
    (prev.attachment ?? null) === (next.attachment ?? null) &&
    (prev.loadType ?? null) === (next.loadType ?? null) &&
    (prev.pulleyPosition ?? null) === (next.pulleyPosition ?? null) &&
    (prev.pulley ?? null) === (next.pulley ?? null) &&
    prev.weightUnit === next.weightUnit &&
    prev.accentColor === next.accentColor &&
    prev.onAccentColor === next.onAccentColor &&
    prev.testID === next.testID &&
    prev.onMoveUp === next.onMoveUp &&
    prev.onMoveDown === next.onMoveDown &&
    sameHandle(prev.reorder, next.reorder) &&
    (prev.onViewHistory === undefined) === (next.onViewHistory === undefined) &&
    allTimeBestEqual(prev.allTimeBest ?? null, next.allTimeBest ?? null) &&
    (prev.sessionCue ?? null) === (next.sessionCue ?? null) &&
    (prev.ownRangeText ?? null) === (next.ownRangeText ?? null) &&
    prev.onEditProgression === next.onEditProgression &&
    (prev.onToggleWarmup === undefined) === (next.onToggleWarmup === undefined) &&
    (prev.warmupHint == null) === (next.warmupHint == null) &&
    (prev.onAddDropSet === undefined) === (next.onAddDropSet === undefined) &&
    flagsEqual(prev.lastTimeFlags ?? null, next.lastTimeFlags ?? null) &&
    marksEqual(prev.recordMarks ?? null, next.recordMarks ?? null) &&
    previousSessionEqual(prev.previousSession, next.previousSession) &&
    (prev.lastTime ?? null) === (next.lastTime ?? null) &&
    setsEqual(prev.sets, next.sets) &&
    unilateralSetsEqual(prev.unilateralSets, next.unilateralSets)
  );
}

export const ExerciseCard = memo(ExerciseCardComponent, arePropsEqual);
