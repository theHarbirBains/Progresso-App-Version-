import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { StatBlock } from '../design/StatBlock';
import { Text } from '../design/Text';
import { widgetGap } from '../design/theme';
import { progressStyles as styles } from './progressStyles';
import { computeWeeklyWorkoutCounts } from './trainingOverTime';
import { ProgressCardHeader } from './ProgressCardHeader';

const WEEKS = 12;

interface Props {
  workouts: { performedAt: string }[];
  /** How many days a week the person means to train; null when not set. */
  weeklyGoal: number | null;
  accentColor: string;
  /** Opens Workout History, where the workouts behind the figures are. */
  onOpenHistory: () => void;
}

/**
 * Progress Overview's consistency: workouts per week over the last 12 weeks -- or the weeks since
 * the first workout, when that's fewer -- from completed workouts only, with how many of those
 * weeks reached the weekly goal when one is set, then this week's workouts and the weekly average
 * as two figures (no line graph). A quiet week is a zero, never skipped; the workouts behind it are
 * in Workout History.
 */
export function ConsistencyBlock({ workouts, weeklyGoal, accentColor, onOpenHistory }: Props) {
  const allWeeks = computeWeeklyWorkoutCounts(workouts, WEEKS);
  // Only the weeks since the first workout count: a week before someone trained with Progresso
  // isn't a quiet week, it's missing -- never 0 -- so a new account isn't averaged over 12 weeks.
  const firstAt = workouts.reduce<number | null>((first, workout) => {
    const at = new Date(workout.performedAt).getTime();
    return first === null || at < first ? at : first;
  }, null);
  const points =
    firstAt === null
      ? allWeeks
      : allWeeks.filter(
          (_, i) =>
            i === allWeeks.length - 1 || new Date(allWeeks[i + 1].weekStart).getTime() > firstAt,
        );
  const weeks = points.length;
  const metGoal =
    weeklyGoal !== null ? points.filter((point) => point.value >= weeklyGoal).length : null;
  const thisWeek = points[points.length - 1]?.value ?? 0;
  const average =
    Math.round((points.reduce((sum, point) => sum + point.value, 0) / weeks) * 10) / 10;

  return (
    <View testID="progress-consistency" style={styles.overviewCard}>
      <ProgressCardHeader
        title="Consistency"
        subtitleTestID="progress-consistency-goal"
        subtitle={
          weeks === 1
            ? metGoal !== null
              ? `Your goal is ${weeklyGoal} a week`
              : 'Workouts this week'
            : metGoal !== null
              ? `${metGoal} of the last ${weeks} weeks reached your goal of ${weeklyGoal} a week`
              : `Workouts a week, the last ${weeks} weeks`
        }
        action={
          <TouchableOpacity
            testID="progress-consistency-history"
            onPress={onOpenHistory}
            accessibilityRole="button"
            accessibilityLabel="See the workouts in Workout History"
          >
            <Text style={[styles.viewAllText, { color: accentColor }]}>Workouts</Text>
          </TouchableOpacity>
        }
      />
      <View style={local.figures}>
        <StatBlock
          testID="progress-consistency-this-week"
          value={String(thisWeek)}
          label="This Week"
          valueColor={accentColor}
        />
        <StatBlock
          testID="progress-consistency-average"
          value={String(average)}
          label="Weekly Average"
        />
      </View>
    </View>
  );
}

const local = StyleSheet.create({
  figures: {
    flexDirection: 'row',
    gap: widgetGap,
  },
});
