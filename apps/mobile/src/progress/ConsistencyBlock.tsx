import { StyleSheet, View } from 'react-native';
import { TextButton } from '../design/Button';
import { Text } from '../design/Text';
import { colors, fonts, spacing, typeScale } from '../design/theme';
import { withAlpha } from '../theme/accentColor';
import { computeWeeklyWorkoutCounts } from './trainingOverTime';

const WEEKS = 12;
/** The tallest bar. */
const CHART_HEIGHT = 56;
/** A week with no workouts: a stub on the baseline, so it reads as 0, not as missing. */
const ZERO_HEIGHT = 2;
// Magnitude in chalk (Meet Day), quieter than the one week that's chosen.
const BAR = withAlpha(colors.chalk, 0.45);

interface Props {
  workouts: { performedAt: string }[];
  /** How many days a week the person means to train; null when not set. */
  weeklyGoal: number | null;
  accentColor: string;
  /** Opens Workout History, where the workouts behind the figures are. */
  onOpenHistory: () => void;
  /** The week the page is showing (0 this week, 1 last week): its bar is in the accent. */
  selectedWeeksAgo?: number;
}

/**
 * Progress Overview's consistency, under This Week's hero (Meet Day -- Harbir's pick): workouts per
 * week over the last 12 weeks as a row of bars -- the weeks since the first workout, when that's
 * fewer -- from completed workouts only, the week the page shows in the accent and the rest in
 * chalk, with a hairline at the weekly goal when one is set. Then this week's workouts and the
 * weekly average, and how many of those weeks reached the goal. A quiet week is a stub at 0, never
 * skipped; a week before someone trained with Progresso is missing, never 0 -- no bar at all. The
 * workouts behind it are in Workout History.
 */
export function ConsistencyBlock({
  workouts,
  weeklyGoal,
  accentColor,
  onOpenHistory,
  selectedWeeksAgo = 0,
}: Props) {
  const allWeeks = computeWeeklyWorkoutCounts(workouts, WEEKS);
  // Only the weeks since the first workout count: a week before someone trained with Progresso
  // isn't a quiet week, it's missing -- never 0 -- so a new account isn't averaged over 12 weeks.
  const firstAt = workouts.reduce<number | null>((first, workout) => {
    const at = new Date(workout.performedAt).getTime();
    return first === null || at < first ? at : first;
  }, null);
  const counted = allWeeks.map(
    (_, i) =>
      firstAt === null ||
      i === allWeeks.length - 1 ||
      new Date(allWeeks[i + 1].weekStart).getTime() > firstAt,
  );
  const points = allWeeks.filter((_, i) => counted[i]);
  const weeks = points.length;
  const metGoal =
    weeklyGoal !== null ? points.filter((point) => point.value >= weeklyGoal).length : null;
  const thisWeek = points[points.length - 1]?.value ?? 0;
  const average =
    Math.round((points.reduce((sum, point) => sum + point.value, 0) / weeks) * 10) / 10;
  const tallest = Math.max(1, weeklyGoal ?? 0, ...points.map((point) => point.value));
  const selected = allWeeks.length - 1 - selectedWeeksAgo;

  return (
    <View testID="progress-consistency" style={styles.block}>
      <View style={styles.head}>
        <Text style={styles.caption}>Workouts a week</Text>
        <TextButton
          testID="progress-consistency-history"
          label="Workout History"
          onPress={onOpenHistory}
          accessibilityLabel="See the workouts in Workout History"
        />
      </View>

      <View
        testID="progress-consistency-bars"
        style={styles.chart}
        accessible
        accessibilityLabel={`Workouts a week, the last ${weeks} ${weeks === 1 ? 'week' : 'weeks'}, oldest first: ${points
          .map((point) => point.value)
          .join(', ')}`}
      >
        {weeklyGoal !== null ? (
          <View
            testID="progress-consistency-goal-line"
            style={[styles.goal, { bottom: (weeklyGoal / tallest) * CHART_HEIGHT }]}
          />
        ) : null}
        {allWeeks.map((point, i) => (
          <View key={point.weekStart} style={styles.slot}>
            {counted[i] ? (
              <View
                testID={i === selected ? 'progress-consistency-selected' : undefined}
                style={[
                  styles.bar,
                  {
                    height:
                      point.value > 0
                        ? Math.max(ZERO_HEIGHT * 2, (point.value / tallest) * CHART_HEIGHT)
                        : ZERO_HEIGHT,
                    backgroundColor:
                      i === selected ? accentColor : point.value > 0 ? BAR : colors.hairlineStrong,
                  },
                ]}
              />
            ) : null}
          </View>
        ))}
      </View>

      <Text style={styles.line}>
        <Text testID="progress-consistency-this-week" style={styles.figure}>
          {thisWeek}
        </Text>{' '}
        this week ·{' '}
        <Text testID="progress-consistency-average" style={styles.figure}>
          {average}
        </Text>{' '}
        on average
      </Text>
      <Text testID="progress-consistency-goal" style={styles.caption}>
        {weeks === 1
          ? metGoal !== null
            ? `Your goal is ${weeklyGoal} a week`
            : 'Workouts this week'
          : metGoal !== null
            ? `${metGoal} of the last ${weeks} weeks reached your goal of ${weeklyGoal} a week`
            : `Workouts a week, the last ${weeks} weeks`}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  block: {
    gap: spacing.sm,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  chart: {
    height: CHART_HEIGHT,
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.xs,
  },
  // The weekly goal: a hairline across the bars at its height.
  goal: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.hairlineStrong,
  },
  slot: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  bar: {
    borderRadius: 2,
  },
  line: {
    ...typeScale.subhead,
    color: colors.textSecondary,
  },
  figure: {
    fontFamily: fonts.mono,
    color: colors.textPrimary,
  },
  caption: {
    ...typeScale.footnote,
    color: colors.textMuted,
  },
});
