import { StyleSheet, View } from 'react-native';
import { AutoCarousel } from '../design/AutoCarousel';
import { ExercisePhoto } from '../exercises/ExercisePhoto';
import { machineLine } from '../exercises/machineDetails';
import { RollingNumber } from '../design/RollingNumber';
import { Text } from '../design/Text';
import { colors, spacing, typeScale } from '../design/theme';
import type { WorkoutTopSet } from '../workouts/recentWorkoutTopSets';
import { formatSetValues } from '../workouts/setValues';

const PHOTO_SIZE = 48;

interface Props {
  topSets: WorkoutTopSet[];
  weightUnit: 'kg' | 'lb';
  testID?: string;
}

/**
 * A finished workout's top sets on Feed: every exercise with a real top set, one slide each, in
 * the shared AutoCarousel (Harbir's call, back after Meet Day's first pass dropped it) --
 * swiped by hand whenever they like, moving on by itself every few seconds (a swipe starts that
 * wait over), held still while Feed isn't the page in view, jumping rather than sliding under
 * Reduce Motion, with a quiet row of dots. Each slide is the exercise's name (its gym and handle
 * under it, when it has them, as friends see them) and its heaviest set in mono, rolling into
 * place the first time it shows; a machine photo, when there is one, sits beside it and opens
 * full size.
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

  return (
    <View testID={testID} style={styles.wrap}>
      <Text style={styles.heading}>Top sets</Text>
      <AutoCarousel
        testID={testID}
        items={topSets}
        keyOf={(topSet) => topSet.exerciseId}
        renderSlide={(topSet) => {
          const machine = machineLine(topSet);
          return (
            <View style={styles.slide}>
              {topSet.photoUrl ? (
                <ExercisePhoto
                  testID={testID ? `${testID}-photo-${topSet.exerciseId}` : undefined}
                  uri={topSet.photoUrl}
                  name={topSet.exerciseName}
                  size={PHOTO_SIZE}
                />
              ) : null}
              <View style={styles.slideText}>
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
                <RollingNumber value={formatSetValues(topSet, weightUnit)} style={styles.value} />
              </View>
            </View>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginTop: spacing.md,
    gap: spacing.xs,
  },
  heading: {
    ...typeScale.footnote,
    color: colors.textMuted,
  },
  empty: {
    ...typeScale.footnote,
    color: colors.textMuted,
  },
  slide: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingRight: spacing.md,
  },
  slideText: {
    flex: 1,
    gap: 2,
  },
  exercise: {
    ...typeScale.headline,
    color: colors.textPrimary,
  },
  machine: {
    ...typeScale.footnote,
    color: colors.textMuted,
  },
  value: {
    ...typeScale.figureM,
    color: colors.textPrimary,
  },
});
