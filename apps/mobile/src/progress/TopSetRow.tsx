import { Pressable, View } from 'react-native';
import { Text } from '../design/Text';
import { Feather } from '@expo/vector-icons';
import { Press } from '../design/Press';
import { RecordMark } from '../design/RecordMark';
import { colors, minTouchTarget } from '../design/theme';
import { ExercisePhoto } from '../exercises/ExercisePhoto';
import { machineLine, type MachineDetails } from '../exercises/machineDetails';
import { progressStyles as styles } from './progressStyles';
import { formatWeight } from '../lib/units';

interface Props extends MachineDetails {
  exerciseName: string;
  muscleGroupLabel: string;
  weightDisplay: number;
  reps: number;
  unit: 'kg' | 'lb';
  onPress?: () => void;
  /** Opens the top set to fix it, when it was logged wrong: a pencil beside the figure. */
  onEdit?: () => void;
  /** The accent: the row's PR mark. */
  accentColor: string;
  testID?: string;
}

/**
 * One row on the Top Sets page (Meet Day): an exercise's single best qualifying set (see
 * topSets.ts) as a row on a hairline -- the exercise as the Exercise Library shows it (its photo,
 * which opens full size on a tap, or its first letter; its name; "Muscle · Gym · Handle"), then
 * the set in mono marked PR (the best top set ever is the exercise's PR -- Harbir's call,
 * 2026-12-03), a pencil to fix it where it can be, and a chevron where it opens the exercise.
 * Deliberately no date or streak. It lights on press instead of fading.
 */
export function TopSetRow({
  exerciseName,
  muscleGroupLabel,
  photoUrl,
  gym,
  grip,
  attachment,
  weightDisplay,
  reps,
  unit,
  onPress,
  onEdit,
  accentColor,
  testID,
}: Props) {
  const line = machineLine({ gym, grip, attachment }, muscleGroupLabel);
  return (
    <Pressable
      testID={testID}
      style={({ pressed }) => [styles.topSetCard, pressed && !!onPress && styles.rowPressed]}
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={`${exerciseName}, ${line}, PR ${formatWeight(weightDisplay)}${unit} times ${reps}`}
    >
      <View style={styles.topSetRowContent}>
        <ExercisePhoto
          testID={testID ? `${testID}-photo` : undefined}
          uri={photoUrl}
          name={exerciseName}
          size={40}
        />
        <View style={styles.topSetRowLeft}>
          <Text style={styles.topSetExerciseName} numberOfLines={2}>
            {exerciseName}
          </Text>
          <Text testID={testID ? `${testID}-line` : undefined} style={styles.topSetMuscleGroup}>
            {line}
          </Text>
        </View>
        <View style={styles.topSetRowRight}>
          <Text style={styles.topSetValue}>
            {formatWeight(weightDisplay)}
            {unit} × {reps}
          </Text>
          <RecordMark testID={testID ? `${testID}-pr` : undefined} kind="PR" color={accentColor} />
          {onEdit ? (
            <Press
              testID={testID ? `${testID}-edit` : undefined}
              onPress={onEdit}
              style={{
                minWidth: minTouchTarget,
                minHeight: minTouchTarget,
                alignItems: 'center',
                justifyContent: 'center',
              }}
              accessibilityRole="button"
              accessibilityLabel={`Edit ${exerciseName}'s top set`}
            >
              <Feather name="edit-2" size={18} color={colors.textMuted} />
            </Press>
          ) : null}
          {onPress ? <Feather name="chevron-right" size={20} color={colors.textMuted} /> : null}
        </View>
      </View>
    </Pressable>
  );
}
