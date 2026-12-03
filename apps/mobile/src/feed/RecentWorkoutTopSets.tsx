import { StyleSheet, View } from 'react-native';
import { ExercisePhoto } from '../exercises/ExercisePhoto';
import { machineLine } from '../exercises/machineDetails';
import { Lights } from '../design/Lights';
import { Text } from '../design/Text';
import { colors, spacing, typeScale } from '../design/theme';
import type { WorkoutTopSet } from '../workouts/recentWorkoutTopSets';
import { formatSetValues } from '../workouts/setValues';

/** How many of a workout's top sets its row lists before "+N more". */
export const TOP_SETS_SHOWN = 3;

const PHOTO_SIZE = 32;

interface Props {
  topSets: WorkoutTopSet[];
  weightUnit: 'kg' | 'lb';
  testID?: string;
}

/**
 * A finished workout's top sets on Feed (Meet Day): each a row with its lights lit -- it counted
 * -- the exercise's name (its gym and handle under it, when it has them, as friends see them) and
 * its heaviest set in mono; the first few, then how many more. Still: nothing moves by itself (the
 * auto-advancing carousel went). A machine photo, when there is one, sits small beside its name
 * and opens full size.
 */
export function RecentWorkoutTopSets({ topSets, weightUnit, testID }: Props) {
  if (topSets.length === 0) {
    return (
      <View testID={testID} style={styles.wrap}>
        <Text testID={testID ? `${testID}-empty` : undefined} style={styles.empty}>
          No top sets logged in this workout
        </Text>
      </View>
    );
  }

  const shown = topSets.slice(0, TOP_SETS_SHOWN);
  const more = topSets.length - shown.length;
  return (
    <View testID={testID} style={styles.wrap}>
      {shown.map((topSet) => {
        const machine = machineLine(topSet);
        return (
          <View
            key={topSet.exerciseId}
            testID={testID ? `${testID}-${topSet.exerciseId}` : undefined}
            style={styles.row}
          >
            <Lights done accessibilityLabel="Top set" />
            {topSet.photoUrl ? (
              <ExercisePhoto
                testID={testID ? `${testID}-photo-${topSet.exerciseId}` : undefined}
                uri={topSet.photoUrl}
                name={topSet.exerciseName}
                size={PHOTO_SIZE}
              />
            ) : null}
            <View style={styles.name}>
              <Text style={styles.exercise} numberOfLines={1}>
                {topSet.exerciseName}
              </Text>
              {machine ? (
                <Text
                  testID={testID ? `${testID}-machine-${topSet.exerciseId}` : undefined}
                  style={styles.machine}
                  numberOfLines={1}
                >
                  {machine}
                </Text>
              ) : null}
            </View>
            <Text style={styles.value}>{formatSetValues(topSet, weightUnit)}</Text>
          </View>
        );
      })}
      {more > 0 ? (
        <Text testID={testID ? `${testID}-more` : undefined} style={styles.more}>
          +{more} more
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginTop: spacing.sm,
    gap: spacing.xs,
  },
  empty: {
    ...typeScale.footnote,
    color: colors.textMuted,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 26,
  },
  name: {
    flex: 1,
  },
  exercise: {
    ...typeScale.headline,
    fontSize: 16,
    color: colors.textPrimary,
  },
  machine: {
    ...typeScale.footnote,
    color: colors.textMuted,
  },
  value: {
    ...typeScale.figureS,
    fontSize: 14,
    color: colors.textPrimary,
  },
  more: {
    ...typeScale.footnote,
    color: colors.textMuted,
  },
});
