import { StyleSheet, View } from 'react-native';
import { AppCard } from '../design/AppCard';
import { AppHeader } from '../design/AppHeader';
import { EmptyState } from '../design/EmptyState';
import { Screen } from '../design/Screen';
import { Text } from '../design/Text';
import { colors, radii, spacing, typeScale } from '../design/theme';
import type { RootStackScreenProps } from '../navigation/types';
import { ProgramFigure } from '../programs/ProgramFigure';
import { useProgramHost } from '../programs/programHost';
import { ProgramExerciseList } from '../programs/ProgramParts';
import { useProgramSwapper } from '../programs/ProgramSwapSheet';
import { musclesText, programById, variationById } from '../programs/programs';
import type { WorkoutProgram } from '../programs/programTypes';
import { withAlpha } from '../theme/accentColor';
import { useAppTheme } from '../theme/appThemeContext';
import { workoutSplitStyles as splitStyles } from './workoutSplitStyles';

type Props = RootStackScreenProps<'ProgramDay'>;

/**
 * One day of a program, as planned: "Day 1 — Push", what it trains (in words and on the figure),
 * and its exercises in order -- each its picture, name, sets and reps -- each opening its page,
 * and each with alternatives swappable for one of them (Swap) before the program is used.
 */
export function ProgramDayScreen({ navigation, route }: Props) {
  const program = programById(route.params.programId);
  if (!program) return <MissingDay onBack={() => navigation.goBack()} />;
  return <ProgramDay program={program} navigation={navigation} route={route} />;
}

function MissingDay({ onBack }: { onBack: () => void }) {
  return (
    <Screen
      contentContainerStyle={splitStyles.page}
      header={<AppHeader title="Workout" onBack={onBack} />}
    >
      <EmptyState
        testID="program-day-missing"
        title="This workout isn't here"
        description="Its program may have changed."
      />
    </Screen>
  );
}

function ProgramDay({ program, navigation, route }: Props & { program: WorkoutProgram }) {
  const { accent } = useAppTheme();
  const host = useProgramHost();
  const { programId, variationId, dayIndex } = route.params;
  const variation = variationById(program, variationId);
  const day = variation.days[dayIndex];
  const swapper = useProgramSwapper(program, variation);

  if (!day) return <MissingDay onBack={() => navigation.goBack()} />;

  const sets = day.exercises.reduce((sum, exercise) => sum + exercise.sets, 0);

  return (
    <Screen
      contentContainerStyle={splitStyles.page}
      testID="program-day"
      header={<AppHeader title={program.name} onBack={() => navigation.goBack()} />}
    >
      <AppCard hero>
        <View style={styles.head}>
          <View style={styles.headText}>
            <Text style={styles.title}>{day.name}</Text>
            <Text style={styles.muscles}>{musclesText(day.muscleGroups)}</Text>
            <Text style={styles.count}>
              {day.exercises.length} {day.exercises.length === 1 ? 'exercise' : 'exercises'} ·{' '}
              {sets} {sets === 1 ? 'set' : 'sets'}
            </Text>
          </View>
          <View style={[styles.figure, { backgroundColor: withAlpha(accent.accent, 0.08) }]}>
            <ProgramFigure groups={day.muscleGroups} height={96} />
          </View>
        </View>
      </AppCard>

      <ProgramExerciseList
        testID="program-day-exercise"
        day={day}
        owned={program.setting === 'home' ? host.preferences.homeEquipment : null}
        picked={(exerciseIndex) => swapper.picked(dayIndex, exerciseIndex)}
        onSwap={(exerciseIndex) => swapper.openSwap(dayIndex, exerciseIndex)}
        onOpen={(exerciseIndex) =>
          navigation.navigate('ProgramExercise', {
            slug: swapper.picked(dayIndex, exerciseIndex),
            programId,
            variationId,
            dayIndex,
            exerciseIndex,
          })
        }
      />
      {swapper.sheet}
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  headText: {
    flex: 1,
    gap: spacing.xs,
  },
  title: {
    ...typeScale.screenTitle,
    color: colors.textPrimary,
  },
  muscles: {
    ...typeScale.callout,
    color: colors.textSecondaryBright,
  },
  count: {
    ...typeScale.caption,
    color: colors.textMuted,
  },
  figure: {
    borderRadius: radii.md,
    padding: spacing.sm,
  },
});
