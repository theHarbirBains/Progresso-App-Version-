import { Feather } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';
import { AppCard } from '../design/AppCard';
import { AppHeader } from '../design/AppHeader';
import { EmptyState } from '../design/EmptyState';
import { Part } from '../design/Part';
import { Screen } from '../design/Screen';
import { Text } from '../design/Text';
import { colors, spacing, typeScale } from '../design/theme';
import type { RootStackScreenProps } from '../navigation/types';
import { WORKOUT_PROGRAMS } from '../programs/programCatalog';
import {
  daysAWeekTitle,
  exercisesPerWorkout,
  programsByDays,
  weekText,
} from '../programs/programs';
import { PROGRAMS_OPEN } from '../programs/programsAvailability';
import type { ProgramVariation, WorkoutProgram } from '../programs/programTypes';
import { useAppTheme } from '../theme/appThemeContext';
import { SplitDayChips } from '../workouts/SplitDayChips';
import { workoutSplitStyles as splitStyles } from './workoutSplitStyles';

type Props = RootStackScreenProps<'BrowseSplits'>;

/** One complete split to open: its name (and focus), its one-liner, its days in
 * order, then how long its workouts are and how its week runs where the days go
 * round more than once. */
function SplitCard({
  program,
  variation,
  onPress,
  testID,
}: {
  program: WorkoutProgram;
  variation: ProgramVariation;
  onPress: () => void;
  testID: string;
}) {
  const { accent } = useAppTheme();
  // Never who it's written for (Harbir's call, 2026-12-04: a split isn't said to be for men or
  // women).
  const meta = exercisesPerWorkout(variation);
  const week = weekText(variation);
  const days = variation.days.map((day) => day.name);
  // Its one-liner leads (Harbir's ask, 2026-12-04); its full description is on its page -- a split
  // with no line yet shows that instead.
  const line = variation.tagline ?? variation.description ?? program.description;
  const footer = [meta, week].filter(Boolean).join(' · ');
  return (
    <AppCard
      testID={testID}
      onPress={onPress}
      accessibilityLabel={[
        program.name,
        variation.focus,
        line,
        `Days: ${days.join(', ')}`,
        meta,
        week,
      ]
        .filter(Boolean)
        .join('. ')}
    >
      <View style={styles.card}>
        <View style={styles.head}>
          <View style={styles.words}>
            <Text style={styles.name} numberOfLines={2}>
              {program.name}
            </Text>
            {variation.focus ? (
              <Text style={[styles.focus, { color: accent.accent }]}>{variation.focus}</Text>
            ) : null}
          </View>
          <Feather name="chevron-right" size={20} color={colors.textMuted} style={styles.chevron} />
        </View>
        {line ? (
          <Text testID={`browse-splits-line-${program.id}-${variation.id}`} style={styles.line}>
            {line}
          </Text>
        ) : null}
        <SplitDayChips names={days} />
        {footer ? <Text style={styles.footer}>{footer}</Text> : null}
      </View>
    </AppCard>
  );
}

/**
 * Browse Splits, off Workout Splits (Harbir's call, 2026-12-04: "really simplify" it): only the
 * complete splits he has written -- every program's variations whose days and exercises are all in
 * (programs/programAssembly.ts) -- grouped by how many days a week they take, and nothing else: no
 * filters, sections or ready-made splits. A split opens its program's page on that variation.
 */
export function BrowseSplitsScreen({ navigation }: Props) {
  const groups = PROGRAMS_OPEN ? programsByDays(WORKOUT_PROGRAMS) : [];

  return (
    <Screen
      testID="browse-splits"
      contentContainerStyle={[splitStyles.page, styles.content]}
      header={<AppHeader title="Browse Splits" onBack={() => navigation.goBack()} />}
    >
      {groups.length === 0 ? (
        <EmptyState
          testID="browse-splits-empty"
          title="Workout programs are on their way"
          description="Each program is listed here once its workouts are written."
        />
      ) : (
        groups.map(({ daysPerWeek, entries }, i) => (
          <Part
            key={daysPerWeek}
            first={i === 0}
            title={daysAWeekTitle(daysPerWeek)}
            testID={`browse-splits-days-${daysPerWeek}`}
          >
            {entries.map(({ program, variation }) => (
              <SplitCard
                key={`${program.id}/${variation.id}`}
                testID={`browse-splits-split-${program.id}-${variation.id}`}
                program={program}
                variation={variation}
                onPress={() =>
                  navigation.navigate('ProgramDetail', {
                    programId: program.id,
                    variationId: variation.id,
                  })
                }
              />
            ))}
          </Part>
        ))
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: spacing.xl,
  },
  card: {
    gap: spacing.md,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
  },
  words: {
    flex: 1,
    minWidth: 0,
    gap: spacing.xs,
  },
  name: {
    ...typeScale.title3,
    color: colors.textPrimary,
  },
  // Centred on the name's first line (title3's 24pt line).
  chevron: {
    marginTop: 2,
  },
  focus: {
    ...typeScale.footnote,
  },
  line: {
    ...typeScale.subhead,
    color: colors.textSecondaryBright,
  },
  footer: {
    ...typeScale.footnote,
    color: colors.textMuted,
  },
});
