import { Feather } from '@expo/vector-icons';
import { TouchableOpacity } from 'react-native';
import { colors } from '../design/theme';
import { liveWorkoutStyles as styles } from '../screens/liveWorkoutStyles';

// The button at the end of a set row: a check where a live set has one (SetRow, UnilateralSetRow).
// Every set -- live or past -- is removed by swiping it away (SwipeToRemove), or with VoiceOver's
// Remove on its lights (`removeLabel`).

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
