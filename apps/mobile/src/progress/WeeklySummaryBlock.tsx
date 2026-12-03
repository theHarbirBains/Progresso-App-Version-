import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { haptic } from '../design/haptics';
import { IconButton } from '../design/IconButton';
import { Skeleton } from '../design/Skeleton';
import { HeroFigure, StatStrip, type StripFigure } from '../design/StatStrip';
import { Text } from '../design/Text';
import { colors, radii, spacing, typeScale } from '../design/theme';
import { ExercisePhoto } from '../exercises/ExercisePhoto';
import { machineLine } from '../exercises/machineDetails';
import { formatWeightKg } from '../lib/units';
import { COMPARISON_WEEKS, type WeeklySummary } from './weeklySummary';
import type { WeekSummaries } from './useWeeklySummaries';
import { useMembership } from '../membership/useMembership';
import { wholeFigureText } from '../nutrition/wholeFigures';

type Week = 'thisWeek' | 'lastWeek';

interface Props {
  /** Null while the weeks are read. */
  summaries: WeekSummaries | null;
  error: string | null;
  weightUnit: 'kg' | 'lb';
  /** Under the hero: the weeks around the one shown (ConsistencyBlock), given how long ago it was. */
  weeks?: (weeksAgo: number) => ReactNode;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "Oct 13 – 19", or "Sep 29 – Oct 5" across a month. */
export function weekLabel(range: { start: Date; end: Date }): string {
  const last = new Date(range.end.getFullYear(), range.end.getMonth(), range.end.getDate() - 1);
  const first = `${MONTHS[range.start.getMonth()]} ${range.start.getDate()}`;
  return last.getMonth() === range.start.getMonth()
    ? `${first} – ${last.getDate()}`
    : `${first} – ${MONTHS[last.getMonth()]} ${last.getDate()}`;
}

function count(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

function liftText(lift: { weightKg: number; reps: number }, unit: 'kg' | 'lb'): string {
  return `${formatWeightKg(lift.weightKg, unit)} ${unit} × ${lift.reps}`;
}

/** One of the summary's parts: a section on a hairline, its plain title, then its figures. */
function Part({ title, testID, children }: { title: string; testID: string; children: ReactNode }) {
  return (
    <View testID={testID} style={styles.part}>
      <Text style={styles.partTitle} accessibilityRole="header">
        {title}
      </Text>
      {children}
    </View>
  );
}

/**
 * A line of a part: what on the left, its figures on the right. A lift's line leads with its
 * exercise's photo and names its gym and handle (`subtitle`), as the Exercise Library does.
 */
function Line({
  label,
  value,
  detail,
  leading,
  subtitle,
  testID,
}: {
  label: string;
  value: string;
  detail?: string;
  leading?: ReactNode;
  subtitle?: string | null;
  testID: string;
}) {
  return (
    <View
      testID={testID}
      style={[styles.line, styles.lineRule]}
      // A line holding a photo to open keeps it reachable on its own; otherwise it reads as one.
      accessible={!leading}
      accessibilityLabel={[label, subtitle, value, detail].filter(Boolean).join(', ')}
    >
      {leading}
      <View style={styles.lineLabel}>
        <Text style={styles.lineTitle} numberOfLines={1}>
          {label}
        </Text>
        {subtitle ? (
          <Text testID={`${testID}-machine`} style={styles.lineDetail} numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
        {detail ? <Text style={styles.lineDetail}>{detail}</Text> : null}
      </View>
      <Text style={styles.lineValue}>{value}</Text>
    </View>
  );
}

function SummaryBody({
  summary,
  week,
  weightUnit,
}: {
  summary: WeeklySummary;
  week: Week;
  weightUnit: 'kg' | 'lb';
}) {
  // Nutrition's part only with a membership that includes it.
  const membership = useMembership();
  if (summary.isEmpty) {
    return (
      <Text testID="weekly-summary-empty" style={styles.empty}>
        {week === 'thisWeek' ? 'Nothing logged yet this week.' : 'Nothing was logged last week.'}
      </Text>
    );
  }
  const { training, nutrition, muscleGroups, strength } = summary;
  const eating: StripFigure[] =
    nutrition.loggedDays === 0
      ? []
      : [
          {
            testID: 'weekly-summary-avg-calories',
            value: nutrition.avgCalories!.toLocaleString(),
            label: 'Avg calories',
          },
          {
            testID: 'weekly-summary-avg-protein',
            value: `${nutrition.avgProteinG}g`,
            label: 'Avg protein',
          },
          ...(nutrition.daysWithinCalories !== null
            ? [
                {
                  testID: 'weekly-summary-calorie-days',
                  value: `${nutrition.daysWithinCalories} of ${nutrition.loggedDays}`,
                  label: 'On calories',
                },
              ]
            : []),
          ...(nutrition.daysProteinMet !== null
            ? [
                {
                  testID: 'weekly-summary-protein-days',
                  value: `${nutrition.daysProteinMet} of ${nutrition.loggedDays}`,
                  label: 'On protein',
                },
              ]
            : []),
        ];

  return (
    <>
      <StatStrip
        testID="weekly-summary-training"
        figures={[
          {
            testID: 'weekly-summary-workouts',
            value: String(training.workouts),
            label: training.workouts === 1 ? 'Workout' : 'Workouts',
          },
          { testID: 'weekly-summary-sets', value: String(training.sets), label: 'Sets' },
        ]}
      />

      {membership.nutrition ? (
        <Part title="Nutrition" testID="weekly-summary-nutrition">
          {nutrition.loggedDays === 0 ? (
            <Text testID="weekly-summary-no-food" style={styles.empty}>
              No food logged.
            </Text>
          ) : (
            <>
              <StatStrip figures={eating} />
              <Text testID="weekly-summary-logged-days" style={styles.note}>
                Out of {count(nutrition.loggedDays, 'day', 'days')} with food logged
                {nutrition.budget
                  ? ` · ${wholeFigureText(nutrition.budget.consumed)} of ${wholeFigureText(nutrition.budget.target)} cal for the week`
                  : ''}
              </Text>
            </>
          )}
        </Part>
      ) : null}

      {muscleGroups.length > 0 ? (
        <Part title="Muscle Groups" testID="weekly-summary-muscle-groups">
          {muscleGroups.map((group) => (
            <Line
              key={group.group}
              testID={`weekly-summary-group-${group.group}`}
              label={group.label}
              value={count(group.sets, 'set', 'sets')}
              detail={`${COMPARISON_WEEKS}-week avg ${group.averageSets}`}
            />
          ))}
        </Part>
      ) : null}

      {strength.length > 0 ? (
        <Part title="Strength" testID="weekly-summary-strength">
          {strength.map((lift) => (
            <Line
              key={lift.exerciseId}
              testID={`weekly-summary-lift-${lift.exerciseId}`}
              label={lift.exerciseName}
              leading={
                <ExercisePhoto
                  testID={`weekly-summary-lift-${lift.exerciseId}-photo`}
                  uri={lift.photoUrl}
                  name={lift.exerciseName}
                  size={36}
                />
              }
              subtitle={machineLine(lift)}
              value={liftText(lift.top, weightUnit)}
              detail={
                lift.previousBest
                  ? `Best of the ${COMPARISON_WEEKS} weeks before: ${liftText(lift.previousBest, weightUnit)}`
                  : `First in ${COMPARISON_WEEKS} weeks`
              }
            />
          ))}
        </Part>
      ) : null}
    </>
  );
}

/**
 * Progress Overview's This Week (Meet Day -- Harbir's pick, a big figure and 12 weeks of bars):
 * this week so far, or last week, Monday to Sunday, in plain numbers. It leads with the week's
 * workout days against the weekly goal as the page's one big figure, with arrows to step between
 * the two weeks; under it the weeks around it (`weeks`, ConsistencyBlock's bars, the week shown in
 * the accent); then the workouts and sets in a strip, nutrition (averages over the days food was
 * logged, the days within the calorie target and on protein, the week's calorie budget), the sets
 * per muscle group against the weeks before, and the main lifts' top sets against their best in
 * the weeks before -- each a section on a hairline. It says what happened, never why, and never
 * judges it. It sits on Progress's page, so it's sections, never cards.
 */
export function WeeklySummaryBlock({ summaries, error, weightUnit, weeks }: Props) {
  const [week, setWeek] = useState<Week>('thisWeek');
  const shown = summaries?.[week];
  const step = (to: Week) => {
    if (to === week) return;
    haptic('selection');
    setWeek(to);
  };
  const training = shown?.summary.training;

  return (
    <View testID="weekly-summary" style={styles.block}>
      {error ? (
        <Text testID="weekly-summary-error" style={styles.empty}>
          {error}
        </Text>
      ) : !shown || !training ? (
        <View
          testID="weekly-summary-loading"
          style={styles.loading}
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel="Loading"
        >
          <Skeleton width={132} height={36} radius={radii.sm} />
          <Skeleton width={180} height={14} radius={radii.sm} />
        </View>
      ) : (
        <HeroFigure
          testID="weekly-summary-workout-days"
          value={String(training.workoutDays)}
          tail={training.goalDays !== null ? ` of ${training.goalDays}` : undefined}
          label={
            <Text style={styles.heroLabel}>
              {training.workoutDays === 1 ? 'Workout day' : 'Workout days'}
              {' · '}
              <Text testID="weekly-summary-dates">{weekLabel(shown.range)}</Text>
            </Text>
          }
          beside={
            <View style={styles.arrows}>
              <IconButton
                bare
                testID="weekly-summary-week-lastWeek"
                icon="chevron-left"
                onPress={() => step('lastWeek')}
                disabled={week === 'lastWeek'}
                accessibilityLabel="Last week"
              />
              <IconButton
                bare
                testID="weekly-summary-week-thisWeek"
                icon="chevron-right"
                onPress={() => step('thisWeek')}
                disabled={week === 'thisWeek'}
                accessibilityLabel="This week"
              />
            </View>
          }
        />
      )}

      {weeks ? weeks(week === 'lastWeek' ? 1 : 0) : null}

      {shown && !error ? (
        <SummaryBody summary={shown.summary} week={week} weightUnit={weightUnit} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  block: {
    gap: spacing.lg,
  },
  loading: {
    gap: spacing.sm,
  },
  heroLabel: {
    ...typeScale.footnote,
    color: colors.textSecondary,
  },
  arrows: {
    flexDirection: 'row',
    marginRight: -spacing.sm,
  },
  // A section of the summary on a hairline, its title plain (title3), as Workout Detail's.
  part: {
    gap: spacing.sm,
    paddingTop: spacing.lg,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairlineStrong,
  },
  partTitle: {
    ...typeScale.title3,
    color: colors.textPrimary,
  },
  note: {
    ...typeScale.footnote,
    color: colors.textMuted,
  },
  empty: {
    ...typeScale.subhead,
    color: colors.textSecondary,
  },
  line: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    minHeight: 52,
    paddingVertical: spacing.sm,
  },
  lineRule: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairline,
  },
  lineLabel: {
    flex: 1,
  },
  lineTitle: {
    ...typeScale.headline,
    color: colors.textPrimary,
  },
  lineDetail: {
    ...typeScale.footnote,
    color: colors.textMuted,
    marginTop: 2,
  },
  lineValue: {
    ...typeScale.figureM,
    color: colors.textPrimary,
  },
});
