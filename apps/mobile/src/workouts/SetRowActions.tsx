import { Feather } from '@expo/vector-icons';
import { TouchableOpacity } from 'react-native';
import { colors } from '../design/theme';
import { liveWorkoutStyles as styles } from '../screens/liveWorkoutStyles';

// The buttons at the end of a set row: a check where a live set has one (SetRow, UnilateralSetRow
// -- a live set is removed by swiping it away, SwipeToRemove), and a past workout's remove
// (PastSetRow, PastUnilateralSetRow), which takes the check's place since every set typed in
// there already happened.

export const SIDES = [
  { key: 'left', tag: 'L', name: 'left' },
  { key: 'right', tag: 'R', name: 'right' },
] as const;

interface LiveProps {
  testID?: string;
  completed: boolean;
  /** Whether the check can be pressed: always to un-complete, to complete once it can be. */
  canToggle: boolean;
  /** Omitted where sets save as they're typed (the live workouts): then there's no check. */
  onComplete?: () => void;
  accentColor: string;
  onAccentColor: string;
}

/** What removing a set is called: a drop set is named for the set it drops from. */
export function removeLabel(setIndex: number, drop: boolean): string {
  return drop ? `Remove drop set under set ${setIndex}` : `Remove set ${setIndex}`;
}

/** A live set's 44pt check, filled with the accent once done -- where it has one. */
export function LiveSetActions({
  testID,
  completed,
  canToggle,
  onComplete,
  accentColor,
  onAccentColor,
}: LiveProps) {
  return (
    <>
      {onComplete ? (
        <TouchableOpacity
          testID={testID ? `${testID}-complete` : undefined}
          style={[
            styles.setCompleteButton,
            {
              borderColor: completed ? accentColor : colors.border,
              backgroundColor: completed ? accentColor : 'transparent',
            },
          ]}
          onPress={onComplete}
          disabled={!canToggle}
          accessibilityRole="button"
          accessibilityState={{ selected: completed, disabled: !canToggle }}
          accessibilityLabel={completed ? 'Mark set incomplete' : 'Mark set complete'}
        >
          <Feather
            name="check"
            size={18}
            color={completed ? onAccentColor : canToggle ? colors.textSecondary : colors.textMuted}
          />
        </TouchableOpacity>
      ) : null}
    </>
  );
}

/** A past set's remove button, where a live set has its check. */
export function PastSetRemoveButton({
  testID,
  setIndex,
  onRemove,
  drop = false,
}: {
  testID?: string;
  setIndex: number;
  onRemove: () => void;
  drop?: boolean;
}) {
  return (
    <TouchableOpacity
      testID={testID ? `${testID}-remove` : undefined}
      style={styles.setCompleteButton}
      onPress={onRemove}
      accessibilityRole="button"
      accessibilityLabel={removeLabel(setIndex, drop)}
    >
      <Feather name="trash-2" size={18} color={colors.textMuted} />
    </TouchableOpacity>
  );
}
