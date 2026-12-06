import { NO_RANGES, type RangeFor } from '../workouts/topSetRule';
import { useMemo, type ReactNode } from 'react';
import { ScrollView, View } from 'react-native';
import { HeroFigure } from '../design/StatStrip';
import { StatTiles, type StatTile } from '../design/StatTiles';
import { Text } from '../design/Text';
import { machineLine } from '../exercises/machineDetails';
import { formatWeightKg, fromKg } from '../lib/units';
import type { RootStackScreenProps } from '../navigation/types';
import type {
  ExerciseHistoryGroup,
  HistoricalSetWithExercise,
} from '../workouts/allExerciseHistoryQueries';
import { formatShortDate } from '../workouts/workoutFormat';
import type { WorkoutSummary } from '../workouts/workoutQueries';
import { computeLifetimeMilestones } from './allTimeMilestones';
import { computeLifetimeVolumeKg } from './lifetimeStats';
import type { LifetimeStats } from './lifetimeStats';
import { ProgressEmptyState } from './ProgressEmptyState';
import { progressStyles as styles } from './progressStyles';
import { computeTopSets } from './topSets';

type Navigation = RootStackScreenProps<'ProgressOverview'>['navigation'];

const TOP_RECORDS_LIMIT = 4;

interface Props {
  groups: ExerciseHistoryGroup[];
  /** The person's rep ranges, which each top set is judged in (topSetRanges.ts). */
  rangeFor?: RangeFor;
  history: HistoricalSetWithExercise[];
  completedWorkouts: WorkoutSummary[];
  lifetimeStats: LifetimeStats;
  totalCompletedSets: number;
  totalPRs: number;
  weightUnit: 'kg' | 'lb';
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
    <View testID={testID} style={[styles.part, styles.partInStack]}>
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

/** "212h" -- or "45m" under an hour. */
function hoursText(minutes: number): string {
  if (minutes < 60) return `${Math.round(minutes)}m`;
  return `${Math.floor(minutes / 60).toLocaleString()}h`;
}

/**
 * Overview's All Time (Harbir's ask, 2026-12-05: simpler, square widgets, no bar charts): a
 * lifetime view built entirely from data every other Progress section already fetches/derives --
 * no new query, no fabricated numbers. It leads with the workouts as its one big figure, then its
 * square widgets: sets, weight lifted, records and time trained; the heaviest lifts, each opening
 * its exercise; and the highlights with their dates.
 */
export function AllTimeSection({
  groups,
  rangeFor = NO_RANGES,
  history,
  completedWorkouts,
  lifetimeStats,
  totalCompletedSets,
  totalPRs,
  weightUnit,
  navigation,
  embedded = false,
}: Props) {
  // Its own scroll, or (embedded) its parts for the page's.
  const frame = (children: ReactNode) =>
    embedded ? (
      <View testID="progress-all-time-scroll" style={styles.allTimeStack}>
        {children}
      </View>
    ) : (
      <ScrollView
        keyboardDismissMode="on-drag"
        testID="progress-all-time-scroll"
        style={styles.sectionFill}
        contentContainerStyle={[styles.allTimeStack, { paddingBottom: 32 }]}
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

  const totals: StatTile[] = [
    {
      key: 'sets',
      testID: 'progress-all-time-stat-sets',
      label: 'Working sets',
      value: totalCompletedSets.toLocaleString(),
    },
    {
      key: 'volume',
      testID: 'progress-all-time-stat-volume',
      label: 'Weight lifted',
      value: formatVolume(totalVolumeKg, weightUnit),
      unit: weightUnit,
    },
    {
      key: 'prs',
      testID: 'progress-all-time-stat-prs',
      label: totalPRs === 1 ? 'Record' : 'Records',
      value: totalPRs.toLocaleString(),
      note: '1 rep maxes and best sets',
    },
    {
      key: 'time',
      testID: 'progress-all-time-stat-time',
      label: 'Time trained',
      value: hoursText(lifetimeStats.totalMinutes),
    },
  ];
  const lifts: StatTile[] = topRecords.map((record) => ({
    key: record.exerciseId,
    testID: `progress-all-time-pr-${record.exerciseId}`,
    label: record.exerciseName,
    value: `${formatWeight(record.weightKg, weightUnit)} ${weightUnit} × ${record.reps}`,
    // Which machine it was on, as the Exercise Library names it: gym and handle.
    note: machineLine(record),
    onPress: () =>
      navigation.navigate('ProgressExerciseDetail', {
        exerciseId: record.exerciseId,
        exerciseName: record.exerciseName,
      }),
  }));

  return frame(
    <>
      <HeroFigure
        testID="progress-all-time-stat-workouts"
        value={lifetimeStats.totalWorkouts.toLocaleString()}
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
      <StatTiles testID="progress-all-time-figures" tiles={totals} />
      {lifts.length > 0 ? (
        <StatTiles testID="progress-all-time-prs" title="Heaviest Lifts" tiles={lifts} />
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
