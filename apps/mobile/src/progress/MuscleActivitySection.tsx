import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useAuth } from '../auth/AuthProvider';
import { BottomSheet } from '../design/BottomSheet';
import { ErrorState } from '../design/ErrorState';
import { ListRow } from '../design/ListRow';
import { TutorialTarget } from '../tutorials/TutorialProvider';
import { SegmentedControl } from '../design/SegmentedControl';
import { SkeletonCards } from '../design/Skeleton';
import { StatStrip } from '../design/StatStrip';
import { Text } from '../design/Text';
import { colors, fonts, minTouchTarget, radii, spacing, typeScale } from '../design/theme';
import { type MuscleGroup } from '../exercises/muscleGroups';
import { LEVEL_COLORS } from './MuscleActivityFigure';
import { MuscleCoin } from './MuscleCoin';
import { SectionScroll } from './progressPage';
import {
  ACTIVITY_GROUPS,
  ACTIVITY_LEVEL_LABELS,
  ACTIVITY_LEVEL_NOTES,
  ACTIVITY_LEVELS,
  ACTIVITY_PERIODS,
  BREAKDOWN_SORT_LABELS,
  BREAKDOWN_SORTS,
  breakdownShare,
  muscleActivity,
  musclesTrained,
  periodStart,
  periodTotals,
  sortBreakdown,
  trainingBalance,
  type ActivityPeriod,
  type BreakdownSort,
  type GroupActivity,
} from './muscleActivity';
import { fetchMuscleActivity, type ActivityEntry } from './muscleActivityQueries';
import { ProgressCardHeader } from './ProgressCardHeader';
import { Press } from '../design/Press';
import { countText } from '../lib/countText';
import { BreakdownRow, SoftAppear, Swatch, UPPER, volumeText } from './MuscleBreakdown';

const FIGURE_HEIGHT = 300;
/**
 * The coin, one face at a time: taller than either figure side by side -- and the map's own
 * room, no lines of words under it (Harbir's call, 2026-12-05).
 */
const COIN_HEIGHT = 400;
/** How many muscles Muscle Breakdown lists before View All Muscles. */
const ROWS_SHOWN = 6;
export function MuscleActivitySection({
  readAgain = 0,
  accentColor,
  onAccentColor,
  weightUnit,
  onOpenExercise,
  ownerId,
}: {
  /** Changes when the 90 days should be read again (Progress says when). */
  readAgain?: number;
  accentColor: string;
  onAccentColor: string;
  weightUnit: 'kg' | 'lb';
  /** Opens an exercise's own page; without it (someone else's training) the rows only show. */
  onOpenExercise?: (exerciseId: string, exerciseName: string) => void;
  /** Whose training: the signed-in person's own unless given (a trainer's view of a client). */
  ownerId?: string;
}) {
  const { user } = useAuth();
  const userId = ownerId ?? user?.id ?? '';
  const [period, setPeriod] = useState<ActivityPeriod>(30);
  // A muscle tapped on the figure: the breakdown shows just it.
  // The row opened, if any.
  const [expanded, setExpanded] = useState<MuscleGroup | null>(null);
  const [sort, setSort] = useState<BreakdownSort>('recent');
  const [sortOpen, setSortOpen] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [read, setRead] = useState<{ entries: ActivityEntry[]; at: Date } | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Only the latest read is kept: one that lands after a newer one began is dropped.
  const latestRead = useRef(0);
  const load = useCallback(async () => {
    if (!userId) return;
    const mine = ++latestRead.current;
    setError(null);
    try {
      const at = new Date();
      // Each exercise comes with the muscles it also works, built-in or custom.
      const entries = await fetchMuscleActivity(userId, periodStart(90, at));
      if (mine === latestRead.current) setRead({ entries, at });
    } catch (err) {
      if (mine === latestRead.current) {
        setError(err instanceof Error ? err.message : "Couldn't load your training.");
      }
    }
  }, [userId]);

  // Read as the tab opens (it's drawn afresh each time it's chosen), and again when asked.
  useEffect(() => {
    void load();
  }, [load, readAgain]);

  // And on coming back to the front: a workout may have been logged meanwhile (by a trainer, in a
  // group) and the day may have turned.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void load();
    });
    return () => subscription.remove();
  }, [load]);

  const activity = useMemo(
    () => (read ? muscleActivity(read.entries, period, read.at) : null),
    [read, period],
  );
  const totals = useMemo(
    () => (read ? periodTotals(read.entries, period, read.at) : null),
    [read, period],
  );
  const sorted = useMemo(() => (activity ? sortBreakdown(activity, sort) : []), [activity, sort]);

  // A row tapped: opened or closed where it is, and standing out on the coin.
  const toggle = (group: MuscleGroup) => {
    setExpanded(expanded === group ? null : group);
  };

  if (!activity || !totals) {
    return (
      <SectionScroll>
        {!error ? (
          <SkeletonCards testID="muscle-activity-loading" heights={[44, 72, 380, 96, 168]} />
        ) : (
          <ErrorState
            testID="muscle-activity-error"
            message={error ?? "Couldn't load your training."}
            onRetry={() => void load()}
          />
        )}
      </SectionScroll>
    );
  }

  const trained = musclesTrained(activity);
  // Anything on the heat map: a muscle trained in the 90 days read.
  const mapped = activity.some((group) => group.level !== 'none');
  const balance = trainingBalance(activity);
  const hasBalance = balance.upper.volumeKg + balance.lower.volumeKg > 0;
  const now = read!.at;
  const days = `${period} days`;
  const rows = showAll ? sorted : sorted.slice(0, ROWS_SHOWN);

  const row = (group: GroupActivity, index: number) => (
    <BreakdownRow
      key={group.group}
      group={group}
      share={breakdownShare(group, activity, sort)}
      sort={sort}
      now={now}
      unit={weightUnit}
      period={period}
      expanded={expanded === group.group}
      divider={index > 0}
      onPress={() => toggle(group.group)}
      onOpenExercise={onOpenExercise}
    />
  );

  return (
    <SectionScroll testID="muscle-activity-scroll" contentContainerStyle={styles.content}>
      {/* The heat map first: the days since each muscle was last trained, whatever the period
          (Harbir's call, 2026-12-04) -- the period is only for the figures under it. */}
      <View testID="muscle-activity-map" style={styles.map}>
        <ProgressCardHeader
          title="Muscle Heat Map"
          subtitle={
            mapped
              ? 'Days since each muscle was last trained.'
              : 'Nothing logged in the last 90 days yet.'
          }
          subtitleTestID="muscle-activity-map-subtitle"
        />

        {/* A coin, front and back its faces, turning by itself -- just for show (Harbir's pick);
            the muscle opened below stands out on it. */}
        <TutorialTarget id="progress.map">
          <MuscleCoin
            activity={activity}
            selected={expanded}
            height={COIN_HEIGHT}
            sideBySideHeight={FIGURE_HEIGHT}
          />
        </TutorialTarget>

        {/* The legend, one row spread across the page: each colour and its name -- what each
            means is VoiceOver's alone, never more words on the page (Harbir's call, 2026-12-05). */}
        <View
          testID="muscle-activity-legend"
          style={styles.legend}
          accessible
          accessibilityLabel={ACTIVITY_LEVELS.map(
            (level) => `${ACTIVITY_LEVEL_LABELS[level]}, ${ACTIVITY_LEVEL_NOTES[level]}`,
          ).join('. ')}
        >
          {ACTIVITY_LEVELS.map((level) => (
            <View key={level} style={styles.legendItem}>
              <Swatch color={LEVEL_COLORS[level]} size={10} />
              <Text style={styles.legendName}>{ACTIVITY_LEVEL_LABELS[level]}</Text>
            </View>
          ))}
        </View>
      </View>

      {/* Then the figures, for the period chosen right above them. */}
      <View testID="muscle-activity-stats" style={styles.block}>
        <ProgressCardHeader title="Training Stats" />
        <TutorialTarget id="progress.period">
          <SegmentedControl<`${ActivityPeriod}`>
            testID="muscle-activity-period"
            options={ACTIVITY_PERIODS.map((value) => ({
              value: `${value}`,
              label: `${value}D`,
              accessibilityLabel: `${value} days`,
            }))}
            value={`${period}`}
            onChange={(value) => setPeriod(Number(value) as ActivityPeriod)}
            accentColor={accentColor}
            onAccentColor={onAccentColor}
            stretch
            sliding
          />
        </TutorialTarget>

        <View style={styles.blockTight}>
          <StatStrip
            testID="muscle-activity-summary"
            figures={[
              {
                testID: 'muscle-activity-count',
                value: `${trained}/${ACTIVITY_GROUPS.length}`,
                label: 'Muscles',
                accessibilityLabel: `Muscles: ${trained} of ${ACTIVITY_GROUPS.length}`,
              },
              {
                testID: 'muscle-activity-sets',
                value: totals.sets.toLocaleString('en-US'),
                label: 'Sets',
                accessibilityLabel: `Sets: ${totals.sets.toLocaleString('en-US')}`,
              },
              {
                testID: 'muscle-activity-workouts',
                value: totals.workouts.toLocaleString('en-US'),
                label: 'Workouts',
                accessibilityLabel: `Workouts: ${totals.workouts.toLocaleString('en-US')}`,
              },
            ]}
          />
        </View>
      </View>

      <View testID="muscle-activity-balance" style={styles.block}>
        <ProgressCardHeader title="Training Balance" subtitle={`Last ${days}`} />
        {hasBalance ? (
          <>
            <View
              style={styles.balanceBar}
              accessible
              accessibilityLabel={`Upper body ${Math.round(
                balance.upper.share * 100,
              )} percent of volume, lower body ${Math.round(balance.lower.share * 100)} percent`}
            >
              {balance.upper.share > 0 ? (
                <View
                  style={[
                    styles.balancePart,
                    { flex: balance.upper.share, backgroundColor: UPPER },
                  ]}
                />
              ) : null}
              {balance.lower.share > 0 ? (
                <View
                  style={[
                    styles.balancePart,
                    { flex: balance.lower.share, backgroundColor: accentColor },
                  ]}
                />
              ) : null}
            </View>
            <View style={styles.balanceSides}>
              {(
                [
                  ['upper', 'Upper Body', UPPER],
                  ['lower', 'Lower Body', accentColor],
                ] as const
              ).map(([key, label, color], i) => (
                <View
                  key={key}
                  testID={`muscle-activity-balance-${key}`}
                  style={[styles.balanceSide, i === 1 && styles.balanceSideEnd]}
                >
                  <View style={styles.balanceLabelRow}>
                    <Swatch color={color} size={8} />
                    <Text style={styles.balanceLabel}>{label}</Text>
                  </View>
                  <Text style={styles.balancePercent}>{Math.round(balance[key].share * 100)}%</Text>
                  <Text style={styles.balanceDetail}>
                    {volumeText(balance[key].volumeKg, weightUnit)} ·{' '}
                    {countText(balance[key].sets, 'set', 'sets')}
                  </Text>
                </View>
              ))}
            </View>
          </>
        ) : (
          <Text testID="muscle-activity-balance-empty" style={styles.empty}>
            No weighted sets in the last {days}.
          </Text>
        )}
      </View>

      <View testID="muscle-activity-breakdown" style={styles.block}>
        <ProgressCardHeader
          title="Muscle Breakdown"
          subtitle={`Last ${days}`}
          action={
            <Press
              testID="muscle-activity-sort"
              onPress={() => setSortOpen(true)}
              hitSlop={12}
              style={styles.sortButton}
              accessibilityRole="button"
              accessibilityLabel={`Sort: ${BREAKDOWN_SORT_LABELS[sort]}`}
            >
              <Text style={styles.sortText}>
                Sort:{' '}
                <Text style={[styles.sortValue, { color: accentColor }]}>
                  {BREAKDOWN_SORT_LABELS[sort]}
                </Text>
              </Text>
              <Feather name="chevron-down" size={14} color={colors.textSecondary} />
            </Press>
          }
        />

        {rows.map((group, index) =>
          index < ROWS_SHOWN ? (
            row(group, index)
          ) : (
            <SoftAppear key={group.group}>{row(group, index)}</SoftAppear>
          ),
        )}
        {sorted.length > ROWS_SHOWN ? (
          <Press
            testID="muscle-activity-view-all"
            onPress={() => setShowAll((all) => !all)}
            style={styles.viewAll}
            accessibilityRole="button"
            accessibilityState={{ expanded: showAll }}
          >
            <Text style={[styles.viewAllText, { color: accentColor }]}>
              {showAll ? 'Show Fewer' : 'View All Muscles'}
            </Text>
            <Feather name={showAll ? 'chevron-up' : 'chevron-down'} size={16} color={accentColor} />
          </Press>
        ) : null}
      </View>

      <BottomSheet
        visible={sortOpen}
        onClose={() => setSortOpen(false)}
        swipeToDismiss
        testID="muscle-activity-sort-sheet"
      >
        <View style={styles.sheet}>
          <Text style={styles.sheetTitle}>Sort Muscles</Text>
          {BREAKDOWN_SORTS.map((value, index) => (
            <ListRow
              key={value}
              testID={`muscle-activity-sort-${value}`}
              title={BREAKDOWN_SORT_LABELS[value]}
              trailing={
                value === sort ? <Feather name="check" size={18} color={accentColor} /> : undefined
              }
              accessibilityLabel={`${BREAKDOWN_SORT_LABELS[value]}${value === sort ? ', chosen' : ''}`}
              divider={index > 0}
              onPress={() => {
                setSort(value);
                setSortOpen(false);
              }}
            />
          ))}
        </View>
      </BottomSheet>
    </SectionScroll>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingBottom: spacing.xxxl,
  },
  // The page's first heading, a breath under the tabs (Harbir's ask, 2026-12-05).
  map: {
    paddingTop: spacing.lg,
  },
  // Each part of the tab: a section on a hairline (Meet Day), never a card.
  block: {
    marginTop: spacing.xxl,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairlineStrong,
  },
  // Training Summary: three figures in one strip, under the period.
  blockTight: {
    marginTop: spacing.lg,
  },

  // The legend: one row of dots and names, spread evenly across the page under the map.
  legend: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-evenly',
    columnGap: spacing.md,
    rowGap: spacing.xs,
    marginTop: spacing.lg,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  legendName: {
    ...typeScale.footnote,
    color: colors.textSecondaryBright,
  },

  // Training Balance: one bar in two, then each half's share, volume and sets.
  balanceBar: {
    flexDirection: 'row',
    height: 10,
    gap: 2,
    marginTop: spacing.md,
    borderRadius: radii.pill,
    overflow: 'hidden',
    backgroundColor: colors.chartMuted,
  },
  balancePart: {
    height: '100%',
  },
  balanceSides: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: spacing.sm,
  },
  balanceSide: {
    flex: 1,
  },
  balanceSideEnd: {
    alignItems: 'flex-end',
  },
  balanceLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  balanceLabel: {
    ...typeScale.footnote,
    color: colors.textSecondary,
  },
  balancePercent: {
    ...typeScale.figureL,
    color: colors.textPrimary,
  },
  balanceDetail: {
    ...typeScale.figureS,
    color: colors.textMuted,
  },
  empty: {
    ...typeScale.subhead,
    color: colors.textSecondary,
    marginTop: spacing.sm,
  },

  // Muscle Breakdown.
  sortButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  sortText: {
    ...typeScale.subhead,
    color: colors.textSecondary,
  },
  sortValue: {
    fontFamily: fonts.semibold,
  },
  viewAll: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    minHeight: minTouchTarget,
    marginTop: spacing.xs,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairline,
  },
  viewAllText: {
    ...typeScale.subhead,
    fontFamily: fonts.semibold,
  },

  // The sort sheet.
  sheet: {
    padding: spacing.lg,
    gap: spacing.sm,
  },
  sheetTitle: {
    ...typeScale.title3,
    color: colors.textPrimary,
  },
});
