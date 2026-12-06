import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { haptic } from '../design/haptics';
import { IconButton } from '../design/IconButton';
import { Skeleton } from '../design/Skeleton';
import { HeroFigure } from '../design/StatStrip';
import { StatTiles, type StatTile } from '../design/StatTiles';
import { Text } from '../design/Text';
import { WeekStrip } from '../design/WeekStrip';
import { colors, radii, spacing, typeScale } from '../design/theme';
import { addDays } from '../lib/dayKey';
import { formatWeightKg } from '../lib/units';
import { useMembership } from '../membership/useMembership';
import { COMPARISON_WEEKS, MAIN_LIFTS, type WeeklySummary } from './weeklySummary';
import type { WeekSummaries } from './useWeeklySummaries';
import { shareDisplayNames } from '../sharing/shareNames';
import { TopSetsCycle } from './TopSetsCycle';

type Week = 'thisWeek' | 'lastWeek';

interface Props {
  /** Null while the weeks are read. */
  summaries: WeekSummaries | null;
  error: string | null;
  weightUnit: 'kg' | 'lb';
  /** The finished workouts, for which days of the week shown were trained. */
  workouts?: readonly { performedAt: string }[];
  now?: Date;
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

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** Monday to Sunday: whether a workout was finished that day. */
function trainedDays(
  range: { start: Date; end: Date },
  workouts: readonly { performedAt: string }[],
): boolean[] {
  const days = Array.from({ length: 7 }, () => false);
  for (const workout of workouts) {
    const at = new Date(workout.performedAt);
    if (at < range.start || at >= range.end) continue;
    const start = new Date(
      range.start.getFullYear(),
      range.start.getMonth(),
      range.start.getDate(),
    );
    const day = new Date(at.getFullYear(), at.getMonth(), at.getDate());
    const index = Math.round((day.getTime() - start.getTime()) / 86_400_000);
    if (index >= 0 && index < 7) days[index] = true;
  }
  return days;
}

/** "Trained Monday and Thursday" -- what VoiceOver hears for the week's days. */
function daysSpoken(range: { start: Date }, days: readonly boolean[]): string {
  const names = days.flatMap((trained, i) =>
    trained ? [DAY_NAMES[addDays(range.start, i).getDay()]!] : [],
  );
  if (names.length === 0) return 'No workout days';
  const list =
    names.length === 1
      ? names[0]
      : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
  return `Trained ${list}`;
}

/** The week's square widgets: its training, its top sets and (with Nutrition) its eating. */
function SummaryTiles({
  summary,
  before,
  week,
  weightUnit,
}: {
  summary: WeeklySummary;
  /** Last week's, to say this week's against; nothing for last week itself. */
  before: WeeklySummary | null;
  week: Week;
  weightUnit: 'kg' | 'lb';
}) {
  // Nutrition's widgets only with a membership that includes it.
  const membership = useMembership();
  if (summary.isEmpty) {
    return (
      <Text testID="weekly-summary-empty" style={styles.empty}>
        {week === 'thisWeek' ? 'Nothing logged yet this week.' : 'Nothing was logged last week.'}
      </Text>
    );
  }
  const { training, nutrition, muscleGroups, strength } = summary;
  const trained = muscleGroups.filter((group) => group.sets > 0);
  const most = trained[0];
  const trainingTiles: StatTile[] = [
    {
      key: 'workouts',
      testID: 'weekly-summary-workouts',
      label: training.workouts === 1 ? 'Workout' : 'Workouts',
      value: String(training.workouts),
      note: before ? `${before.training.workouts} last week` : null,
    },
    {
      key: 'sets',
      testID: 'weekly-summary-sets',
      label: 'Working sets',
      value: String(training.sets),
      note: before ? `${before.training.sets} last week` : null,
    },
    ...(trained.length > 0
      ? [
          {
            key: 'muscles',
            testID: 'weekly-summary-muscles',
            label: 'Muscle groups',
            value: String(trained.length),
            note: most ? `Most: ${most.label}, ${count(most.sets, 'set', 'sets')}` : null,
          },
        ]
      : []),
  ];
  // Every exercise's top set that week, under its everyday name (two that would read the same keep
  // what tells them apart) -- MAIN_LIFTS of them in view at a time, the rest taking turns.
  const names = shareDisplayNames(strength.map((lift) => lift.exerciseName));
  const lifts: StatTile[] = strength.map((lift, index) => ({
    key: lift.exerciseId,
    testID: `weekly-summary-lift-${lift.exerciseId}`,
    label: names[index] ?? lift.exerciseName,
    value: liftText(lift.top, weightUnit),
    note: lift.previousBest
      ? `Before: ${liftText(lift.previousBest, weightUnit)}`
      : `First in ${COMPARISON_WEEKS} weeks`,
  }));
  const eating: StatTile[] =
    nutrition.loggedDays === 0
      ? []
      : [
          {
            key: 'calories',
            testID: 'weekly-summary-avg-calories',
            label: 'Avg calories',
            value: nutrition.avgCalories!.toLocaleString(),
            note:
              nutrition.daysWithinCalories !== null
                ? `${nutrition.daysWithinCalories} of ${count(nutrition.loggedDays, 'day', 'days')} on target`
                : count(nutrition.loggedDays, 'day logged', 'days logged'),
          },
          {
            key: 'protein',
            testID: 'weekly-summary-avg-protein',
            label: 'Avg protein',
            value: String(nutrition.avgProteinG),
            unit: 'g',
            note:
              nutrition.daysProteinMet !== null
                ? `${nutrition.daysProteinMet} of ${count(nutrition.loggedDays, 'day', 'days')} on target`
                : null,
          },
        ];

  return (
    <>
      <StatTiles testID="weekly-summary-training" tiles={trainingTiles} />
      {lifts.length > 0 ? (
        <TopSetsCycle
          key={week}
          testID="weekly-summary-strength"
          title="Top Sets"
          tiles={lifts}
          shown={MAIN_LIFTS}
        />
      ) : null}
      {membership.nutrition ? (
        eating.length > 0 ? (
          <StatTiles testID="weekly-summary-nutrition" title="Nutrition" tiles={eating} />
        ) : (
          <Text testID="weekly-summary-no-food" style={styles.empty}>
            No food logged.
          </Text>
        )
      ) : null}
    </>
  );
}

/**
 * Progress Overview's This Week (Harbir's ask, 2026-12-05: simpler, no bar charts, square widgets):
 * this week so far, or last week, Monday to Sunday, in plain numbers. It leads with the week's
 * workout days against the weekly goal as the page's one big figure, with arrows to step between
 * the two weeks, and the week's days under it -- each trained one filled in the accent; then its
 * square widgets: workouts and working sets against last week, the muscle groups trained, the main
 * lifts' top sets against their best in the weeks before, and with Nutrition the average calories
 * and protein. It says what happened, never why, and never judges it.
 */
export function WeeklySummaryBlock({
  summaries,
  error,
  weightUnit,
  workouts = [],
  now = new Date(),
}: Props) {
  const [week, setWeek] = useState<Week>('thisWeek');
  const shown = summaries?.[week];
  const step = (to: Week) => {
    if (to === week) return;
    haptic('selection');
    setWeek(to);
  };
  const training = shown?.summary.training;
  const range = shown?.range;
  const days = useMemo(() => (range ? trainedDays(range, workouts) : null), [range, workouts]);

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
        <View style={styles.hero}>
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
          {days ? (
            <WeekStrip
              testID="weekly-summary-days"
              week={days}
              weekStart={shown.range.start}
              now={now}
              spoken={daysSpoken(shown.range, days)}
            />
          ) : null}
        </View>
      )}

      {shown && !error ? (
        <SummaryTiles
          summary={shown.summary}
          before={week === 'thisWeek' ? (summaries?.lastWeek.summary ?? null) : null}
          week={week}
          weightUnit={weightUnit}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  block: {
    gap: spacing.xl,
  },
  loading: {
    gap: spacing.sm,
  },
  hero: {
    gap: spacing.lg,
  },
  heroLabel: {
    ...typeScale.footnote,
    color: colors.textSecondary,
  },
  arrows: {
    flexDirection: 'row',
    marginRight: -spacing.sm,
  },
  empty: {
    ...typeScale.subhead,
    color: colors.textSecondary,
  },
});
