import { NO_RANGES, type RangeFor } from '../workouts/topSetRule';
import { useMemo, type ReactNode } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { AnimatedBar } from '../design/AnimatedBar';
import { FigureLine } from '../design/FigureLine';
import { HeroFigure } from '../design/StatStrip';
import { Text } from '../design/Text';
import { colors } from '../design/theme';
import { ExercisePhoto } from '../exercises/ExercisePhoto';
import { machineLine } from '../exercises/machineDetails';
import { formatWeightKg, fromKg } from '../lib/units';
import { withAlpha } from '../theme/accentColor';
import type { RootStackScreenProps } from '../navigation/types';
import type {
  ExerciseHistoryGroup,
  HistoricalSetWithExercise,
} from '../workouts/allExerciseHistoryQueries';
import type { OneRepMaxWithExercise } from '../workouts/prSummaryQueries';
import { formatShortDate } from '../workouts/workoutFormat';
import type { WorkoutSummary } from '../workouts/workoutQueries';
import { computeLifetimeMilestones } from './allTimeMilestones';
import { computeLifetimeVolumeKg, rankExercisesByVolume } from './lifetimeStats';
import type { LifetimeStats } from './lifetimeStats';
import { computeMuscleGroupVolumeKg } from './muscleGroupProgress';
import { ProgressEmptyState } from './ProgressEmptyState';
import { progressStyles as styles } from './progressStyles';
import { computeTopSets } from './topSets';

type Navigation = RootStackScreenProps<'ProgressOverview'>['navigation'];

const TOP_RECORDS_LIMIT = 4;
const TOP_EXERCISES_LIMIT = 5;

interface Props {
  groups: ExerciseHistoryGroup[];
  /** The person's rep ranges, which each top set is judged in (topSetRanges.ts). */
  rangeFor?: RangeFor;
  history: HistoricalSetWithExercise[];
  completedWorkouts: WorkoutSummary[];
  lifetimeStats: LifetimeStats;
  totalCompletedSets: number;
  totalPRs: number;
  oneRepMaxes: OneRepMaxWithExercise[];
  weightUnit: 'kg' | 'lb';
  accentColor: string;
  navigation: Navigation;
  /** Inside Progress's Overview page, which scrolls it with its switch: no scroll of its own. */
  embedded?: boolean;
}

function formatWeight(kg: number, unit: 'kg' | 'lb'): string {
  return formatWeightKg(kg, unit);
}

function formatVolume(kg: number, unit: 'kg' | 'lb'): string {
  const value = Math.round(fromKg(kg, unit));
  return value.toLocaleString();
}

/** A part of All Time: a section on a hairline, its plain title and a line under it. */
function Part({
  title,
  subtitle,
  testID,
  children,
}: {
  title: string;
  subtitle?: string;
  testID: string;
  children: ReactNode;
}) {
  return (
    <View testID={testID} style={styles.part}>
      <View style={styles.partHead}>
        <Text style={styles.partTitle} accessibilityRole="header">
          {title}
        </Text>
      </View>
      {subtitle ? <Text style={styles.partNote}>{subtitle}</Text> : null}
      {children}
    </View>
  );
}

// Magnitude in chalk (Meet Day): nothing here is chosen, so no bar is in the accent.
const BAR = withAlpha(colors.chalk, 0.45);

// Overview's All Time (Meet Day): a lifetime view built entirely from data every other Progress
// section already fetches/derives (real workout history, real PRs, real per-exercise/muscle-group
// aggregation) -- no new query, no fabricated numbers, and no decorative banner or placeholder for
// comparisons there's no data for. It leads with the workouts as its one big figure, the rest in a
// strip under it, then its parts as sections on hairlines: the heaviest lifts, each muscle group's
// volume as a bar in chalk, the top exercises by volume, and the highlights with their dates.
export function AllTimeSection({
  groups,
  rangeFor = NO_RANGES,
  history,
  completedWorkouts,
  lifetimeStats,
  totalCompletedSets,
  totalPRs,
  oneRepMaxes,
  weightUnit,
  accentColor,
  navigation,
  embedded = false,
}: Props) {
  // Its own scroll, or (embedded) its parts for the page's.
  const frame = (children: ReactNode) =>
    embedded ? (
      <View testID="progress-all-time-scroll">{children}</View>
    ) : (
      <ScrollView
        keyboardDismissMode="on-drag"
        testID="progress-all-time-scroll"
        style={styles.sectionFill}
        contentContainerStyle={{ paddingBottom: 32 }}
        showsVerticalScrollIndicator={false}
      >
        {children}
      </ScrollView>
    );
  const totalVolumeKg = useMemo(() => computeLifetimeVolumeKg(history), [history]);
  const topRecords = useMemo(
    () =>
      [...computeTopSets(history, rangeFor)]
        .sort((a, b) => b.weightKg - a.weightKg)
        .slice(0, TOP_RECORDS_LIMIT),
    [history, rangeFor],
  );
  const muscleGroupVolume = useMemo(() => computeMuscleGroupVolumeKg(history), [history]);
  const maxMuscleGroupVolumeKg = muscleGroupVolume[0]?.volumeKg ?? 0;
  const topExercises = useMemo(
    () => rankExercisesByVolume(groups).slice(0, TOP_EXERCISES_LIMIT),
    [groups],
  );
  const milestones = useMemo(
    () => computeLifetimeMilestones(completedWorkouts, history, weightUnit),
    [completedWorkouts, history, weightUnit],
  );

  if (groups.length === 0) {
    return (
      <View style={styles.sectionFill}>
        <ProgressEmptyState
          testID="progress-all-time-empty"
          title="No workouts yet. Totals and heaviest lifts build from every finished workout."
          icon="calendar"
        />
      </View>
    );
  }

  return frame(
    <>
      <HeroFigure
        testID="progress-all-time-stat-workouts"
        value={String(lifetimeStats.totalWorkouts)}
        label={
          <Text style={styles.heroNote}>
            {lifetimeStats.totalWorkouts === 1 ? 'Workout' : 'Workouts'} ·{' '}
            <Text testID="progress-all-time-stat-frequency" style={styles.figureInline}>
              {lifetimeStats.avgWorkoutsPerWeek}
            </Text>{' '}
            a week on average
          </Text>
        }
      />
      {/* Its figures as one line under it (not a strip of columns), then straight on to the
          records themselves. */}
      <FigureLine
        testID="progress-all-time-figures"
        style={styles.figureLine}
        figures={[
          {
            testID: 'progress-all-time-stat-sets',
            value: totalCompletedSets.toLocaleString(),
            words: totalCompletedSets === 1 ? 'set' : 'sets',
          },
          {
            testID: 'progress-all-time-stat-volume',
            value: `${formatVolume(totalVolumeKg, weightUnit)} ${weightUnit}`,
            words: 'lifted',
          },
          {
            testID: 'progress-all-time-stat-prs',
            value: totalPRs.toLocaleString(),
            words: totalPRs === 1 ? 'record' : 'records',
          },
        ]}
      />

      {topRecords.length > 0 ? (
        <Part testID="progress-all-time-prs" title="Heaviest Lifts">
          {topRecords.map((record) => {
            // Which machine it was on, as the Exercise Library shows it: photo, gym, handle.
            const machine = machineLine(record);
            return (
              <Pressable
                key={record.exerciseId}
                testID={`progress-all-time-pr-${record.exerciseId}`}
                style={({ pressed }) => [styles.row, styles.rowRule, pressed && styles.rowPressed]}
                onPress={() =>
                  navigation.navigate('ProgressExerciseDetail', {
                    exerciseId: record.exerciseId,
                    exerciseName: record.exerciseName,
                  })
                }
                accessibilityRole="button"
              >
                <ExercisePhoto
                  testID={`progress-all-time-pr-${record.exerciseId}-photo`}
                  uri={record.photoUrl}
                  name={record.exerciseName}
                  size={40}
                />
                <View style={styles.rowBody}>
                  <Text style={styles.rowName} numberOfLines={2}>
                    {record.exerciseName}
                  </Text>
                  {machine ? (
                    <Text
                      testID={`progress-all-time-pr-${record.exerciseId}-machine`}
                      style={styles.rowMeta}
                      numberOfLines={1}
                    >
                      {machine}
                    </Text>
                  ) : null}
                </View>
                <Text style={styles.rowValue}>
                  {formatWeight(record.weightKg, weightUnit)} {weightUnit} × {record.reps}
                </Text>
              </Pressable>
            );
          })}
        </Part>
      ) : null}

      {muscleGroupVolume.length > 0 ? (
        <Part testID="progress-all-time-muscle-volume" title="Muscle Group Volume">
          {muscleGroupVolume.map((mg) => {
            const percent = maxMuscleGroupVolumeKg > 0 ? mg.volumeKg / maxMuscleGroupVolumeKg : 0;
            return (
              <View
                key={mg.group}
                testID={`progress-all-time-muscle-${mg.group}`}
                style={styles.barRow}
                accessible
                accessibilityLabel={`${mg.label}, ${formatVolume(mg.volumeKg, weightUnit)} ${weightUnit}`}
              >
                <View style={styles.barRowLine}>
                  <Text style={styles.barRowLabel}>{mg.label}</Text>
                  <Text style={styles.barRowValue}>
                    {formatVolume(mg.volumeKg, weightUnit)} {weightUnit}
                  </Text>
                </View>
                <AnimatedBar fraction={percent} color={BAR} />
              </View>
            );
          })}
        </Part>
      ) : null}

      {topExercises.length > 0 ? (
        <Part
          testID="progress-all-time-top-exercises"
          title="Top Exercises"
          subtitle="By total volume"
        >
          {topExercises.map((exercise, index) => (
            <View
              key={exercise.exerciseId}
              testID={`progress-all-time-top-exercise-${exercise.exerciseId}`}
              style={[styles.row, styles.rowRule]}
            >
              <Text style={styles.rowRank}>{index + 1}</Text>
              <Text style={[styles.rowName, styles.rowBody]} numberOfLines={2}>
                {exercise.exerciseName}
              </Text>
              <Text style={styles.rowValue}>
                {formatVolume(exercise.volumeKg, weightUnit)} {weightUnit}
              </Text>
            </View>
          ))}
        </Part>
      ) : null}

      {milestones.length > 0 ? (
        <Part testID="progress-all-time-milestones" title="Progress Highlights">
          {milestones.map((milestone) => (
            <View
              key={milestone.key}
              testID={`progress-all-time-milestone-${milestone.key}`}
              style={[styles.row, styles.rowRule]}
            >
              <Text style={[styles.rowLabel, styles.rowBody]}>{milestone.label}</Text>
              <Text style={styles.rowDate}>{formatShortDate(milestone.achievedAt)}</Text>
            </View>
          ))}
        </Part>
      ) : null}
    </>,
  );
}
