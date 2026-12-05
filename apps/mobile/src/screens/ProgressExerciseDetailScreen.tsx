import { useRangeFor } from '../workouts/topSetRanges';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Feather } from '@expo/vector-icons';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../design/Text';
import { useAuth } from '../auth/AuthProvider';
import { AppHeader } from '../design/AppHeader';
import { SkeletonRows } from '../design/Skeleton';
import { TextButton } from '../design/Button';
import { haptic } from '../design/haptics';
import { RecordMark } from '../design/RecordMark';
import { Screen } from '../design/Screen';
import { colors, minTouchTarget, spacing, typeScale, widgetGap } from '../design/theme';
import { UnderlineTabs } from '../design/UnderlineTabs';
import { fromKg, roundWeight, formatWeight } from '../lib/units';
import type { RootStackScreenProps } from '../navigation/types';
import { ProgressEmptyState } from '../progress/ProgressEmptyState';
import { progressStyles as styles } from '../progress/progressStyles';
import { useProgressTheme } from '../progress/useProgressTheme';
import { fetchExerciseSetHistory, type HistoricalSet } from '../workouts/exerciseHistoryQueries';
import { summarizeProgress, topSetProgressionDetailed } from '../workouts/exerciseProgress';
import { workingSets } from '../workouts/exerciseHistoryGrouping';
import { NO_BEST_TOP_SET, topSetPRFlags, withSets } from '../workouts/topSetPRs';
import { fetchOneRepMax, type OneRepMax } from '../workouts/prQueries';
import { deriveMilestones } from '../workouts/progressMilestones';
import { formatVolume } from '../workouts/workoutSummary';
import { EditTopSetSheet, type TopSetToEdit } from '../progress/EditTopSetSheet';
import { useBuiltinExtras } from '../exercises/builtinExtras';
import { useExerciseDetails } from '../exercises/ExerciseDetailsCard';
import { ExerciseGuideBody, useExerciseGuide } from '../exercises/ExerciseGuideSheet';
import { ExerciseOverview, ExerciseSetup } from '../exercises/ExerciseOverview';
import { hasIllustration } from '../exercises/illustrations/exerciseArt';
import { useAllTimeStats } from '../progress/AllTimeStatsProvider';

type Props = RootStackScreenProps<'ProgressExerciseDetail'>;

type Tab = 'summary' | 'history' | 'howto';

const TABS: { key: Tab; label: string; icon: 'file-text' | 'clock' | 'book-open' }[] = [
  { key: 'summary', label: 'Summary', icon: 'file-text' },
  { key: 'history', label: 'History', icon: 'clock' },
  { key: 'howto', label: 'How To', icon: 'book-open' },
];

/** How many of the latest workouts' top sets History lists before Show All. */
const TOP_SETS_SHOWN = 10;

// The shared "this one exercise" destination, reached from Overview's milestones, Top Sets, All
// Time, the live workout, Muscle Activity and the Exercise Library -- one implementation for every
// entry point, laid out after Hevy's: Summary | History | How To tabs under the header (labels in
// one sliding line, as Progress's), fixed while each scrolls on its own. In Meet Day (section 3
// step 3 -- Harbir's pick: the picture, then the top set), no cards: sections on hairlines.
// - Summary: the exercise itself (ExerciseOverview: its picture, name and muscles), then its latest
//   top set as the one big mono figure with how far it has come, Personal Records as rows (its PR
//   -- the best top set ever -- marked PR, a true 1RM marked 1RM), and how it's set up
//   (ExerciseSetup).
// - History: each workout's top set, newest first, marked PR where it was one when set (a tap
//   fixes one logged wrong), with how many sets it had, then the progression journey. No line
//   graph.
// - How To: a built-in's guide, inline (ExerciseGuideBody) -- also the header's (i) and the
//   picture. A person's own exercise has no guide, so no tab.
export function ProgressExerciseDetailScreen({ route, navigation }: Props) {
  const { exerciseId, exerciseName } = route.params;
  const { user } = useAuth();
  const userId = user?.id ?? '';
  const { theme, weightUnit, themeLoading } = useProgressTheme();
  const details = useExerciseDetails(exerciseId);
  const extras = useBuiltinExtras(exerciseId);
  const guided = hasIllustration(extras?.slug);
  const [tab, setTabState] = useState<Tab>('summary');
  // A tab changed gives a selection tick.
  function setTab(next: Tab) {
    if (next !== tab) haptic('selection');
    setTabState(next);
  }
  // The guide is read the first time How To is shown.
  const guide = useExerciseGuide(exerciseId, guided && tab === 'howto');
  // A fixed top set changes Progress's shared history and PRs too.
  const { refetch: refetchAllTimeStats } = useAllTimeStats();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<HistoricalSet[]>([]);
  const [oneRepMax, setOneRepMax] = useState<OneRepMax | null>(null);
  const [showAllTopSets, setShowAllTopSets] = useState(false);
  // A workout's top set opened to fix it; saving reads the page again.
  const [editing, setEditing] = useState<TopSetToEdit | null>(null);
  // Only the very first load for this exerciseId replaces the whole screen with a spinner --
  // every later call (the focus listener below) is a background refresh. Reset when exerciseId
  // itself changes, since that's genuinely new data.
  const hasLoadedOnce = useRef(false);
  useEffect(() => {
    hasLoadedOnce.current = false;
  }, [exerciseId]);

  const load = useCallback(async () => {
    if (!userId) return;
    if (!hasLoadedOnce.current) setLoading(true);
    setError(null);
    try {
      const [fetchedHistory, orm] = await Promise.all([
        fetchExerciseSetHistory(userId, exerciseId),
        fetchOneRepMax(userId, exerciseId),
      ]);
      setHistory(fetchedHistory);
      setOneRepMax(orm);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load progress');
    } finally {
      setLoading(false);
      hasLoadedOnce.current = true;
    }
  }, [userId, exerciseId]);

  // Loads each time the page comes into view -- including the first, so no separate mount load.
  useEffect(() => {
    const unsubscribe = navigation.addListener('focus', load);
    return unsubscribe;
  }, [navigation, load]);

  // Each workout's top set: the heaviest within your rep range for this exercise, else the heaviest.
  const rangeFor = useRangeFor(userId);
  const range = rangeFor(exerciseId);
  const allTimePoints = useMemo(() => topSetProgressionDetailed(history, range), [history, range]);
  const summary = useMemo(() => summarizeProgress(allTimePoints), [allTimePoints]);
  const milestones = useMemo(
    () => deriveMilestones(allTimePoints, weightUnit),
    [allTimePoints, weightUnit],
  );
  // Each workout's top set, newest first.
  const topSets = useMemo(() => [...allTimePoints].reverse(), [allTimePoints]);
  // How many working sets each workout had of it.
  const setsIn = useMemo(() => {
    const counts = new Map<string, number>();
    for (const set of history) {
      counts.set(set.workoutExerciseId, (counts.get(set.workoutExerciseId) ?? 0) + 1);
    }
    return counts;
  }, [history]);
  // Its PR -- the best top set ever (topSetPRs.ts) -- and which workouts' top sets were PRs when
  // they were set, each against every working set before it.
  const pr = useMemo(() => {
    const best = withSets(NO_BEST_TOP_SET, workingSets(history), 'weight_reps', range);
    return best.inRange ?? best.any;
  }, [history, range]);
  const prSetIds = useMemo(() => {
    const setsOf = new Map<string, HistoricalSet[]>();
    for (const set of workingSets(history)) {
      setsOf.set(set.workoutExerciseId, [...(setsOf.get(set.workoutExerciseId) ?? []), set]);
    }
    const flags = topSetPRFlags(
      allTimePoints.map((point) => ({
        topSet: point,
        sets: setsOf.get(point.workoutExerciseId) ?? [],
      })),
      'weight_reps',
      range,
    );
    return new Set(allTimePoints.filter((_, index) => flags[index]).map((point) => point.setId));
  }, [history, allTimePoints, range]);
  // Its records from the sets themselves: the heaviest weight, and the most weight x reps in a set.
  const records = useMemo(() => {
    let heaviest: number | null = null;
    let bestSet: number | null = null;
    for (const set of history) {
      if (heaviest === null || set.weightKg > heaviest) heaviest = set.weightKg;
      const volume = set.weightKg * set.reps;
      if (bestSet === null || volume > bestSet) bestSet = volume;
    }
    return { heaviest, bestSet };
  }, [history]);

  if (loading || themeLoading) {
    // The page's own frame and title, holding its shape while it's read -- never a bare spinner.
    return (
      <Screen
        scroll={false}
        rollout={false}
        header={
          <AppHeader
            title={exerciseName}
            leftAction={{
              icon: 'arrow-left',
              onPress: () => navigation.goBack(),
              accessibilityLabel: 'Back',
              testID: 'progress-exercise-detail-back',
            }}
          />
        }
      >
        <View style={local.scroll}>
          <SkeletonRows testID="progress-exercise-detail-loading" count={5} />
        </View>
      </Screen>
    );
  }

  const latest = allTimePoints[allTimePoints.length - 1] ?? null;
  const weight = (kg: number) =>
    `${formatWeight(roundWeight(fromKg(kg, weightUnit)))}${weightUnit}`;
  const tabs = TABS.filter((t) => t.key !== 'howto' || guided);
  const empty = (
    <ProgressEmptyState
      testID="progress-exercise-detail-empty"
      title="Not logged yet. Its top sets and records show here once it is."
      icon="trending-up"
    />
  );

  const summaryTab = (
    <>
      <ExerciseOverview
        details={details}
        exerciseId={exerciseId}
        exerciseName={exerciseName}
        accentColor={theme.accent}
        onOpenGuide={guided ? () => setTab('howto') : undefined}
        testID="progress-exercise-detail-details"
      />
      {allTimePoints.length === 0 ? (
        empty
      ) : (
        <>
          {latest ? (
            // The one big figure: the latest top set, and how far it's come since the first.
            <View testID="progress-exercise-detail-current-card" style={local.section}>
              <View style={local.sectionHead}>
                <Text style={local.kicker}>Latest top set</Text>
                <Text style={local.when}>{shortDate(latest.performedAt)}</Text>
              </View>
              <Text testID="progress-exercise-detail-current" style={local.hero}>
                {weight(latest.weightKg)} × {latest.reps}
              </Text>
              {summary ? (
                <Text testID="progress-exercise-detail-delta" style={local.delta}>
                  {summary.deltaKg >= 0 ? '+' : ''}
                  {weight(summary.deltaKg)} since first recorded
                </Text>
              ) : null}
            </View>
          ) : null}

          <View testID="progress-exercise-detail-records" style={local.section}>
            <Text style={local.heading} accessibilityRole="header">
              Personal Records
            </Text>
            <RecordRow
              testID="progress-exercise-detail-record-pr"
              title="PR"
              note="Your best top set"
              value={pr ? `${weight(pr.weightKg)} × ${pr.reps}` : '–'}
              mark={pr ? 'PR' : undefined}
              accent={theme.accent}
            />
            <RecordRow
              testID="progress-exercise-detail-record-heaviest"
              title="Heaviest Weight"
              value={records.heaviest !== null ? weight(records.heaviest) : '–'}
              accent={theme.accent}
            />
            <RecordRow
              testID="progress-exercise-detail-metric-1rm"
              title="1 Rep Max"
              note="A set of exactly 1 rep"
              value={oneRepMax ? weight(oneRepMax.weightKg) : '–'}
              mark={oneRepMax ? '1RM' : undefined}
              accent={theme.accent}
            />
            <RecordRow
              testID="progress-exercise-detail-record-best-set"
              title="Best Set Volume"
              note="Weight × reps in one set"
              value={
                records.bestSet !== null
                  ? `${formatVolume(fromKg(records.bestSet, weightUnit))}${weightUnit}`
                  : '–'
              }
              accent={theme.accent}
            />
          </View>
        </>
      )}
      <ExerciseSetup
        details={details}
        exerciseId={exerciseId}
        testID="progress-exercise-detail-details"
      />
    </>
  );

  const shownTopSets = showAllTopSets ? topSets : topSets.slice(0, TOP_SETS_SHOWN);
  const historyTab =
    allTimePoints.length === 0 ? (
      empty
    ) : (
      <>
        <View style={local.section}>
          <Text style={local.heading} accessibilityRole="header">
            Top Sets
          </Text>
          {shownTopSets.map((point, index) => {
            const date = new Date(point.performedAt).toLocaleDateString(undefined, {
              month: 'short',
              day: 'numeric',
              year: 'numeric',
            });
            const value = `${weight(point.weightKg)} × ${point.reps}`;
            const sets = setsIn.get(point.workoutExerciseId) ?? 1;
            const wasPR = prSetIds.has(point.setId);
            return (
              // Tapping a workout's top set opens it to fix, when it was logged wrong.
              <Pressable
                key={point.workoutExerciseId}
                testID={`progress-exercise-detail-top-set-${index}`}
                style={({ pressed }) => [
                  local.row,
                  index > 0 && local.rowDivider,
                  pressed && local.rowPressed,
                ]}
                onPress={() =>
                  setEditing({
                    setId: point.setId,
                    exerciseName,
                    gym: details?.gym,
                    grip: details?.grip,
                    attachment: details?.attachment,
                    performedAt: point.performedAt,
                    weightKg: point.weightKg,
                    reps: point.reps,
                  })
                }
                accessibilityRole="button"
                accessibilityLabel={`${date}, ${value}${wasPR ? ', personal record' : ''}, ${sets} ${
                  sets === 1 ? 'set' : 'sets'
                }`}
                accessibilityHint="Opens its top set to edit"
              >
                <View style={local.rowWords}>
                  <Text style={local.rowTitle}>{date}</Text>
                  <Text style={local.rowNote}>
                    {sets} {sets === 1 ? 'set' : 'sets'}
                  </Text>
                </View>
                <Text style={local.rowValue}>{value}</Text>
                {wasPR ? (
                  <RecordMark
                    testID={`progress-exercise-detail-top-set-${index}-pr`}
                    kind="PR"
                    color={theme.accent}
                  />
                ) : null}
                <Feather name="edit-2" size={14} color={colors.textMuted} />
              </Pressable>
            );
          })}
          {!showAllTopSets && topSets.length > TOP_SETS_SHOWN ? (
            <TextButton
              testID="progress-exercise-detail-top-sets-all"
              label={`Show All ${topSets.length}`}
              onPress={() => setShowAllTopSets(true)}
            />
          ) : null}
        </View>

        {milestones.length > 0 ? (
          <View style={local.section}>
            <Text style={local.heading} accessibilityRole="header">
              Progression Journey
            </Text>
            {milestones.map((m, i) => (
              <View
                key={`${m.kind}-${m.achievedAt}-${i}`}
                testID={`progress-exercise-detail-milestone-${i}`}
                style={[local.row, i > 0 && local.rowDivider]}
              >
                <Text style={[local.rowTitle, local.rowWords]}>{m.label}</Text>
                <Text style={local.when}>{shortDate(m.achievedAt, true)}</Text>
              </View>
            ))}
          </View>
        ) : null}
      </>
    );

  return (
    <Screen
      scroll={false}
      rollout={false}
      contentContainerStyle={local.page}
      header={
        <AppHeader
          title={exerciseName}
          leftAction={{
            icon: 'arrow-left',
            onPress: () => navigation.goBack(),
            accessibilityLabel: 'Back',
            testID: 'progress-exercise-detail-back',
          }}
          rightAction={
            guided
              ? {
                  icon: 'info',
                  onPress: () => setTab('howto'),
                  accessibilityLabel: `How to do ${exerciseName}`,
                  testID: 'progress-exercise-detail-info',
                }
              : undefined
          }
        />
      }
    >
      <UnderlineTabs
        testID="progress-exercise-detail-tabs"
        categories={tabs}
        active={tab}
        onSelect={setTab}
        accentColor={theme.accent}
        compact
      />

      {tab === 'howto' && guided ? (
        <View testID="progress-exercise-detail-howto" style={local.fill}>
          <ExerciseGuideBody
            exerciseId={exerciseId}
            exerciseName={exerciseName}
            state={guide}
            testID="progress-exercise-detail-guide"
          />
        </View>
      ) : (
        <ScrollView
          keyboardDismissMode="on-drag"
          testID="progress-exercise-detail-scroll"
          style={local.fill}
          contentContainerStyle={[local.scroll, styles.detailContent]}
          showsVerticalScrollIndicator={false}
        >
          {error ? (
            <Text testID="progress-exercise-detail-error" style={styles.errorText}>
              {error}
            </Text>
          ) : null}
          {tab === 'history' ? historyTab : summaryTab}
        </ScrollView>
      )}

      <EditTopSetSheet
        target={editing}
        weightUnit={weightUnit}
        accentColor={theme.accent}
        onAccentColor={theme.onAccent}
        onClose={() => setEditing(null)}
        onSaved={() => {
          void load();
          void refetchAllTimeStats();
        }}
      />
    </Screen>
  );
}

/** "Nov 28" -- or "Nov 28, 2025" with the year. */
function shortDate(iso: string, withYear = false): string {
  return new Date(iso).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    ...(withYear ? { year: 'numeric' } : {}),
  });
}

/** A record: what it is (and a note on it) on the left, its figure in mono on the right. */
function RecordRow({
  title,
  note,
  value,
  mark,
  accent,
  testID,
}: {
  title: string;
  note?: string;
  value: string;
  /** Its record mark, where it holds one. */
  mark?: 'PR' | '1RM';
  accent: string;
  testID: string;
}) {
  return (
    <View testID={testID} style={[local.row, local.rowDivider]}>
      <View style={local.rowWords}>
        <Text style={local.rowTitle}>{title}</Text>
        {note ? <Text style={local.rowNote}>{note}</Text> : null}
      </View>
      <Text style={local.rowValue}>{value}</Text>
      {mark ? <RecordMark kind={mark} color={accent} /> : null}
    </View>
  );
}

const local = StyleSheet.create({
  page: {
    flex: 1,
    gap: widgetGap,
  },
  fill: {
    flex: 1,
  },
  // Summary and History, 16pt in from each side: the shared Screen has no gutter of its own.
  scroll: {
    gap: spacing.xl,
    paddingHorizontal: spacing.lg,
  },
  // A part of the page on a hairline (Meet Day), as Workout Detail's.
  section: {
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairlineStrong,
  },
  sectionHead: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  heading: {
    ...typeScale.title3,
    color: colors.textPrimary,
    marginBottom: spacing.xs,
  },
  kicker: {
    ...typeScale.footnote,
    color: colors.textMuted,
  },
  when: {
    ...typeScale.figureS,
    color: colors.textMuted,
  },
  // The latest top set: the page's one big figure.
  hero: {
    ...typeScale.figureHero,
    color: colors.textPrimary,
    marginTop: spacing.xs,
  },
  delta: {
    ...typeScale.figureS,
    color: colors.textSecondary,
    marginTop: spacing.xs,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: minTouchTarget + spacing.sm,
    paddingVertical: spacing.sm,
  },
  rowDivider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairline,
  },
  rowPressed: {
    backgroundColor: colors.surfaceRaised,
  },
  rowWords: {
    flex: 1,
    gap: 2,
  },
  rowTitle: {
    ...typeScale.subhead,
    color: colors.textPrimary,
  },
  rowNote: {
    ...typeScale.footnote,
    color: colors.textMuted,
  },
  rowValue: {
    ...typeScale.figureM,
    color: colors.textPrimary,
  },
});
