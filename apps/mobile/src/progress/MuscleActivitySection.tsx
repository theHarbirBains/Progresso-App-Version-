import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  Animated,
  AppState,
  Easing,
  Pressable,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useAuth } from '../auth/AuthProvider';
import { AnimatedBar } from '../design/AnimatedBar';
import { BottomSheet } from '../design/BottomSheet';
import { TextButton } from '../design/Button';
import { ErrorState } from '../design/ErrorState';
import { ListRow } from '../design/ListRow';
import { TutorialTarget } from '../tutorials/TutorialProvider';
import { SegmentedControl } from '../design/SegmentedControl';
import { SkeletonCards } from '../design/Skeleton';
import { StatStrip } from '../design/StatStrip';
import { Text } from '../design/Text';
import { colors, fonts, minTouchTarget, radii, spacing, typeScale } from '../design/theme';
import { MuscleFigure } from '../exercises/MuscleFigure';
import { MUSCLE_GROUP_LABELS, type MuscleGroup } from '../exercises/muscleGroups';
import { fromKg } from '../lib/units';
import { useReduceMotionPreference } from '../navigation/navigationTransitions';
import { withAlpha } from '../theme/accentColor';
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
  sinceText,
  sortBreakdown,
  trainingBalance,
  type ActivityPeriod,
  type BreakdownSort,
  type GroupActivity,
} from './muscleActivity';
import { fetchMuscleActivity, type ActivityEntry } from './muscleActivityQueries';
import { ProgressCardHeader } from './ProgressCardHeader';

const FIGURE_HEIGHT = 270;
/** The coin, one face at a time: taller than either figure side by side. */
const COIN_HEIGHT = 340;
/** How many muscles Muscle Breakdown lists before View All Muscles. */
const ROWS_SHOWN = 6;
/** How many of a group's exercises its row lists, opened. */
const EXERCISES_SHOWN = 5;
/** A breakdown row's muscle picture. */
const THUMB = 44;

/** "3,240 lb" -- a volume in the person's unit, to the whole number. */
function volumeText(kg: number, unit: 'kg' | 'lb'): string {
  return `${Math.round(fromKg(kg, unit)).toLocaleString('en-US')} ${unit}`;
}

const plural = (n: number, one: string, many: string) =>
  `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;

/** A level's swatch, in its colour. */
function Swatch({ color, size = 12 }: { color: string; size?: number }) {
  return (
    <View
      style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color }}
      importantForAccessibility="no"
    />
  );
}

/** "5 sessions · 14 sets · 3,240 lb" -- what a row says it was. */
function statsLine(group: GroupActivity, unit: 'kg' | 'lb'): string {
  if (group.sets === 0) {
    return group.secondarySets > 0
      ? `Also worked · ${plural(group.secondarySets, 'set', 'sets')}`
      : 'Nothing logged';
  }
  const parts = [plural(group.sessions, 'session', 'sessions'), plural(group.sets, 'set', 'sets')];
  if (group.volumeKg > 0) parts.push(volumeText(group.volumeKg, unit));
  return parts.join(' · ');
}

/** Comes in softly -- a short fade and lift -- when it first appears; at once under Reduce Motion. */
function SoftAppear({ children, testID }: { children: ReactNode; testID?: string }) {
  const reduceMotion = useReduceMotionPreference();
  const shown = useRef(new Animated.Value(reduceMotion ? 1 : 0)).current;
  useEffect(() => {
    if (reduceMotion) {
      shown.setValue(1);
      return undefined;
    }
    const animation = Animated.timing(shown, {
      toValue: 1,
      duration: 220,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [reduceMotion, shown]);
  return (
    <Animated.View
      testID={testID}
      style={{
        opacity: shown,
        transform: [{ translateY: shown.interpolate({ inputRange: [0, 1], outputRange: [6, 0] }) }],
      }}
    >
      {children}
    </Animated.View>
  );
}

// Training Balance's upper body: magnitude in chalk (Meet Day -- the extra blue went), against the
// lower body in the accent.
const UPPER = withAlpha(colors.chalk, 0.55);

/** The figure a row leads with, by its sort: its sets, its volume or its sessions. */
function rowFigure(
  group: GroupActivity,
  sort: BreakdownSort,
  unit: 'kg' | 'lb',
): { value: string; label: string; muted: boolean } {
  if (sort === 'volume' && group.volumeKg > 0) {
    return {
      value: Math.round(fromKg(group.volumeKg, unit)).toLocaleString('en-US'),
      label: unit,
      muted: false,
    };
  }
  if (sort === 'frequency' && group.sessions > 0) {
    return {
      value: group.sessions.toLocaleString('en-US'),
      label: group.sessions === 1 ? 'session' : 'sessions',
      muted: false,
    };
  }
  if (group.sets > 0) {
    return {
      value: group.sets.toLocaleString('en-US'),
      label: group.sets === 1 ? 'set' : 'sets',
      muted: false,
    };
  }
  if (group.secondarySets > 0) {
    return {
      value: group.secondarySets.toLocaleString('en-US'),
      label: 'also worked',
      muted: true,
    };
  }
  return { value: '—', label: '', muted: true };
}

/**
 * One muscle in Muscle Breakdown, easy to scan: its picture (Harbir's figure of it, its muscles in
 * its level's colour), its name, a dot of its level's colour and when it was last trained, and on
 * the right the figure it's sorted by -- its sets, volume or sessions -- with a bar of it against
 * the busiest muscle's. A tap opens it in place: its level, its figures as blocks of their own and
 * the exercises behind it.
 */
function BreakdownRow({
  group,
  share,
  sort,
  now,
  unit,
  period,
  expanded,
  divider,
  onPress,
  onOpenExercise,
}: {
  group: GroupActivity;
  share: number;
  sort: BreakdownSort;
  now: Date;
  unit: 'kg' | 'lb';
  period: ActivityPeriod;
  expanded: boolean;
  divider: boolean;
  onPress: () => void;
  onOpenExercise?: (exerciseId: string, exerciseName: string) => void;
}) {
  const name = MUSCLE_GROUP_LABELS[group.group];
  // When it was last trained as an exercise's own muscle, as its colour.
  const last = sinceText(group.lastTrainedAt, now);
  const color = LEVEL_COLORS[group.level];
  const figure = rowFigure(group, sort, unit);
  return (
    <View style={divider && styles.rowDivider}>
      <Pressable
        testID={`muscle-activity-row-${group.group}`}
        onPress={onPress}
        style={({ pressed }) => [styles.row, pressed && styles.pressed]}
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        accessibilityLabel={`${name}. ${ACTIVITY_LEVEL_LABELS[group.level]}. ${statsLine(
          group,
          unit,
        )}${last ? `. Last trained ${last}` : ''}`}
        accessibilityHint={expanded ? 'Closes its details.' : 'Shows its exercises.'}
      >
        <View style={styles.thumb}>
          <MuscleFigure
            group={group.group}
            accentColor={group.level === 'none' ? undefined : color}
            width={THUMB}
            height={THUMB}
          />
        </View>
        <View style={styles.rowBody}>
          <View style={styles.rowTop}>
            <View style={styles.rowWords}>
              <Text style={styles.rowName} numberOfLines={1}>
                {name}
              </Text>
              <View style={styles.rowWhenLine}>
                <Swatch color={color} size={8} />
                <Text style={styles.rowWhen} numberOfLines={1}>
                  {last ?? (group.secondarySets > 0 ? 'Not trained directly' : 'Nothing logged')}
                </Text>
              </View>
            </View>
            <View style={styles.rowFigure}>
              <Text
                style={[styles.rowFigureValue, figure.muted && styles.rowFigureMuted]}
                numberOfLines={1}
              >
                {figure.value}
              </Text>
              {figure.label ? (
                <Text style={styles.rowFigureLabel} numberOfLines={1}>
                  {figure.label}
                </Text>
              ) : null}
            </View>
          </View>
          <View style={styles.rowBar}>
            <AnimatedBar
              fraction={share}
              color={color}
              testID={`muscle-activity-bar-${group.group}`}
            />
          </View>
        </View>
        <Feather
          name={expanded ? 'chevron-up' : 'chevron-down'}
          size={18}
          color={colors.textMuted}
        />
      </Pressable>

      {expanded ? (
        <SoftAppear testID="muscle-activity-group">
          <GroupDetails
            group={group}
            color={color}
            now={now}
            unit={unit}
            period={period}
            onOpenExercise={onOpenExercise}
          />
        </SoftAppear>
      ) : null}
    </View>
  );
}

/**
 * A muscle opened: its level as a pill with its days, its figures as blocks (sessions, working
 * sets, volume, and sessions a week -- or, over 7 days, the sets of exercises that also work it),
 * then its exercises, each with when it was last done on the left and its sets and volume on the
 * right; five, then Show All.
 */
function GroupDetails({
  group,
  color,
  now,
  unit,
  period,
  onOpenExercise,
}: {
  group: GroupActivity;
  color: string;
  now: Date;
  unit: 'kg' | 'lb';
  period: ActivityPeriod;
  onOpenExercise?: (exerciseId: string, exerciseName: string) => void;
}) {
  const [allExercises, setAllExercises] = useState(false);
  const exercises = allExercises ? group.exercises : group.exercises.slice(0, EXERCISES_SHOWN);
  const fourth =
    period === 7
      ? { value: group.secondarySets.toLocaleString('en-US'), label: 'Also Worked Sets' }
      : {
          value: group.sessions > 0 ? group.perWeek.toFixed(1) : '0',
          label: 'Sessions / Week',
        };
  return (
    <View style={styles.details}>
      <View testID="muscle-activity-group-level" style={styles.levelRow}>
        <View
          style={[
            styles.levelPill,
            { backgroundColor: withAlpha(color, 0.16), borderColor: withAlpha(color, 0.45) },
          ]}
        >
          <Swatch color={color} size={8} />
          <Text style={[styles.levelPillText, { color }]}>
            {ACTIVITY_LEVEL_LABELS[group.level]}
          </Text>
        </View>
        <Text style={styles.levelNote}>{ACTIVITY_LEVEL_NOTES[group.level]}</Text>
      </View>

      <View style={styles.statGrid}>
        <StatStrip
          figures={[
            {
              testID: 'muscle-activity-group-sessions',
              value: group.sessions.toLocaleString('en-US'),
              label: group.sessions === 1 ? 'Session' : 'Sessions',
            },
            {
              testID: 'muscle-activity-group-sets',
              value: group.sets.toLocaleString('en-US'),
              label: 'Working Sets',
            },
          ]}
        />
        <StatStrip
          figures={[
            {
              testID: 'muscle-activity-group-volume',
              value: group.volumeKg > 0 ? volumeText(group.volumeKg, unit) : '—',
              label: 'Volume',
            },
            { testID: 'muscle-activity-group-fourth', value: fourth.value, label: fourth.label },
          ]}
        />
      </View>

      {group.secondarySets > 0 && group.sets > 0 && period !== 7 ? (
        <View testID="muscle-activity-group-also" style={styles.alsoRow}>
          <Feather name="git-branch" size={13} color={colors.textMuted} />
          <Text style={styles.also}>
            Also worked in {plural(group.secondarySets, 'set', 'sets')} of other exercises
          </Text>
        </View>
      ) : null}

      {group.exercises.length > 0 ? (
        <View style={styles.exerciseList}>
          <Text style={styles.kicker}>
            Exercises · {group.exercises.length.toLocaleString('en-US')}
          </Text>
          {exercises.map((exercise, i) => (
            <Pressable
              key={exercise.exerciseId}
              testID={`muscle-activity-exercise-${exercise.exerciseId}`}
              onPress={
                onOpenExercise
                  ? () => onOpenExercise(exercise.exerciseId, exercise.name)
                  : undefined
              }
              disabled={!onOpenExercise}
              style={({ pressed }) => [
                styles.exerciseRow,
                i > 0 && styles.exerciseDivider,
                pressed && styles.pressed,
              ]}
              accessibilityRole={onOpenExercise ? 'button' : undefined}
              accessibilityLabel={[
                exercise.name,
                plural(exercise.sets, 'set', 'sets'),
                ...(exercise.volumeKg > 0 ? [volumeText(exercise.volumeKg, unit)] : []),
                sinceText(exercise.lastDoneAt, now) ?? '',
                ...(exercise.primary ? [] : ['Also works it']),
              ].join(', ')}
            >
              <View style={styles.exerciseWords}>
                <Text style={styles.exerciseName} numberOfLines={2}>
                  {exercise.name}
                </Text>
                <View style={styles.exerciseMeta}>
                  <Text style={styles.exerciseWhen}>{sinceText(exercise.lastDoneAt, now)}</Text>
                  {exercise.primary ? null : (
                    <View style={styles.alsoTag}>
                      <Text style={styles.alsoTagText}>Also works it</Text>
                    </View>
                  )}
                </View>
              </View>
              <View style={styles.exerciseFigures}>
                <Text style={styles.exerciseSets}>{plural(exercise.sets, 'set', 'sets')}</Text>
                {exercise.volumeKg > 0 ? (
                  <Text style={styles.exerciseVolume}>{volumeText(exercise.volumeKg, unit)}</Text>
                ) : null}
              </View>
              <Feather name="chevron-right" size={16} color={colors.textMuted} />
            </Pressable>
          ))}
          {group.exercises.length > EXERCISES_SHOWN ? (
            <TextButton
              testID="muscle-activity-group-all-exercises"
              label={allExercises ? 'Show Fewer' : `Show All ${group.exercises.length} Exercises`}
              onPress={() => setAllExercises((all) => !all)}
            />
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

/**
 * Progress's Muscles tab -- Muscle Analytics (Harbir's redesign, November 2026), from the sets
 * logged and nothing else, never a recovery figure. 7, 30 or 90 days, then:
 * - **Training Summary**: the muscles trained, the working sets and the workouts in the period;
 * - **Muscle Heat Map**: Harbir's figure (a man's or a woman's) from the front or behind, each
 *   muscle group in its level's colour -- coral, amber, teal or slate, by how lately it was trained
 *   -- with the legend beside it; a tap on a muscle shows just it in the breakdown, opened;
 * - **Training Balance**: upper body against lower body, by training volume;
 * - **Muscle Breakdown**: every group's sessions, sets, volume and last trained, sorted Recent,
 *   Sets, Volume or Frequency, six to start and View All Muscles; a row opens to its exercises.
 * All from one read: the person's own last 90 days, as the tab opens and again whenever what's
 * logged may have changed -- `readAgain` changing (coming back to Progress, the shared history
 * changing) and the app coming back to the front -- each worked out against that read's moment,
 * so a muscle's level follows today. What's shown stays while it reads; only the latest read is
 * kept.
 */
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
      <View testID="muscle-activity-map">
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

        {/* The legend, on one line: each colour, then what it means. */}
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
              <Swatch color={LEVEL_COLORS[level]} size={8} />
              <Text style={styles.legendName}>{ACTIVITY_LEVEL_LABELS[level]}</Text>
            </View>
          ))}
        </View>
        <Text testID="muscle-activity-legend-notes" style={styles.legendNotes}>
          {ACTIVITY_LEVELS.map(
            (level) => `${ACTIVITY_LEVEL_LABELS[level]}: ${ACTIVITY_LEVEL_NOTES[level]}`,
          ).join(' · ')}
        </Text>

        <Text style={styles.note}>
          Only each exercise&apos;s main muscle counts, from the sets you&apos;ve logged.
        </Text>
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
                    {plural(balance[key].sets, 'set', 'sets')}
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
            <TouchableOpacity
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
            </TouchableOpacity>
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
          <TouchableOpacity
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
          </TouchableOpacity>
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
  // A row pressed lights, never fades.
  pressed: {
    backgroundColor: colors.surfaceRaised,
  },

  // The legend: one line of dots and names.
  legend: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
    columnGap: spacing.md,
    rowGap: spacing.xs,
    marginTop: spacing.md,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  legendName: {
    ...typeScale.footnote,
    color: colors.textSecondaryBright,
  },
  // What each colour means, under the dots.
  legendNotes: {
    ...typeScale.footnote,
    color: colors.textSecondary,
    textAlign: 'center',
    marginTop: spacing.sm,
  },
  note: {
    ...typeScale.footnote,
    color: colors.textMuted,
    marginTop: spacing.md,
    textAlign: 'center',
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
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: minTouchTarget + 20,
    paddingVertical: spacing.md,
  },
  rowDivider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairline,
  },
  thumb: {
    width: THUMB,
    height: THUMB,
    borderRadius: THUMB / 2,
    overflow: 'hidden',
    backgroundColor: colors.surfaceRaised,
  },
  rowBody: {
    flex: 1,
    minWidth: 0,
    gap: spacing.sm,
  },
  rowTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  rowWords: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  rowName: {
    ...typeScale.headline,
    color: colors.textPrimary,
  },
  rowWhenLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  rowWhen: {
    ...typeScale.footnote,
    color: colors.textSecondary,
    flexShrink: 1,
  },
  // The figure it's sorted by, a readout on the right.
  rowFigure: {
    alignItems: 'flex-end',
    minWidth: 52,
  },
  rowFigureValue: {
    ...typeScale.figureM,
    color: colors.textPrimary,
  },
  rowFigureMuted: {
    color: colors.textMuted,
  },
  rowFigureLabel: {
    ...typeScale.footnote,
    color: colors.textMuted,
  },
  rowBar: {},

  // A muscle opened.
  details: {
    gap: spacing.md,
    paddingBottom: spacing.lg,
  },
  levelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  levelPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radii.pill,
    borderWidth: StyleSheet.hairlineWidth,
  },
  levelPillText: {
    ...typeScale.label,
  },
  levelNote: {
    ...typeScale.footnote,
    color: colors.textSecondary,
  },
  // Its figures: two strips of two, aligned.
  statGrid: {
    gap: spacing.md,
  },
  alsoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  also: {
    ...typeScale.footnote,
    color: colors.textMuted,
    flexShrink: 1,
  },
  exerciseList: {
    marginTop: spacing.xs,
  },
  kicker: {
    ...typeScale.footnote,
    color: colors.textMuted,
    marginBottom: spacing.xs,
  },
  exerciseRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: minTouchTarget + 8,
    paddingVertical: spacing.sm,
  },
  exerciseDivider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairline,
  },
  exerciseWords: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  exerciseName: {
    ...typeScale.subhead,
    fontFamily: fonts.semibold,
    color: colors.textPrimary,
  },
  exerciseMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  exerciseWhen: {
    ...typeScale.footnote,
    color: colors.textSecondary,
  },
  // "Also works it": a quiet chip on a hairline edge, no fill.
  alsoTag: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 1,
    borderRadius: 6,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.hairlineStrong,
  },
  alsoTagText: {
    ...typeScale.footnote,
    color: colors.textSecondary,
  },
  exerciseFigures: {
    alignItems: 'flex-end',
  },
  exerciseSets: {
    ...typeScale.figureS,
    color: colors.textPrimary,
  },
  exerciseVolume: {
    ...typeScale.figureS,
    color: colors.textMuted,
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
