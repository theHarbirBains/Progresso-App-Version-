import { useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useAuth } from '../auth/AuthProvider';
import { TextButton } from '../design/Button';
import { ListRow } from '../design/ListRow';
import { SegmentedControl } from '../design/SegmentedControl';
import { SkeletonRows } from '../design/Skeleton';
import { StatTiles } from '../design/StatTiles';
import { Text } from '../design/Text';
import { colors, spacing, typeScale } from '../design/theme';
import { dayFromKey, dayKey } from '../lib/dayKey';
import { fetchIntakeForRange, type Intake } from '../nutrition/foodLogQueries';
import { useNutritionGoals } from '../nutrition/NutritionGoalsProvider';
import { wholeFigure, wholeFigureText } from '../nutrition/wholeFigures';
import { progressStyles } from './progressStyles';
import { CrossFade, useSlideFrom } from '../design/CrossFade';
import { useShown } from '../design/useInView';

type Range = 'week' | 'month' | 'quarter' | 'all';

/** Each range's days, up to and including today -- every day there is, for All Time. */
const RANGES: { label: string; value: Range; days: number | null }[] = [
  { label: 'Week', value: 'week', days: 7 },
  { label: 'Month', value: 'month', days: 30 },
  { label: '3 Months', value: 'quarter', days: 90 },
  { label: 'All Time', value: 'all', days: null },
];
/** The ranges left to right, so a switch comes in from the side it's on. */
const RANGE_ORDER = RANGES.map((r) => r.value);

/** A day's calories count as on target when no more than this share off it. */
const TOLERANCE = 0.1;

/** The macros' widgets, in the Nutrition screen's order. */
const MACROS = [
  { key: 'protein', label: 'Protein' },
  { key: 'carbs', label: 'Carbs' },
  { key: 'fat', label: 'Fat' },
] as const;

export interface NutritionDay {
  key: string;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  /** The daily calorie target; null with none. */
  calorieTarget: number | null;
}

/**
 * The days with food logged, newest first, each with the calorie target in force that day --
 * the daily target. Pure.
 */
export function nutritionDays(
  logs: Intake[],
  targetFor: (key: string) => number | null,
): NutritionDay[] {
  const byDay = new Map<
    string,
    { calories: number; proteinG: number; carbsG: number; fatG: number }
  >();
  for (const log of logs) {
    const key = dayKey(new Date(log.loggedAt));
    const day = byDay.get(key) ?? { calories: 0, proteinG: 0, carbsG: 0, fatG: 0 };
    day.calories += log.calories;
    day.proteinG += log.proteinG;
    day.carbsG += log.carbsG;
    day.fatG += log.fatG;
    byDay.set(key, day);
  }
  return [...byDay.entries()]
    .map(([key, day]) => ({ key, ...day, calorieTarget: targetFor(key) }))
    .sort((a, b) => b.key.localeCompare(a.key));
}

/** The average logged day: each figure over the days with food logged. Null with none. Pure. */
export function averageDay(
  days: NutritionDay[],
): { calories: number; proteinG: number; carbsG: number; fatG: number } | null {
  if (days.length === 0) return null;
  const total = days.reduce(
    (sum, day) => ({
      calories: sum.calories + day.calories,
      proteinG: sum.proteinG + day.proteinG,
      carbsG: sum.carbsG + day.carbsG,
      fatG: sum.fatG + day.fatG,
    }),
    { calories: 0, proteinG: 0, carbsG: 0, fatG: 0 },
  );
  return {
    calories: total.calories / days.length,
    proteinG: total.proteinG / days.length,
    carbsG: total.carbsG / days.length,
    fatG: total.fatG / days.length,
  };
}

interface Props {
  accentColor: string;
  onAccentColor: string;
  /** Opens Nutrition History on this day ("YYYY-MM-DD"), where its foods are. */
  onOpenDay: (key: string) => void;
  /** Opens Nutrition History, every day there is. */
  onOpenHistory: () => void;
  /** Inside Progress's Overview page, which scrolls it with its switch: no scroll of its own. */
  embedded?: boolean;
}

/**
 * Progress's nutrition, All Time's second tab: all of it, or the last week, month or three months.
 * First the average logged day as square widgets (Harbir's ask, 2026-12-05) -- its calories,
 * protein, carbs and fat, each against its target where one's set -- then the days logged (out of
 * the range's days, or all of them) and the days within 10% of the calorie target, and, for a
 * range, every logged day, newest first, each opening that
 * day in Nutrition History. All Time opens on Nutrition History instead of listing every day. A
 * day with nothing logged is never counted: averages are over the days food was logged.
 */
export function NutritionProgressSection({
  accentColor,
  onAccentColor,
  onOpenDay,
  onOpenHistory,
  embedded = false,
}: Props) {
  const [range, setRange] = useState<Range>('all');
  const rangeFrom = useSlideFrom(range, RANGE_ORDER);
  const span = RANGES.find((r) => r.value === range)!.days;

  const body = (
    <>
      <SegmentedControl
        testID="progress-nutrition-range"
        options={RANGES.map(({ label, value }) => ({ label, value }))}
        value={range}
        onChange={setRange}
        accentColor={accentColor}
        onAccentColor={onAccentColor}
        sliding
        stretch
      />

      {/* A range switched to fades through from the last, each range its own read (Harbir,
          2026-12-05) -- kept once shown, so coming back to one is instant. */}
      <CrossFade blend swapKey={range} from={rangeFrom}>
        <NutritionRange
          range={range}
          span={span}
          onOpenDay={onOpenDay}
          onOpenHistory={onOpenHistory}
        />
      </CrossFade>
    </>
  );
  // Its own scroll, or (embedded) its parts for the page's.
  return embedded ? (
    <View testID="progress-nutrition-scroll" style={styles.embedded}>
      {body}
    </View>
  ) : (
    <ScrollView
      keyboardDismissMode="on-drag"
      testID="progress-nutrition-scroll"
      style={progressStyles.sectionFill}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      {body}
    </ScrollView>
  );
}

/** One range's average day, its days and (for a range) each day -- read for itself. */
function NutritionRange({
  range,
  span,
  onOpenDay,
  onOpenHistory,
}: {
  range: Range;
  /** Its days, up to today; null for every day there is. */
  span: number | null;
  onOpenDay: (key: string) => void;
  onOpenHistory: () => void;
}) {
  const { user } = useAuth();
  const userId = user?.id;
  const { goals } = useNutritionGoals();
  const shown = useShown();
  const { logs, error } = useRangeIntake(userId, span, shown);

  const days = useMemo(
    () => (logs ? nutritionDays(logs, () => goals?.calories ?? null) : []),
    [logs, goals],
  );
  const average = useMemo(() => averageDay(days), [days]);
  const onTarget = (day: NutritionDay) =>
    day.calorieTarget !== null &&
    Math.abs(day.calories - day.calorieTarget) <= day.calorieTarget * TOLERANCE;
  const withTarget = days.filter((day) => day.calorieTarget !== null);
  const firstDay = days[days.length - 1]?.key ?? null;

  return (
    <View style={styles.embedded}>
      {error ? (
        <Text testID="progress-nutrition-error" style={styles.empty}>
          {error}
        </Text>
      ) : logs === null ? (
        <SkeletonRows testID="progress-nutrition-loading" count={4} />
      ) : average === null ? (
        <Text testID="progress-nutrition-empty" style={styles.empty}>
          {range === 'all' ? 'No food logged yet.' : 'No food logged in this time.'}
        </Text>
      ) : (
        <>
          {/* The average day as square widgets (Harbir's ask, 2026-12-05: no bars): calories and
              the three macros, each against its target where one's set. */}
          <StatTiles
            testID="progress-nutrition-average"
            title="Average Day"
            tiles={[
              {
                key: 'calories',
                testID: 'progress-nutrition-calories',
                label: 'Calories',
                value: wholeFigureText(average.calories),
                note: goals?.calories != null ? `Target ${wholeFigureText(goals.calories)}` : null,
                accessibilityLabel:
                  goals?.calories != null
                    ? `${wholeFigure(average.calories)} of ${wholeFigure(goals.calories)} calories a day on average`
                    : `${wholeFigure(average.calories)} calories a day on average`,
              },
              ...MACROS.map(({ key, label }) => {
                const consumed = wholeFigure(average[`${key}G`]);
                const goal = goals?.[`${key}G`] ?? null;
                return {
                  key,
                  testID: `progress-nutrition-${key}`,
                  label,
                  value: String(consumed),
                  unit: 'g',
                  note: goal !== null ? `Target ${wholeFigure(goal)} g` : null,
                  accessibilityLabel:
                    goal !== null
                      ? `${label}, ${consumed} of ${wholeFigure(goal)} grams a day on average`
                      : `${label}, ${consumed} grams a day on average`,
                };
              }),
            ]}
          />

          {/* The days behind the average -- a day without a target isn't counted either way, so
              with none set it's the days logged alone. */}
          <StatTiles
            tiles={[
              {
                key: 'logged',
                testID: 'progress-nutrition-logged',
                label: 'Days logged',
                value: span !== null ? `${days.length} of ${span}` : days.length.toLocaleString(),
              },
              ...(withTarget.length > 0
                ? [
                    {
                      key: 'on-target',
                      testID: 'progress-nutrition-on-target',
                      label: 'On calories',
                      value: `${withTarget.filter(onTarget).length} of ${withTarget.length}`,
                      note: 'Within 10% of target',
                    },
                  ]
                : []),
            ]}
          />
          <Text testID="progress-nutrition-note" style={styles.caption}>
            {range === 'all' && firstDay
              ? `Since ${dayFromKey(firstDay).toLocaleDateString(undefined, {
                  month: 'long',
                  day: 'numeric',
                  year: 'numeric',
                })}. `
              : ''}
            Averages are over the days with food logged.
          </Text>

          {range === 'all' ? (
            <View style={styles.historyLink}>
              <TextButton
                testID="progress-nutrition-history"
                label="Every Day in Nutrition History"
                onPress={onOpenHistory}
              />
            </View>
          ) : (
            <View style={styles.list}>
              {days.map((day, index) => {
                const diff =
                  day.calorieTarget !== null ? wholeFigure(day.calories - day.calorieTarget) : null;
                return (
                  <ListRow
                    key={day.key}
                    testID={`progress-nutrition-day-${day.key}`}
                    title={dayFromKey(day.key).toLocaleDateString(undefined, {
                      weekday: 'short',
                      month: 'short',
                      day: 'numeric',
                    })}
                    subtitle={
                      diff === null
                        ? `${wholeFigure(day.proteinG)} g protein`
                        : onTarget(day)
                          ? `On target · ${wholeFigure(day.proteinG)} g protein`
                          : `${Math.abs(diff).toLocaleString()} ${diff > 0 ? 'over' : 'under'} · ${wholeFigure(day.proteinG)} g protein`
                    }
                    value={`${wholeFigureText(day.calories)} cal`}
                    divider={index > 0}
                    onPress={() => onOpenDay(day.key)}
                  />
                );
              })}
            </View>
          )}
        </>
      )}
    </View>
  );
}

/**
 * A range's food logs: read as it's first shown (null until then) and again each time it's shown
 * after -- a blend keeps a range switched away from -- keeping what it shows while it reads.
 */
function useRangeIntake(userId: string | undefined, span: number | null, shown: boolean) {
  const [logs, setLogs] = useState<Intake[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const read = useRef(false);
  useEffect(() => {
    if (!userId || !shown) return undefined;
    let cancelled = false;
    // Up to the end of today: food planned for a day ahead isn't eaten yet.
    const tomorrow = dayFromKey(dayKey(new Date()));
    tomorrow.setDate(tomorrow.getDate() + 1);
    const start = new Date(span === null ? 0 : tomorrow.getTime());
    if (span !== null) start.setDate(start.getDate() - span);
    fetchIntakeForRange(userId, start, tomorrow)
      .then((rows) => {
        if (cancelled) return;
        read.current = true;
        setLogs(rows);
        setError(null);
      })
      .catch((err: unknown) => {
        // A read again that fails keeps what's shown.
        if (!cancelled && !read.current) {
          setError(err instanceof Error ? err.message : 'Failed to load food logs');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [userId, span, shown]);
  return { logs, error };
}

// The average day's four widgets, the days logged and on target as two more, then the days.
const styles = StyleSheet.create({
  content: {
    gap: spacing.lg,
    paddingBottom: spacing.xxxl,
  },
  embedded: {
    gap: spacing.lg,
  },
  caption: {
    ...typeScale.footnote,
    color: colors.textMuted,
  },
  empty: {
    ...typeScale.subhead,
    color: colors.textSecondary,
    marginTop: spacing.md,
  },
  historyLink: {
    alignItems: 'center',
  },
  list: {
    marginTop: spacing.md,
  },
});
