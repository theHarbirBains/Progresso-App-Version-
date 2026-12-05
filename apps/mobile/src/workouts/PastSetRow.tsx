import { memo } from 'react';
import { View } from 'react-native';
import type { MeasurementType } from '../exercises/movementTypes';
import { Lights } from '../design/Lights';
import { SwipeToRemove } from '../design/SwipeToRemove';
import { liveWorkoutStyles as styles } from '../screens/liveWorkoutStyles';
import { LastCell } from './LastCell';
import { isValidDraft } from './setInputDrafts';
import { SetNumber } from './SetNumber';
import { removeLabel } from './SetRowActions';
import { SetValueFields } from './SetValueFields';

interface Props {
  setIndex: number;
  weight: string;
  reps: string;
  /** A timed set's duration as typed. */
  duration?: string;
  /** What the exercise measures -- decides which fields show. Defaults to weight and reps. */
  measurementType?: MeasurementType;
  onChangeWeight: (text: string) => void;
  onChangeReps: (text: string) => void;
  onChangeDuration?: (text: string) => void;
  onRemove: () => void;
  /** A warm-up set, shown as W: tapping the number marks or unmarks it. */
  warmup?: boolean;
  onToggleWarmup?: () => void;
  /** A drop set under set `setIndex`: shown as an arrow under it, with no number of its own. */
  drop?: boolean;
  /** Whether the row has a LAST column -- the exercise was done before. */
  showLast?: boolean;
  /** What this set was last time ("100×8"), or null for nothing to compare. */
  last?: string | null;
  /** Copies last time's set into this one. */
  onCopyLast?: () => void;
  accentColor: string;
  testID?: string;
}

/**
 * SetRow's shape for Log a Past Workout and Edit Workout (Meet Day: the live workout's row), where
 * there is no live state at all -- every row typed in already happened, so its three lights come
 * on as soon as it holds what its exercise records. It swipes away as a live set does
 * (SwipeToRemove, VoiceOver's Remove on its lights), taken out of the form at once: nothing is
 * saved until Save, and leaving without saving keeps nothing.
 */
function PastSetRowComponent({
  setIndex,
  weight,
  reps,
  duration = '',
  measurementType = 'weight_reps',
  onChangeWeight,
  onChangeReps,
  onChangeDuration,
  onRemove,
  warmup = false,
  onToggleWarmup,
  drop = false,
  showLast = false,
  last = null,
  onCopyLast,
  accentColor,
  testID,
}: Props) {
  const name = drop ? `Set ${setIndex} drop` : `Set ${setIndex}`;
  const filled = isValidDraft({ weight, reps, duration }, measurementType);
  return (
    <SwipeToRemove testID={testID ? `${testID}-swipe` : undefined} onRemove={onRemove}>
      <View testID={testID} style={styles.setRow}>
        <SetNumber
          index={setIndex}
          warmup={warmup}
          drop={drop}
          onToggleWarmup={onToggleWarmup}
          onRemove={onRemove}
          accentColor={accentColor}
          testID={testID}
        />
        {showLast ? (
          <LastCell value={last} onCopy={onCopyLast} label={name} testID={testID} />
        ) : null}
        <SetValueFields
          setId=""
          label={name}
          measurementType={measurementType}
          weight={weight}
          reps={reps}
          duration={duration}
          completed={false}
          onChangeWeight={(_, text) => onChangeWeight(text)}
          onChangeReps={(_, text) => onChangeReps(text)}
          onChangeDuration={(_, text) => onChangeDuration?.(text)}
          testID={testID}
        />
        <View style={styles.setLights}>
          <Lights
            set
            testID={testID ? `${testID}-lights` : undefined}
            done={filled}
            accessibilityLabel={`${name}, ${filled ? 'done' : 'not done'}`}
            removeLabel={removeLabel(setIndex, drop)}
            onRemove={onRemove}
          />
        </View>
      </View>
    </SwipeToRemove>
  );
}

// EditWorkoutScreen/LogPastWorkoutScreen rebuild their whole exercise list as a fresh array
// on every render (a flat state array, mapped over directly -- no per-exercise memoized
// component the way ActiveWorkoutScreen's ExerciseCard is), and their onChangeWeight/
// onChangeReps/onRemove are plain inline closures, not stabilized via useCallback -- so
// comparing them would never match and defeat the memo entirely. Comparing only the data
// props instead (same reasoning as ExerciseCard's own arePropsEqual) is what actually lets
// typing into one set skip re-rendering every other one. Exported (not just used
// internally), same reasoning as ExerciseCard's own arePropsEqual: its exact equality
// semantics can be unit tested directly and deterministically this way.
export function arePropsEqual(prev: Props, next: Props): boolean {
  return (
    prev.setIndex === next.setIndex &&
    prev.weight === next.weight &&
    prev.reps === next.reps &&
    prev.duration === next.duration &&
    prev.measurementType === next.measurementType &&
    prev.warmup === next.warmup &&
    prev.drop === next.drop &&
    (prev.showLast ?? false) === (next.showLast ?? false) &&
    (prev.last ?? null) === (next.last ?? null) &&
    (prev.onToggleWarmup === undefined) === (next.onToggleWarmup === undefined) &&
    prev.accentColor === next.accentColor &&
    prev.testID === next.testID
  );
}

export const PastSetRow = memo(PastSetRowComponent, arePropsEqual);
