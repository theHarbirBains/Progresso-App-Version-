import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { Part } from '../design/Part';
import { RecordMark } from '../design/RecordMark';
import { Text } from '../design/Text';
import { colors, radii, spacing, typeScale } from '../design/theme';
import { MUSCLE_GROUP_LABELS } from '../exercises/muscleGroups';
import { formatWeightKg, fromKg } from '../lib/units';
import { useAppTheme } from '../theme/appThemeContext';
import type { HistoricalSetWithExercise } from '../workouts/exerciseHistoryGrouping';
import type { RangeFor } from '../workouts/topSetRule';
import {
  daysAgo,
  mostTrainedSince,
  recentPRs,
  thisWeekAgainstLast,
  weeklyAverage,
  weeklyWorkouts,
  type WeekFigures,
} from './clientInsights';

const CHART_HEIGHT = 96;

/**
 * A client's Overview, for their trainer (Harbir's ask, 2026-12-05: everything with a purpose):
 * how consistent they've been (their workouts in each of the last eight weeks, and their average),
 * this week against last (workouts, sets, volume), the PRs they've set in the last 30 days, and
 * the muscles they've trained most in that time -- each worked out from the history the page has
 * read already.
 */
export function ClientOverview({
  workouts,
  history,
  rangeFor,
  weightUnit,
  now: nowProp,
}: {
  workouts: { performedAt: string }[];
  history: HistoricalSetWithExercise[];
  rangeFor: RangeFor;
  weightUnit: 'kg' | 'lb';
  now?: Date;
}) {
  const { accent } = useAppTheme().accent;
  // One moment for the whole overview (a test can fix it).
  const now = useMemo(() => nowProp ?? new Date(), [nowProp]);
  const weeks = useMemo(() => weeklyWorkouts(workouts, 8, now), [workouts, now]);
  const average = weeklyAverage(weeks);
  const compare = useMemo(
    () => thisWeekAgainstLast(workouts, history, now),
    [workouts, history, now],
  );
  const monthAgo = useMemo(() => daysAgo(29, now), [now]);
  const prs = useMemo(() => recentPRs(history, rangeFor, monthAgo), [history, rangeFor, monthAgo]);
  const muscles = useMemo(() => mostTrainedSince(history, monthAgo), [history, monthAgo]);
  const tallest = Math.max(1, ...weeks.map((week) => week.value));
  const busiest = Math.max(1, ...muscles.map((muscle) => muscle.sets));

  return (
    <View testID="client-overview" style={styles.parts}>
      <Part title="Last 8 Weeks" first testID="client-overview-weeks">
        <View
          style={styles.chart}
          accessible
          accessibilityLabel={`Workouts each week: ${weeks.map((w) => w.value).join(', ')}, this week last`}
        >
          {weeks.map((week, i) => {
            const current = i === weeks.length - 1;
            const height =
              week.value === 0 ? 2 : Math.max(6, (week.value / tallest) * CHART_HEIGHT);
            return (
              <View key={week.weekStart} style={styles.column}>
                <Text style={[styles.columnValue, week.value === 0 && styles.muted]}>
                  {week.value}
                </Text>
                <View style={styles.barTrack}>
                  <View
                    testID={`client-overview-week-${i}`}
                    style={[
                      styles.bar,
                      { height, backgroundColor: current ? accent : colors.chalk },
                      !current && styles.pastBar,
                      week.value === 0 && styles.emptyBar,
                    ]}
                  />
                </View>
                <Text style={[styles.columnLabel, current && { color: accent }]}>
                  {current ? 'Now' : shortDay(week.weekStart)}
                </Text>
              </View>
            );
          })}
        </View>
        <Text testID="client-overview-average" style={styles.caption}>
          {average === null ? ' ' : `${average} workouts a week on average`}
        </Text>
      </Part>

      <Part title="This Week" testID="client-overview-this-week">
        <View style={styles.compare}>
          <Compare
            testID="client-overview-workouts"
            label="Workouts"
            value={compare.thisWeek.workouts.toLocaleString()}
            last={compare.lastWeek.workouts.toLocaleString()}
          />
          <Compare
            testID="client-overview-sets"
            label="Sets"
            value={compare.thisWeek.sets.toLocaleString()}
            last={compare.lastWeek.sets.toLocaleString()}
            divided
          />
          <Compare
            testID="client-overview-volume"
            label={`Volume (${weightUnit})`}
            value={volume(compare.thisWeek, weightUnit)}
            last={volume(compare.lastWeek, weightUnit)}
            divided
          />
        </View>
      </Part>

      <Part title="PRs · Last 30 Days" testID="client-overview-prs">
        {prs.length === 0 ? (
          <Text style={styles.empty}>No PRs in the last 30 days.</Text>
        ) : (
          prs.map((pr, i) => (
            <View
              key={`${pr.exerciseId}-${pr.performedAt}`}
              testID={`client-overview-pr-${pr.exerciseId}`}
              style={[styles.row, i > 0 && styles.divider]}
            >
              <View style={styles.rowBody}>
                <Text style={styles.rowTitle} numberOfLines={1}>
                  {pr.exerciseName}
                </Text>
                <Text style={styles.rowDetail}>{shortDay(pr.performedAt)}</Text>
              </View>
              <Text style={styles.rowFigure}>
                {formatWeightKg(pr.weightKg, weightUnit)} {weightUnit} × {pr.reps}
              </Text>
              <RecordMark kind="PR" color={accent} />
            </View>
          ))
        )}
      </Part>

      <Part title="Most Trained · Last 30 Days" testID="client-overview-muscles">
        {muscles.length === 0 ? (
          <Text style={styles.empty}>Nothing trained in the last 30 days.</Text>
        ) : (
          muscles.map((muscle, i) => (
            <View
              key={muscle.group}
              testID={`client-overview-muscle-${muscle.group}`}
              style={[styles.muscle, i > 0 && styles.divider]}
            >
              <Text style={styles.muscleName} numberOfLines={1}>
                {MUSCLE_GROUP_LABELS[muscle.group]}
              </Text>
              <View style={styles.muscleTrack}>
                <View style={[styles.muscleBar, { width: `${(muscle.sets / busiest) * 100}%` }]} />
              </View>
              <Text style={styles.muscleSets}>
                {muscle.sets} {muscle.sets === 1 ? 'set' : 'sets'}
              </Text>
            </View>
          ))
        )}
      </Part>
    </View>
  );
}

function Compare({
  label,
  value,
  last,
  divided = false,
  testID,
}: {
  label: string;
  value: string;
  last: string;
  divided?: boolean;
  testID?: string;
}) {
  return (
    <View
      testID={testID}
      style={[styles.figure, divided && styles.figureDivided]}
      accessible
      accessibilityLabel={`${value} ${label} this week, ${last} last week`}
    >
      <Text
        style={styles.figureValue}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.75}
      >
        {value}
      </Text>
      <Text style={styles.figureLabel}>{label}</Text>
      <Text style={styles.figureLast}>Last week {last}</Text>
    </View>
  );
}

function volume(week: WeekFigures, unit: 'kg' | 'lb'): string {
  return Math.round(fromKg(week.volumeKg, unit)).toLocaleString();
}

/** "Nov 3": a week's Monday, or a day. */
function shortDay(iso: string): string {
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

const styles = StyleSheet.create({
  parts: {
    gap: spacing.sm,
  },
  chart: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: spacing.xs,
  },
  column: {
    flex: 1,
    alignItems: 'center',
    gap: spacing.xs,
  },
  columnValue: {
    ...typeScale.figureS,
    color: colors.textPrimary,
  },
  muted: {
    color: colors.textMuted,
  },
  barTrack: {
    height: CHART_HEIGHT,
    width: '100%',
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  bar: {
    width: '62%',
    borderRadius: radii.sm,
    borderCurve: 'continuous',
  },
  pastBar: {
    opacity: 0.72,
  },
  emptyBar: {
    backgroundColor: colors.hairlineStrong,
    opacity: 1,
  },
  columnLabel: {
    ...typeScale.caption,
    color: colors.textMuted,
  },
  caption: {
    ...typeScale.footnote,
    color: colors.textSecondary,
    textAlign: 'center',
    marginTop: spacing.md,
  },
  compare: {
    flexDirection: 'row',
  },
  figure: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  figureDivided: {
    borderLeftWidth: StyleSheet.hairlineWidth,
    borderLeftColor: colors.hairline,
  },
  figureValue: {
    ...typeScale.figureL,
    color: colors.textPrimary,
  },
  figureLabel: {
    ...typeScale.footnote,
    color: colors.textSecondary,
  },
  figureLast: {
    ...typeScale.caption,
    color: colors.textMuted,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.md,
  },
  divider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairline,
  },
  rowBody: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  rowTitle: {
    ...typeScale.headline,
    color: colors.textPrimary,
  },
  rowDetail: {
    ...typeScale.footnote,
    color: colors.textMuted,
  },
  rowFigure: {
    ...typeScale.figureM,
    color: colors.textPrimary,
  },
  empty: {
    ...typeScale.subhead,
    color: colors.textMuted,
    textAlign: 'center',
    paddingVertical: spacing.md,
  },
  muscle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
  },
  muscleName: {
    ...typeScale.subhead,
    color: colors.textPrimary,
    width: 104,
  },
  muscleTrack: {
    flex: 1,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.hairline,
    overflow: 'hidden',
  },
  muscleBar: {
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.chalk,
  },
  muscleSets: {
    ...typeScale.figureS,
    color: colors.textSecondary,
    minWidth: 52,
    textAlign: 'right',
  },
});
