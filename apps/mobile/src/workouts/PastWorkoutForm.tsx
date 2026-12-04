import { Feather } from '@expo/vector-icons';
import { useState } from 'react';
import { ActivityIndicator, TouchableOpacity, View } from 'react-native';
import { CardioSection } from '../cardio/CardioSection';
import { CardioSheet } from '../cardio/CardioSheet';
import { useRecentCardio } from '../cardio/useRecentCardio';
import { Badge } from '../design/Badge';
import { BottomSheet } from '../design/BottomSheet';
import { SecondaryButton } from '../design/Button';
import { toLocalDateKey } from '../design/calendarGrid';
import { Card } from '../design/Card';
import { ListRow } from '../design/ListRow';
import { MonthCalendar } from '../design/MonthCalendar';
import { SectionHeader } from '../design/SectionHeader';
import { SegmentedControl } from '../design/SegmentedControl';
import { Text } from '../design/Text';
import { TextInput } from '../design/TextInput';
import { colors } from '../design/theme';
import { MUSCLE_GROUP_LABELS } from '../exercises/muscleGroups';
import { liveWorkoutStyles } from '../screens/liveWorkoutStyles';
import { logPastWorkoutStyles as styles } from '../screens/logPastWorkoutStyles';
import { AddExerciseButton } from './AddExerciseButton';
import { setLabels } from './dropSets';
import { CreateCustomExerciseButton } from './CreateCustomExerciseButton';
import { DurationInput } from './DurationInput';
import { musclesLabel } from './nextWorkout';
import {
  lastTimeValue,
  pairWithLastTime,
  previousPairs,
  previousSets,
  type PreviousSession,
} from './pastLastTime';
import { PastSetRow } from './PastSetRow';
import { PastUnilateralSetRow } from './PastUnilateralSetRow';
import type {
  PastDraftCardio,
  PastDraftExercise,
  PastDraftSet,
  PastSetField,
  PastWorkoutDate,
  PastWorkoutDraft,
} from './pastWorkoutDraft';
import { PER_SIDE_NOTE, SetColumnHeader } from './SetColumnHeader';
import { groupUnilateralSets, isValidDraft } from './setInputDrafts';
import type { LogSplitDays } from './useLogSplitDays';
import { DragHold } from './DragHold';
import type { DragHandle } from './useDragReorder';
import type { SetRecord } from './workoutQueries';
import { formatCardDate, formatShortDate } from './workoutFormat';
import type { WorkoutSplitDay } from './workoutSplitQueries';

// The parts Log a Past Workout and Edit Workout share. Each takes the page's
// testID prefix ("log-past-workout", "edit-workout"), so its parts keep their
// own page's names.

// The date picker has nothing to mark -- there's no per-day dot/meaning
// here the way Workout History's own calendar has completed-workout dots.
const NO_MARKED_DATES = new Set<string>();

interface DetailsProps {
  testID: string;
  when: PastWorkoutDate;
  name: string;
  onChangeName: (text: string) => void;
  /** Left out where the workout has no duration to set. */
  duration?: {
    hours: string;
    minutes: string;
    onChangeHours: (text: string) => void;
    onChangeMinutes: (text: string) => void;
  };
}

/** The workout's own card: its date (tapped, the date picker), its name and its duration. */
export function PastWorkoutDetailsCard({
  testID,
  when,
  name,
  onChangeName,
  duration,
}: DetailsProps) {
  const dateLabel = formatCardDate(when.date.toISOString());
  return (
    <Card testID={`${testID}-details`} style={styles.cardBody}>
      <SectionHeader label="Workout" />
      <ListRow
        testID={`${testID}-date`}
        title="Date"
        value={dateLabel}
        onPress={when.openPicker}
        accessibilityLabel={`Date, ${dateLabel}`}
      />

      <TextInput
        testID={`${testID}-name`}
        label="Workout name"
        placeholder="e.g. Push Day"
        value={name}
        onChangeText={onChangeName}
        autoCapitalize="words"
        returnKeyType="done"
      />

      {duration ? <DurationInput testID={`${testID}-duration`} {...duration} /> : null}
    </Card>
  );
}

type WhenChoice = 'today' | 'yesterday' | 'other';

interface SetupProps extends DetailsProps {
  /** The active split's days and the one up next; null with no split (or for a client). */
  split: LogSplitDays | null;
  /** The day picked: a day's id, 'none' for Custom Workout, or null before either. */
  dayChoice: string | null;
  /** The day whose plan is being read, while it is. */
  loadingDayId: string | null;
  onPickDay: (day: WorkoutSplitDay | null) => void;
  accentColor: string;
  onAccentColor: string;
}

/**
 * Log a Past Workout's first card (Harbir's redesign, 2026-12-02): **When** -- Today, Yesterday or
 * a date picked -- then **Which Workout?**, the active split's days as Start Workout lists them
 * (by name -- never numbered -- the next one marked) and Custom Workout; a day picked names the workout and fills in
 * its plan. Then its name and duration. Without a split it's When, the name and the duration.
 */
export function PastWorkoutSetupCard({
  testID,
  when,
  name,
  onChangeName,
  duration,
  split,
  dayChoice,
  loadingDayId,
  onPickDay,
  accentColor,
  onAccentColor,
}: SetupProps) {
  const now = new Date();
  const todayKey = toLocalDateKey(now);
  const yesterdayKey = toLocalDateKey(
    new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1),
  );
  const pickedKey = toLocalDateKey(when.date);
  const choice: WhenChoice =
    pickedKey === todayKey ? 'today' : pickedKey === yesterdayKey ? 'yesterday' : 'other';
  const days = split?.days ?? [];
  return (
    <Card testID={`${testID}-details`} style={styles.cardBody}>
      <SectionHeader label="When" />
      <SegmentedControl<WhenChoice>
        testID={`${testID}-when`}
        stretch
        options={[
          { value: 'today', label: 'Today' },
          { value: 'yesterday', label: 'Yesterday' },
          {
            value: 'other',
            label: choice === 'other' ? formatShortDate(when.date.toISOString()) : 'Pick a Date',
            accessibilityLabel:
              choice === 'other'
                ? `${formatCardDate(when.date.toISOString())}, pick another date`
                : 'Pick a date',
          },
        ]}
        value={choice}
        onChange={(value) => {
          if (value === 'today') when.pick(todayKey);
          else if (value === 'yesterday') when.pick(yesterdayKey);
          else when.openPicker();
        }}
        accentColor={accentColor}
        onAccentColor={onAccentColor}
      />

      {days.length > 0 ? (
        <View testID={`${testID}-days`}>
          <SectionHeader label="Which Workout?" />
          {days.map((day, index) => {
            const picked = dayChoice === day.id;
            const next = day.id === split?.nextDayId;
            const muscles = day.muscleGroups.length > 0 ? musclesLabel(day) : undefined;
            return (
              <ListRow
                key={day.id}
                testID={`${testID}-day-${day.id}`}
                divider={index > 0}
                title={day.name}
                subtitle={muscles}
                onPress={() => onPickDay(day)}
                chevron={false}
                trailing={
                  loadingDayId === day.id ? (
                    <ActivityIndicator size="small" color={colors.textSecondary} />
                  ) : picked ? (
                    <Feather name="check" size={20} color={accentColor} />
                  ) : next ? (
                    <Badge testID={`${testID}-day-${day.id}-next`} label="Next" />
                  ) : undefined
                }
                accessibilityLabel={`${day.name}${muscles ? `, ${muscles}` : ''}${
                  next ? ', up next' : ''
                }${picked ? ', chosen' : ''}`}
              />
            );
          })}
          <ListRow
            testID={`${testID}-day-none`}
            divider
            title="Custom Workout"
            subtitle="Not part of your split"
            onPress={() => onPickDay(null)}
            chevron={false}
            trailing={
              dayChoice === 'none' ? (
                <Feather name="check" size={20} color={accentColor} />
              ) : undefined
            }
            accessibilityLabel={`Custom Workout, not part of your split${
              dayChoice === 'none' ? ', chosen' : ''
            }`}
          />
        </View>
      ) : null}

      <TextInput
        testID={`${testID}-name`}
        label="Workout name"
        placeholder="e.g. Push Day"
        value={name}
        onChangeText={onChangeName}
        autoCapitalize="words"
        returnKeyType="done"
      />

      {duration ? <DurationInput testID={`${testID}-duration`} {...duration} /> : null}
    </Card>
  );
}

interface ExerciseProps {
  testID: string;
  exercise: PastDraftExercise;
  draft: PastWorkoutDraft;
  accentColor: string;
  /** The session before (Log a Past Workout's day, or the saved workout's), for its LAST column. */
  lastTime?: PreviousSession | null;
  weightUnit?: 'kg' | 'lb';
  /** Drag to reorder (useDragReorder): its grip or its name, held, picks it up. */
  reorder?: DragHandle;
}

/**
 * One exercise's card: its name and muscle group, a remove button, its sets -- a unilateral
 * exercise's as left/right pairs -- and Add Set. As in the live workout, tapping a set's number
 * marks it a warm-up, and a weighted exercise's Drop Set adds a drop under the last set filled in.
 * Done before, each set has a LAST column (Harbir's call, 2026-12-02): what the same set was the
 * session before, tapped to copy it in (pastLastTime.ts).
 */
export function PastExerciseCard({
  testID,
  exercise,
  draft,
  accentColor,
  lastTime = null,
  weightUnit = 'kg',
  reorder,
}: ExerciseProps) {
  // Shrunk to its row while a card is dragged: its header stays (so the touch does), the rest goes.
  const compact = reorder?.compact ?? false;
  const isUnilateral = exercise.movementType === 'unilateral';
  const unilateralRows = isUnilateral ? groupUnilateralSets(exercise.sets) : [];
  const orderedSets = isUnilateral
    ? []
    : [...exercise.sets].sort((a, b) => a.setIndex - b.setIndex);
  const hasRows = isUnilateral ? unilateralRows.length > 0 : exercise.sets.length > 0;
  const prefix = `${testID}-exercise-${exercise.localId}`;
  const change = (setLocalId: string, field: PastSetField, text: string) =>
    draft.changeSet(exercise.localId, setLocalId, field, text);
  // Working sets numbered by position; a drop set under the set it drops from, with no number.
  const labels = setLabels(
    isUnilateral ? unilateralRows.map((row) => ({ isDrop: row.left.isDrop })) : orderedSets,
  );
  const filled = (set: PastDraftSet) => isValidDraft(set, exercise.measurementType);
  const showLast = !!lastTime && lastTime.sets.length > 0;
  const lastOf = (set: SetRecord | null | undefined) =>
    set ? lastTimeValue(set, exercise.measurementType, weightUnit) : null;
  const lastSets =
    showLast && !isUnilateral ? pairWithLastTime(orderedSets, previousSets(lastTime)) : [];
  const lastPairs =
    showLast && isUnilateral
      ? pairWithLastTime(
          unilateralRows.map((row) => ({ isWarmup: row.left.isWarmup, isDrop: row.left.isDrop })),
          previousPairs(lastTime),
        )
      : [];
  const canDrop =
    exercise.measurementType === 'weight_reps' &&
    (isUnilateral
      ? unilateralRows.some((row) => !row.left.isWarmup && filled(row.left) && filled(row.right))
      : orderedSets.some((set) => !set.isWarmup && filled(set)));

  const setCount = isUnilateral ? unilateralRows.length : orderedSets.length;

  // As the live workout's (Meet Day): a section on a hairline, never a card of its own.
  return (
    <View
      testID={prefix}
      style={[
        liveWorkoutStyles.exerciseSection,
        reorder?.dragged ? [liveWorkoutStyles.cardDragged, { borderColor: accentColor }] : null,
        // After the lift's own padding: held or not, the exercise stays in the workout's gutter.
        liveWorkoutStyles.pastExerciseGutter,
      ]}
    >
      <View style={liveWorkoutStyles.exerciseHeader}>
        <DragHold hold={reorder?.hold} testID={`${prefix}-title`}>
          <View testID={`${prefix}-title`} style={liveWorkoutStyles.exerciseTitleBlock}>
            <Text style={liveWorkoutStyles.exerciseName}>{exercise.exerciseName}</Text>
            <Text style={liveWorkoutStyles.exerciseMuscle}>
              {MUSCLE_GROUP_LABELS[exercise.muscleGroup]}
              {compact ? ` · ${setCount} ${setCount === 1 ? 'set' : 'sets'}` : ''}
            </Text>
            {showLast && !compact ? (
              <Text testID={`${prefix}-last-done`} style={styles.lastDone}>
                Last time · {formatShortDate(lastTime.performedAt)}
              </Text>
            ) : null}
            {isUnilateral && !compact ? (
              <Text style={liveWorkoutStyles.perSideNote}>
                {PER_SIDE_NOTE[exercise.measurementType]}
              </Text>
            ) : null}
          </View>
        </DragHold>
        {compact ? null : (
          <View style={liveWorkoutStyles.exerciseActions}>
            <TouchableOpacity
              testID={`${prefix}-remove`}
              style={liveWorkoutStyles.exerciseAction}
              onPress={() => draft.removeExercise(exercise.localId)}
              accessibilityRole="button"
              accessibilityLabel="Remove exercise"
            >
              <Text style={styles.removeExerciseGlyph}>×</Text>
            </TouchableOpacity>
          </View>
        )}
        {reorder ? (
          <DragHold hold={reorder.hold} testID={`${prefix}-grip`}>
            <View
              testID={`${prefix}-grip`}
              style={liveWorkoutStyles.exerciseGrip}
              accessible
              accessibilityLabel={`Move ${exercise.exerciseName}`}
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
          {hasRows ? (
            <SetColumnHeader
              measurementType={exercise.measurementType}
              last={showLast}
              unilateral={isUnilateral}
              lights
            />
          ) : null}

          {isUnilateral
            ? unilateralRows.map((row, position) => {
                const sideId = (side: 'left' | 'right') =>
                  side === 'left' ? row.left.localId : row.right.localId;
                const label = labels[position];
                const pair = lastPairs[position];
                const lastLeft = lastOf(pair?.left);
                const lastRight = lastOf(pair?.right);
                return (
                  <PastUnilateralSetRow
                    key={row.left.localId}
                    testID={`${prefix}-set-${row.setIndex}`}
                    setIndex={label.number}
                    left={row.left}
                    right={row.right}
                    onChangeWeight={(side, text) => change(sideId(side), 'weight', text)}
                    onChangeReps={(side, text) => change(sideId(side), 'reps', text)}
                    onChangeDuration={(side, text) => change(sideId(side), 'duration', text)}
                    measurementType={exercise.measurementType}
                    onRemove={() => draft.removeUnilateralSet(exercise, row.setIndex)}
                    warmup={row.left.isWarmup === true}
                    drop={label.drop}
                    onToggleWarmup={
                      label.drop
                        ? undefined
                        : () => draft.toggleWarmup(exercise.localId, row.setIndex)
                    }
                    showLast={showLast}
                    last={{ left: lastLeft?.display ?? null, right: lastRight?.display ?? null }}
                    onCopyLast={(side) => {
                      const value = side === 'left' ? lastLeft : lastRight;
                      if (value) draft.fillSet(exercise.localId, sideId(side), value.values);
                    }}
                    accentColor={accentColor}
                  />
                );
              })
            : orderedSets.map((set, position) => {
                const last = lastOf(lastSets[position]);
                return (
                  <PastSetRow
                    key={set.localId}
                    testID={`${prefix}-set-${set.setIndex}`}
                    setIndex={labels[position].number}
                    weight={set.weight}
                    reps={set.reps}
                    duration={set.duration}
                    measurementType={exercise.measurementType}
                    onChangeDuration={(text) => change(set.localId, 'duration', text)}
                    onChangeWeight={(text) => change(set.localId, 'weight', text)}
                    onChangeReps={(text) => change(set.localId, 'reps', text)}
                    onRemove={() => draft.removeSet(exercise, set.localId)}
                    warmup={set.isWarmup === true}
                    drop={labels[position].drop}
                    onToggleWarmup={
                      labels[position].drop
                        ? undefined
                        : () => draft.toggleWarmup(exercise.localId, set.setIndex)
                    }
                    showLast={showLast}
                    last={last?.display ?? null}
                    onCopyLast={() => {
                      if (last) draft.fillSet(exercise.localId, set.localId, last.values);
                    }}
                    accentColor={accentColor}
                  />
                );
              })}

          <View style={[liveWorkoutStyles.addSet, canDrop ? liveWorkoutStyles.addSetRow : null]}>
            <View style={canDrop ? liveWorkoutStyles.addSetButton : undefined}>
              <SecondaryButton
                testID={`${prefix}-add-set`}
                size="md"
                label="+ Add Set"
                accessibilityLabel="Add Set"
                onPress={() => draft.addSet(exercise)}
              />
            </View>
            {canDrop ? (
              <View style={liveWorkoutStyles.addSetButton}>
                <SecondaryButton
                  testID={`${prefix}-add-drop-set`}
                  size="md"
                  icon="corner-down-right"
                  label="Drop Set"
                  accessibilityLabel="Add a drop set under the last set"
                  onPress={() => draft.addDropSet(exercise)}
                />
              </View>
            ) : null}
          </View>
        </>
      )}
    </View>
  );
}

/**
 * The workout's cardio, as typed in: the live workout's Cardio section and sheet, kept in the draft
 * until the page saves. Its time counts within the workout's duration (cardio/workoutTime.ts).
 */
export function PastWorkoutCardio({
  testID,
  draft,
  accentColor,
  onAccentColor,
}: {
  testID: string;
  draft: PastWorkoutDraft;
  accentColor: string;
  onAccentColor: string;
}) {
  const [sheet, setSheet] = useState<{ entry: PastDraftCardio | null } | null>(null);
  const recent = useRecentCardio();
  const editing = sheet?.entry ?? null;
  return (
    <>
      <CardioSection
        testID={`${testID}-cardio`}
        entries={draft.cardio}
        keyOf={(entry) => entry.localId}
        onAdd={() => setSheet({ entry: null })}
        onEdit={(entry) => setSheet({ entry })}
      />
      <CardioSheet
        testID={`${testID}-cardio-sheet`}
        visible={sheet !== null}
        entry={editing}
        recent={recent}
        accentColor={accentColor}
        onAccentColor={onAccentColor}
        onSave={(values) =>
          editing ? draft.changeCardio(editing.localId, values) : draft.addCardio(values)
        }
        onRemove={editing ? () => draft.removeCardio(editing.localId) : undefined}
        onClose={() => setSheet(null)}
      />
    </>
  );
}

interface AddCardProps {
  testID: string;
  onAddExercise: () => void;
  onCreateCustom: () => void;
  /** A line above the buttons, while there's nothing yet. */
  emptyHint?: string;
}

/** The card at the end of the exercises: Add Exercise, and Create Custom Exercise. */
export function PastWorkoutAddCard({
  testID,
  onAddExercise,
  onCreateCustom,
  emptyHint,
}: AddCardProps) {
  return (
    <Card testID={`${testID}-add-card`} style={styles.cardBody}>
      {emptyHint ? (
        <Text testID={`${testID}-empty`} style={styles.hint}>
          {emptyHint}
        </Text>
      ) : null}
      <AddExerciseButton testID={`${testID}-add-exercise`} onPress={onAddExercise} />
      <CreateCustomExerciseButton testID={`${testID}-create-custom`} onPress={onCreateCustom} />
    </Card>
  );
}

interface DateSheetProps {
  testID: string;
  when: PastWorkoutDate;
  accentColor: string;
  onAccentColor: string;
}

/** The date picker: a month calendar in a bottom sheet, the day picked closing it. */
export function PastWorkoutDateSheet({ testID, when, accentColor, onAccentColor }: DateSheetProps) {
  return (
    <BottomSheet
      visible={when.pickerOpen}
      onClose={when.closePicker}
      testID={`${testID}-date-sheet`}
    >
      <MonthCalendar
        testID={`${testID}-calendar`}
        year={when.calendarYear}
        month={when.calendarMonth}
        markedDateKeys={NO_MARKED_DATES}
        markedDescription=""
        selectedDateKey={toLocalDateKey(when.date)}
        todayKey={toLocalDateKey(new Date())}
        accentColor={accentColor}
        onAccentColor={onAccentColor}
        onSelectDate={when.pick}
        onPrevMonth={() => when.moveMonth(-1)}
        onNextMonth={() => when.moveMonth(1)}
      />
    </BottomSheet>
  );
}
