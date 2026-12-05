import { memo } from 'react';
import { View } from 'react-native';
import type { MeasurementType } from '../exercises/movementTypes';
import { formatDuration } from '../lib/duration';
import { Lights } from '../design/Lights';
import { RecordMark } from '../design/RecordMark';
import { RecordSweep } from '../design/RecordSweep';
import { SwipeToRemove } from '../design/SwipeToRemove';
import { liveWorkoutStyles as styles } from '../screens/liveWorkoutStyles';
import { LastCell } from './LastCell';
import type { LastTimeValue } from './lastTimePairing';
import type { RecordMark as RecordKind } from './progression';
import { useSetMoments } from './useSetMoments';
import { SetNumber } from './SetNumber';
import { LiveSetActions, removeLabel } from './SetRowActions';
import { stopSetTimer, useSetTimer } from './setTimers';
import { SetValueFields } from './SetValueFields';

interface Props {
  setId: string;
  setIndex: number;
  weight: string;
  reps: string;
  /** A timed set's duration as typed. */
  duration?: string;
  /** What the exercise measures -- decides which fields show. Defaults to weight and reps. */
  measurementType?: MeasurementType;
  completed: boolean;
  /** Whether weight+reps currently hold valid values -- gates turning
   * completed on (turning it back off is always allowed). */
  canComplete: boolean;
  /**
   * Set-scoped handlers, taking the set's id. They must be stable references (the screen
   * passes functions that only use functional state updates), or the memo below can't skip
   * the rows that didn't change while the user types into one row.
   */
  onChangeWeight: (setId: string, text: string) => void;
  onChangeReps: (setId: string, text: string) => void;
  onChangeDuration?: (setId: string, text: string) => void;
  /**
   * Completes or un-completes the set. When its timer was going, `timed` carries the time it
   * stopped at (by set id), since that time isn't in the typed drafts yet.
   */
  onToggleComplete?: (setId: string, timed?: Record<string, string>) => void;
  /** Omitted where removing a set mid-workout isn't offered (see each caller). */
  onRemove?: (setId: string) => void;
  /** A warm-up set, shown as W. */
  warmup?: boolean;
  /** A drop set under set `setIndex`: shown as an arrow under it, with no number of its own. */
  drop?: boolean;
  /** Tapping the set's number marks or unmarks it as a warm-up (the live workout only). */
  onToggleWarmup?: (setId: string) => void;
  /** A timed set gets a timer (the live workout only); its check then finishes the timer too. */
  timer?: boolean;
  /** Shows the LAST column (there's a last time to compare with). */
  showLast?: boolean;
  /** Last time's matching set, faint beside it; null for a warm-up, a drop or one past it. */
  last?: LastTimeValue | null;
  /** A tap on last time's set copies it in, by this set's id. */
  onCopyLast?: (setId: string, values: LastTimeValue['values']) => void;
  /** A record as it's logged (progression.ts's liveRecordMarks): its mark sits over its lights. */
  record?: RecordKind | null;

  accentColor: string;
  onAccentColor: string;
  testID?: string;
}

// Every exercise's set list, as an attempt card's row (Meet Day): its number, last time's
// matching set faint beside it (a tap copies it in), the fields, and its three lights -- unlit
// until the set is done, when its boxes fill. Where a set has a check (not the live workouts,
// which save as they're typed), weight/reps lock once it's marked complete. Built for one-handed
// use: 48pt-tall numeric fields with a large mono readout, each field named for assistive tech.
//
// Memoised: typing into one set re-renders only that set. Every prop here is a
// value or a stable handler, so the other rows in the same exercise skip.
function SetRowComponent({
  setId,
  setIndex,
  weight,
  reps,
  duration = '',
  measurementType = 'weight_reps',
  completed,
  canComplete,
  onChangeWeight,
  onChangeReps,
  onChangeDuration,
  onToggleComplete,
  onRemove,
  warmup = false,
  drop = false,
  onToggleWarmup,
  timer = false,
  showLast = false,
  last = null,
  onCopyLast,
  record = null,
  accentColor,
  onAccentColor,
  testID,
}: Props) {
  const timing = useSetTimer(setId);
  // Done, its lights come on with a tick; a record, its mark pops and a sweep crosses it.
  const { fresh, flash } = useSetMoments(completed, record);
  const timed = timer && measurementType === 'timed';
  // Saved as it's typed: no check, and its fields (and timer) always open to change.
  const autosaved = onToggleComplete === undefined;
  const canToggle = completed || canComplete || (timed && timing !== undefined);

  function handleComplete() {
    // Finishing a timed set: its timer stops, and the set is completed at that time.
    const seconds = timed && !completed ? stopSetTimer(setId) : null;
    if (seconds !== null) onToggleComplete?.(setId, { [setId]: formatDuration(seconds) });
    else onToggleComplete?.(setId);
  }

  const name = drop ? `Set ${setIndex} drop` : `Set ${setIndex}`;
  const remove = onRemove ? () => onRemove(setId) : undefined;

  return (
    <SwipeToRemove testID={testID ? `${testID}-swipe` : undefined} onRemove={remove}>
      <View testID={testID} style={styles.setRow}>
        <SetNumber
          index={setIndex}
          warmup={warmup}
          drop={drop}
          onToggleWarmup={onToggleWarmup ? () => onToggleWarmup(setId) : undefined}
          onRemove={remove}
          accentColor={accentColor}
          testID={testID}
        />
        {showLast ? (
          <LastCell
            value={last?.display ?? null}
            onCopy={last && onCopyLast ? () => onCopyLast(setId, last.values) : undefined}
            label={name}
            testID={testID}
          />
        ) : null}
        <SetValueFields
          setId={setId}
          label={name}
          measurementType={measurementType}
          weight={weight}
          reps={reps}
          duration={duration}
          completed={autosaved ? false : completed}
          done={completed}
          onChangeWeight={onChangeWeight}
          onChangeReps={onChangeReps}
          onChangeDuration={onChangeDuration}
          timer={timed}
          accentColor={accentColor}
          testID={testID}
        />
        <View style={styles.setLights}>
          {record ? (
            <RecordMark
              testID={testID ? `${testID}-record` : undefined}
              kind={record}
              color={accentColor}
              pop={fresh}
            />
          ) : null}
          <Lights
            set
            testID={testID ? `${testID}-lights` : undefined}
            done={completed}
            accessibilityLabel={`${name}, ${completed ? 'done' : 'not done'}${
              record === '1RM' ? ', one rep max' : record ? ', personal record' : ''
            }`}
            removeLabel={removeLabel(setIndex, drop)}
            onRemove={remove}
          />
        </View>
        {/* A record just set: a gold sweep crosses the row, once. */}
        {flash > 0 ? (
          <RecordSweep
            key={flash}
            testID={testID ? `${testID}-sweep` : undefined}
            color={accentColor}
          />
        ) : null}
        <LiveSetActions
          testID={testID}
          completed={completed}
          canToggle={canToggle}
          onComplete={autosaved ? undefined : handleComplete}
          accentColor={accentColor}
          onAccentColor={onAccentColor}
        />
      </View>
    </SwipeToRemove>
  );
}

export const SetRow = memo(SetRowComponent);
