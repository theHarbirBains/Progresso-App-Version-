import { Feather } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { Modal, ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import { SecondaryButton } from '../design/Button';
import { ListRow } from '../design/ListRow';
import { Text } from '../design/Text';
import { colors, radii, spacing, typeScale } from '../design/theme';
import { EQUIPMENT_LABELS } from './equipment';
import type { ExerciseRow } from './exerciseQueries';
import { LOAD_TYPE_LABELS, pulleyPositionText, pulleyText } from './machineLoad';
import { MEASUREMENT_TYPE_LABELS, MOVEMENT_TYPE_LABELS, measurementTypeOf } from './movementTypes';
import { MUSCLE_GROUP_LABELS } from './muscleGroups';

/** Where a shared exercise came from, as the sheet says it. */
const SHARED_FROM: Record<NonNullable<ExerciseRow['shared']>['source'], string> = {
  trainer: 'Your trainer',
  client: 'Your client',
  friend: 'A friend',
};

/** An exercise's facts, as rows: only what it records, never an empty line. */
export function exerciseInfoRows(exercise: ExerciseRow): { label: string; value: string }[] {
  const rows: { label: string; value: string }[] = [
    { label: 'Main Muscle', value: MUSCLE_GROUP_LABELS[exercise.muscleGroup] },
  ];
  const also = (exercise.secondaryMuscleGroups ?? []).filter((g) => g !== exercise.muscleGroup);
  if (also.length > 0) {
    rows.push({ label: 'Also Works', value: also.map((g) => MUSCLE_GROUP_LABELS[g]).join(', ') });
  }
  if (exercise.equipment)
    rows.push({ label: 'Equipment', value: EQUIPMENT_LABELS[exercise.equipment] });
  if (exercise.grip?.trim()) rows.push({ label: 'Grip', value: exercise.grip.trim() });
  if (exercise.attachment?.trim())
    rows.push({ label: 'Handle', value: exercise.attachment.trim() });
  if (exercise.pulleyPosition) {
    const position = pulleyPositionText(exercise.pulleyPosition);
    if (position) rows.push({ label: 'Cable', value: position });
  }
  if (exercise.loadType)
    rows.push({ label: 'Loading', value: LOAD_TYPE_LABELS[exercise.loadType] });
  if (exercise.pulley) rows.push({ label: 'Pulley', value: pulleyText(exercise.pulley) });
  rows.push({ label: 'Sides', value: MOVEMENT_TYPE_LABELS[exercise.movementType] });
  rows.push({
    label: 'Logged As',
    value: MEASUREMENT_TYPE_LABELS[measurementTypeOf(exercise)].spoken,
  });
  if (exercise.gym?.trim()) rows.push({ label: 'Gym', value: exercise.gym.trim() });
  return rows;
}

/**
 * The (i) on an exercise that has no How to Do It guide -- a person's own, or one shared with
 * them: its photo, what it works, its setup and how it's logged, and its setup notes. Only what
 * it records shows. Their own can be edited from here.
 */
export function ExerciseInfoSheet({
  exercise,
  onClose,
  onEdit,
  testID = 'exercise-info',
}: {
  exercise: ExerciseRow | null;
  onClose: () => void;
  /** Their own exercise's editor; nothing for anyone else's. */
  onEdit?: (exercise: ExerciseRow) => void;
  testID?: string;
}) {
  const visible = exercise !== null;
  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <View testID={testID} style={styles.page}>
        <View style={styles.header}>
          <Text style={styles.headerText} accessibilityRole="header">
            ABOUT THIS EXERCISE
          </Text>
          <TouchableOpacity
            testID={`${testID}-close`}
            onPress={onClose}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Close"
            style={styles.close}
          >
            <Feather name="x" size={20} color={colors.textPrimary} />
          </TouchableOpacity>
        </View>
        {exercise ? (
          <ScrollView
            keyboardDismissMode="on-drag"
            contentContainerStyle={styles.content}
            showsVerticalScrollIndicator={false}
          >
            {exercise.photoUrl ? (
              <Image
                testID={`${testID}-photo`}
                source={{ uri: exercise.photoUrl }}
                style={styles.photo}
                contentFit="cover"
                cachePolicy="memory-disk"
                accessibilityLabel={`${exercise.name} photo`}
              />
            ) : null}
            <View style={styles.titleBlock}>
              <Text testID={`${testID}-name`} style={styles.name}>
                {exercise.name}
              </Text>
              <Text style={styles.from}>
                {exercise.shared
                  ? `${SHARED_FROM[exercise.shared.source]} · ${exercise.shared.ownerName}`
                  : 'Your exercise'}
              </Text>
            </View>
            <View testID={`${testID}-rows`} style={styles.rows}>
              {exerciseInfoRows(exercise).map((row, i) => (
                <ListRow
                  key={row.label}
                  title={row.label}
                  trailing={
                    <Text style={styles.rowValue} numberOfLines={2}>
                      {row.value}
                    </Text>
                  }
                  divider={i > 0}
                />
              ))}
            </View>
            {exercise.setupDetails?.trim() ? (
              <View testID={`${testID}-setup`} style={styles.notes}>
                <Text style={styles.notesLabel}>SETUP NOTES</Text>
                <Text style={styles.notesText}>{exercise.setupDetails.trim()}</Text>
              </View>
            ) : null}
            {onEdit && exercise.createdBy !== null && !exercise.shared ? (
              <SecondaryButton
                testID={`${testID}-edit`}
                label="Edit Exercise"
                icon="edit-2"
                onPress={() => onEdit(exercise)}
              />
            ) : null}
          </ScrollView>
        ) : null}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
    backgroundColor: colors.background,
    paddingTop: spacing.lg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing.md,
  },
  headerText: {
    ...typeScale.sectionHeading,
    color: colors.textSecondary,
    flex: 1,
    textAlign: 'center',
    marginLeft: 36 + spacing.md,
  },
  close: {
    width: 36,
    height: 36,
    borderRadius: 18,
    marginLeft: spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceLift,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.glassBorder,
  },
  content: {
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing.xxxl,
    gap: spacing.lg,
  },
  photo: {
    width: '100%',
    aspectRatio: 4 / 3,
    borderRadius: radii.lg,
    backgroundColor: colors.surfaceRaised,
  },
  titleBlock: {
    gap: spacing.xs,
  },
  name: {
    ...typeScale.screenTitle,
    color: colors.textPrimary,
  },
  from: {
    ...typeScale.secondary,
    color: colors.textSecondary,
  },
  rows: {
    borderRadius: radii.lg,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.glassBorder,
    paddingHorizontal: spacing.lg,
  },
  rowValue: {
    ...typeScale.callout,
    color: colors.textSecondaryBright,
    textAlign: 'right',
    maxWidth: 200,
  },
  notes: {
    gap: spacing.xs,
  },
  notesLabel: {
    ...typeScale.caption,
    color: colors.textMuted,
    letterSpacing: 1,
  },
  notesText: {
    ...typeScale.body,
    color: colors.textPrimary,
  },
});
