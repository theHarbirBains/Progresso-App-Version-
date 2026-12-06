import { StyleSheet, View } from 'react-native';
import { AutoCarousel } from '../design/AutoCarousel';
import { ExercisePhoto } from '../exercises/ExercisePhoto';
import { machineLine } from '../exercises/machineDetails';
import { Text } from '../design/Text';
import { colors, spacing, typeScale } from '../design/theme';
import type { WorkoutTopSet } from '../workouts/recentWorkoutTopSets';
import { formatSetValues } from '../workouts/setValues';

const PHOTO_SIZE = 48;

interface Props {
  topSets: WorkoutTopSet[];
  weightUnit: 'kg' | 'lb';
  /** A top set tapped opens its workout, as the rest of the card does. */
  onOpen?: () => void;
  testID?: string;
}

/**
 * A finished workout's top sets on Feed: every exercise with a real top set, one slide each, in
 * the shared AutoCarousel (Harbir's call, back after Meet Day's first pass dropped it) --
 * swiped left or right by hand whenever they like (his ask, 2026-12-05), round in both
 * directions, moving on by itself every few seconds until it's swiped (then it stays where it's
 * left while it's in view), held still while Feed isn't the page in view and swiped by hand only
 * under Reduce Motion, with a quiet row of dots. Its slides take their own touches -- a tap opens
 * the workout -- so the card around it, itself a button, never holds a swipe back. Each slide is the exercise's name (its gym and handle
 * under it, when it has them, as friends see them) and its heaviest set in mono, rolling into
 * place the first time it shows; a machine photo, when there is one, sits beside it and opens
 * full size.
 */
export function RecentWorkoutTopSets({ topSets, weightUnit, onOpen, testID }: Props) {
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
        onPressSlide={onOpen ? () => onOpen() : undefined}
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
                <Text style={styles.value} numberOfLines={1}>
                  {formatSetValues(topSet, weightUnit)}
                </Text>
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
