import { memo } from 'react';
import { View } from 'react-native';
import type { MeasurementType } from '../exercises/movementTypes';
import { Text } from '../design/Text';
import { Lights } from '../design/Lights';
import { SwipeToRemove } from '../design/SwipeToRemove';
import { liveWorkoutStyles as styles } from '../screens/liveWorkoutStyles';
import { LastCell } from './LastCell';
import { SetNumber } from './SetNumber';
import { removeLabel, SIDES } from './SetRowActions';
import { isValidDraft } from './setInputDrafts';
import { SetValueFields } from './SetValueFields';

export interface PastUnilateralSideInput {
  weight: string;
  reps: string;
  /** A timed set's duration as typed. */
  duration?: string;
}

interface Props {
  setIndex: number;
  left: PastUnilateralSideInput;
  right: PastUnilateralSideInput;
  onChangeWeight: (side: 'left' | 'right', text: string) => void;
  onChangeReps: (side: 'left' | 'right', text: string) => void;
  onChangeDuration?: (side: 'left' | 'right', text: string) => void;
  /** What the exercise measures -- decides which fields show. Defaults to weight and reps. */
  measurementType?: MeasurementType;
  /** Removes both sides together -- one logical set, same as the live flow's completion handling. */
  onRemove: () => void;
  /** A warm-up set (both sides), shown as W: tapping the number marks or unmarks it. */
  warmup?: boolean;
  onToggleWarmup?: () => void;
  /** A drop set (both sides) under set `setIndex`: shown as an arrow under it. */
  drop?: boolean;
  /** Whether each side has a LAST column -- the exercise was done before. */
  showLast?: boolean;
  /** What each side of this set was last time ("20×10"), or null for nothing to compare. */
  last?: { left: string | null; right: string | null } | null;
  /** Copies last time's side into this side. */
  onCopyLast?: (side: 'left' | 'right') => void;
  accentColor: string;
  testID?: string;
}

/** UnilateralSetRow's shape for LogPastWorkoutScreen -- see PastSetRow's own comment on why there's a remove button instead of a complete toggle here. */
function PastUnilateralSetRowComponent({
  setIndex,
  left,
  right,
  onChangeWeight,
  onChangeReps,
  onChangeDuration,
  measurementType = 'weight_reps',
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
  const values = { left, right };
  // Both sides holding what the exercise records: the set happened, its lights on.
  const filled = isValidDraft(left, measurementType) && isValidDraft(right, measurementType);

  return (
    <SwipeToRemove testID={testID ? `${testID}-swipe` : undefined} onRemove={onRemove}>
      <View testID={testID} style={styles.unilateralSetRow}>
        <SetNumber
          index={setIndex}
          warmup={warmup}
          drop={drop}
          onToggleWarmup={onToggleWarmup}
          onRemove={onRemove}
          accentColor={accentColor}
          testID={testID}
        />

        <View style={styles.unilateralSideRows}>
          {SIDES.map(({ key, tag, name }) => (
            <View key={key} style={styles.unilateralSideRow}>
              <Text style={styles.unilateralSideLabel}>{tag}</Text>
              {showLast ? (
                <LastCell
                  value={last?.[key] ?? null}
                  onCopy={() => onCopyLast?.(key)}
                  label={drop ? `Set ${setIndex} drop ${name}` : `Set ${setIndex} ${name}`}
                  testID={testID ? `${testID}-${key}` : undefined}
                />
              ) : null}
              <SetValueFields
                setId=""
                label={drop ? `Set ${setIndex} drop ${name}` : `Set ${setIndex} ${name}`}
                measurementType={measurementType}
                weight={values[key].weight}
                reps={values[key].reps}
                duration={values[key].duration ?? ''}
                completed={false}
                onChangeWeight={(_, text) => onChangeWeight(key, text)}
                onChangeReps={(_, text) => onChangeReps(key, text)}
                onChangeDuration={(_, text) => onChangeDuration?.(key, text)}
                testID={testID ? `${testID}-${key}` : undefined}
              />
            </View>
          ))}
        </View>

        <View style={styles.setLights}>
          <Lights
            set
            testID={testID ? `${testID}-lights` : undefined}
            done={filled}
            accessibilityLabel={`${drop ? `Set ${setIndex} drop` : `Set ${setIndex}`}, ${
              filled ? 'done' : 'not done'
            }`}
            removeLabel={removeLabel(setIndex, drop)}
            onRemove={onRemove}
          />
        </View>
      </View>
    </SwipeToRemove>
  );
}

function sideEqual(a: PastUnilateralSideInput, b: PastUnilateralSideInput): boolean {
  return a.weight === b.weight && a.reps === b.reps && a.duration === b.duration;
}

// Same reasoning as PastSetRow's own comparator: the caller rebuilds left/right as fresh
// objects every render (groupUnilateralSets runs inline, not memoized) and never stabilizes
// its callbacks, so only the data props are compared -- that's what actually lets typing
// into one set skip re-rendering every other one. Exported for the same reason
// ExerciseCard/PastSetRow export theirs: direct, deterministic unit testing.
export function arePropsEqual(prev: Props, next: Props): boolean {
  return (
    prev.setIndex === next.setIndex &&
    prev.measurementType === next.measurementType &&
    prev.warmup === next.warmup &&
    prev.drop === next.drop &&
    (prev.showLast ?? false) === (next.showLast ?? false) &&
    (prev.last?.left ?? null) === (next.last?.left ?? null) &&
    (prev.last?.right ?? null) === (next.last?.right ?? null) &&
    (prev.onToggleWarmup === undefined) === (next.onToggleWarmup === undefined) &&
    prev.accentColor === next.accentColor &&
    prev.testID === next.testID &&
    sideEqual(prev.left, next.left) &&
    sideEqual(prev.right, next.right)
  );
}

export const PastUnilateralSetRow = memo(PastUnilateralSetRowComponent, arePropsEqual);
