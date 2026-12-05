import { memo } from 'react';
import { View } from 'react-native';
import { Lights } from '../design/Lights';
import { RecordMark } from '../design/RecordMark';
import { RecordSweep } from '../design/RecordSweep';
import { SwipeToRemove } from '../design/SwipeToRemove';
import { Text } from '../design/Text';
import type { MeasurementType } from '../exercises/movementTypes';
import { formatDuration } from '../lib/duration';
import { liveWorkoutStyles as styles } from '../screens/liveWorkoutStyles';
import { LastCell } from './LastCell';
import type { LastTimeValue } from './lastTimePairing';
import type { RecordMark as RecordKind } from './progression';
import { useSetMoments } from './useSetMoments';
import { SetNumber } from './SetNumber';
import { LiveSetActions, removeLabel, SIDES } from './SetRowActions';
import { stopSetTimer, useSetTimer } from './setTimers';
import { SetValueFields } from './SetValueFields';

export interface UnilateralSideInput {
  /** The set row id of this side. Handlers receive it, so they need no lookup. */
  id: string;
  weight: string;
  reps: string;
  /** A timed set's duration as typed. */
  duration?: string;
}

interface Props {
  setIndex: number;
  left: UnilateralSideInput;
  right: UnilateralSideInput;
  /** True only once BOTH sides are marked complete -- a unilateral logical
   * set is one unit for completion purposes, not two independent ones. */
  completed: boolean;
  /** Whether BOTH sides currently hold valid values -- gates turning
   * completed on, same convention as SetRow's canComplete. */
  canComplete: boolean;
  /**
   * Stable, set-scoped handlers, taking the side's set id. They must be stable references
   * for the memo below to skip rows that didn't change.
   */
  onChangeWeight: (setId: string, text: string) => void;
  onChangeReps: (setId: string, text: string) => void;
  onChangeDuration?: (setId: string, text: string) => void;
  /** What the exercise measures -- decides which fields show. Defaults to weight and reps. */
  measurementType?: MeasurementType;
  /**
   * Completes or un-completes the whole logical set. Receives the left side's id -- and, when a
   * side's timer was going, the times they stopped at, by set id (SetRow's `timed`).
   */
  onToggleComplete?: (setId: string, timed?: Record<string, string>) => void;
  /** Each side of a timed set gets a timer (the live workout only). */
  timer?: boolean;
  /** Removes both sides together -- a unilateral logical set is one unit, same as completion --
   * as the row is swiped away (or VoiceOver's Remove on its lights); the card holds it with Undo.
   * Receives the left side's id. Omitted where removing a set mid-workout isn't offered. */
  onRemove?: (setId: string) => void;
  /** A warm-up set (both sides), shown as W. */
  warmup?: boolean;
  /** A drop set (both sides) under set `setIndex`: shown as an arrow under it. */
  drop?: boolean;
  /** Tapping the set's number marks or unmarks it as a warm-up; receives the left side's id. */
  onToggleWarmup?: (setId: string) => void;
  /** Shows the LAST column (there's a last time to compare with). */
  showLast?: boolean;
  /** Last time's matching set on each side, faint beside it; null where there's none. */
  lastLeft?: LastTimeValue | null;
  lastRight?: LastTimeValue | null;
  /** A tap on last time's set copies it into that side, by its set id. */
  onCopyLast?: (setId: string, values: LastTimeValue['values']) => void;
  /** A record as it's logged (progression.ts's liveRecordMarks): either side a record, its mark sits over its lights. */
  record?: RecordKind | null;
  accentColor: string;
  onAccentColor: string;
  testID?: string;
}

/**
 * One logical set of a unilateral exercise -- e.g. "Set 1" of Bulgarian
 * Split Squat -- rendered as Left and Right rows sharing one set index and
 * one Complete action, rather than two independent SetRows. Weight is
 * always PER SIDE (the "L"/"R" labels make this explicit); the two sides
 * are never added together anywhere in this component. The inputs and the
 * complete button are exactly SetRow's, so a unilateral exercise's sets look
 * like a natural extension of a bilateral one, not a different language.
 *
 * Memoised, like SetRow: typing into one side re-renders only that row.
 */
function UnilateralSetRowComponent({
  setIndex,
  left,
  right,
  completed,
  canComplete,
  onChangeWeight,
  onChangeReps,
  onChangeDuration,
  measurementType = 'weight_reps',
  onToggleComplete,
  onRemove,
  warmup = false,
  drop = false,
  onToggleWarmup,
  timer = false,
  showLast = false,
  lastLeft = null,
  lastRight = null,
  onCopyLast,
  record = null,
  accentColor,
  onAccentColor,
  testID,
}: Props) {
  const timed = timer && measurementType === 'timed';
  // Done, its lights come on with a tick; a record, its mark pops and a sweep crosses it.
  const { fresh, flash } = useSetMoments(completed, record);
  const lastOf = { left: lastLeft, right: lastRight };
  // Saved as it's typed: no check, and its fields (and timers) always open to change.
  const autosaved = onToggleComplete === undefined;
  const leftTiming = useSetTimer(left.id);
  const rightTiming = useSetTimer(right.id);
  const canToggle =
    completed || canComplete || (timed && (leftTiming !== undefined || rightTiming !== undefined));
  const values = { left, right };

  function handleComplete() {
    if (!timed || completed) {
      onToggleComplete?.(left.id);
      return;
    }
    // Finishing: each side's timer stops, and both sides complete at their times.
    const stopped: Record<string, string> = {};
    for (const side of [left, right]) {
      const seconds = stopSetTimer(side.id);
      if (seconds !== null) stopped[side.id] = formatDuration(seconds);
    }
    onToggleComplete?.(left.id, Object.keys(stopped).length > 0 ? stopped : undefined);
  }

  const remove = onRemove ? () => onRemove(left.id) : undefined;

  return (
    <SwipeToRemove testID={testID ? `${testID}-swipe` : undefined} onRemove={remove}>
      <View testID={testID} style={styles.unilateralSetRow}>
        <SetNumber
          index={setIndex}
          warmup={warmup}
          drop={drop}
          onToggleWarmup={onToggleWarmup ? () => onToggleWarmup(left.id) : undefined}
          onRemove={remove}
          accentColor={accentColor}
          testID={testID}
        />

        <View style={styles.unilateralSideRows}>
          {SIDES.map(({ key, tag, name }) => (
            <View key={key} style={styles.unilateralSideRow}>
              <Text style={styles.unilateralSideLabel}>{tag}</Text>
              {showLast ? (
                <LastCell
                  value={lastOf[key]?.display ?? null}
                  onCopy={
                    lastOf[key] && onCopyLast
                      ? () => onCopyLast(values[key].id, lastOf[key]!.values)
                      : undefined
                  }
                  label={drop ? `Set ${setIndex} drop ${name}` : `Set ${setIndex} ${name}`}
                  testID={testID ? `${testID}-${key}` : undefined}
                />
              ) : null}
              <SetValueFields
                setId={values[key].id}
                label={drop ? `Set ${setIndex} drop ${name}` : `Set ${setIndex} ${name}`}
                measurementType={measurementType}
                weight={values[key].weight}
                reps={values[key].reps}
                duration={values[key].duration ?? ''}
                completed={autosaved ? false : completed}
                done={completed}
                onChangeWeight={onChangeWeight}
                onChangeReps={onChangeReps}
                onChangeDuration={onChangeDuration}
                timer={timed}
                accentColor={accentColor}
                testID={testID ? `${testID}-${key}` : undefined}
              />
            </View>
          ))}
        </View>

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
            accessibilityLabel={`${drop ? `Set ${setIndex} drop` : `Set ${setIndex}`}, ${
              completed ? 'done' : 'not done'
            }${record === '1RM' ? ', one rep max' : record ? ', personal record' : ''}`}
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

export const UnilateralSetRow = memo(UnilateralSetRowComponent);
