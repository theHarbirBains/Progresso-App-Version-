import { Feather } from '@expo/vector-icons';
import { WORKOUT_GYMS_OPEN } from '../gyms/gymsAvailability';
import { fetchGymsForWorkouts } from '../gyms/workoutGyms';
import { useCallback, useEffect, useRef, useState } from 'react';
import { FilterChips } from '../design/FilterChips';
import { haptic } from '../design/haptics';
import { confirmDestructive, MENU_PRESS_MS, showItemMenu } from '../design/itemMenu';
import { MUSCLE_GROUPS, MUSCLE_GROUP_LABELS, type MuscleGroup } from '../exercises/muscleGroups';
import { Alert, Pressable, View } from 'react-native';
import { Text } from '../design/Text';
import { useAuth } from '../auth/AuthProvider';
import { announceWorkoutFinished } from '../lib/notificationsApi';
import { AppHeader } from '../design/AppHeader';
import { TutorialTarget, useOfferTutorial } from '../tutorials/TutorialProvider';
import { CalendarLegend } from '../design/CalendarLegend';
import { isoToLocalDateKey, toLocalDateKey } from '../design/calendarGrid';
import { useCalendarMonth } from '../design/useCalendarMonth';
import { Card } from '../design/Card';
import { EmptyState } from '../design/EmptyState';
import { ErrorState } from '../design/ErrorState';
import { Lights } from '../design/Lights';
import { MonthCalendar } from '../design/MonthCalendar';
import { PrimaryButton, TextButton } from '../design/Button';
import { Screen } from '../design/Screen';
import { SectionHeader } from '../design/SectionHeader';
import { StatBlock } from '../design/StatBlock';
import { colors, radii } from '../design/theme';
import type { RootStackScreenProps } from '../navigation/types';
import { Skeleton, SkeletonRows } from '../design/Skeleton';
import { recallShown, rememberShown } from '../lib/lastShown';
import { useShowAllAtOnce } from '../lib/useShowAllAtOnce';
import { useAllTimeStats } from '../progress/AllTimeStatsProvider';
import { useProgressTheme } from '../progress/useProgressTheme';
import { musclesLabel, type NextWorkoutPlan } from '../workouts/nextWorkout';
import { UnfinishedWorkoutSheet } from '../workouts/UnfinishedWorkoutSheet';
import {
  assessUnfinishedWorkout,
  toUnfinishedWorkoutInput,
  type UnfinishedWorkoutAssessment,
} from '../workouts/unfinishedWorkoutState';
import { formatCardDate, formatCardDuration } from '../workouts/workoutFormat';
import {
  enrichWorkoutSummaries,
  type EnrichedWorkoutSummary,
} from '../workouts/workoutHistoryEnrichment';
import { computeMonthSummary, formatTotalTime } from '../workouts/workoutMonthSummary';
import {
  completeWorkout,
  deleteWorkout,
  fetchActiveWorkout,
  fetchWorkoutDetail,
  fetchWorkoutHistory,
  fetchWorkoutsForMonth,
  type WorkoutSummary,
} from '../workouts/workoutQueries';
import { fetchNextWorkout } from '../workouts/nextWorkoutQueries';
import { firstWorkoutDayKey, restDayKeys } from '../workouts/restDays';
import { feedStyles } from './feedStyles';
import { workoutHistoryStyles as styles } from './workoutHistoryStyles';
import { cardioName } from '../cardio/cardioActivities';

const RECENT_PAGE_SIZE = 20;

// "5 min ago", "1h 5m ago" -- the banner's idle indicator, how long since the last set.
function formatIdleMinutes(minutes: number): string {
  const rounded = Math.round(minutes);
  if (rounded < 60) return `${rounded} min ago`;
  const hours = Math.floor(rounded / 60);
  const rest = rounded % 60;
  return rest === 0 ? `${hours}h ago` : `${formatCardDuration(rounded)} ago`;
}

type Props = RootStackScreenProps<'WorkoutHistory'>;

export interface WorkoutRowProps {
  workout: EnrichedWorkoutSummary;
  /** A hairline above the row -- every row but the first in a list. */
  divider?: boolean;
  onPress: () => void;
  /** Held: the workout's actions in iPhone's own menu (Edit, Share, Delete). */
  onLongPress?: () => void;
  /** Where it was done, when they said. */
  gymName?: string;
}

// One finished workout as a row, as Feed shows one (Meet Day): when it was (and where, when they
// said) over its name in title3 with its lights lit -- it counted -- its muscles, then its
// figures as one mono line: with cardio, its total time (the strength training and the cardio
// together) and its activities (cardio alone has no exercises or sets to count). Lit while
// pressed; VoiceOver hears it as one line.
export function WorkoutRow({ workout, divider, onPress, onLongPress, gymName }: WorkoutRowProps) {
  const muscles = musclesLabel(workout);
  const cardio = workout.cardio ?? [];
  const minutes = cardio.length > 0 ? (workout.totalMinutes ?? null) : workout.durationMinutes;
  const cardioOnly = cardio.length > 0 && workout.completedSetCount === 0;
  const title = workout.splitDayName ?? workout.name;
  // Where it was done, when they said (theirs alone to see).
  const when = [formatCardDate(workout.performedAt), ...(gymName ? [gymName] : [])].join(' · ');
  const exercises = workout.completedExerciseCount;
  const sets = workout.completedSetCount;
  const figures = [
    // Logged with no duration: none shown.
    ...(minutes !== null ? [formatCardDuration(minutes)] : []),
    ...(cardioOnly
      ? []
      : [`${exercises} ${exercises === 1 ? 'exercise' : 'exercises'}`, `${sets} sets`]),
    ...cardio.map(cardioName),
  ];
  return (
    <Pressable
      testID={`workout-item-${workout.id}`}
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={MENU_PRESS_MS}
      style={({ pressed }) => [
        styles.row,
        divider && styles.rowDivider,
        pressed && styles.rowPressed,
      ]}
      accessibilityRole="button"
      accessibilityLabel={[title, muscles, when, ...figures].filter(Boolean).join(', ')}
    >
      <View style={styles.rowHead}>
        <Text style={styles.rowWhen} numberOfLines={1}>
          {when}
        </Text>
        <Lights done />
      </View>
      <Text style={styles.rowTitle} numberOfLines={1}>
        {title}
      </Text>
      {muscles ? (
        <Text style={styles.rowMuscles} numberOfLines={1}>
          {muscles}
        </Text>
      ) : null}
      <Text style={styles.rowFigures} numberOfLines={2}>
        {minutes !== null ? (
          <>
            <Text style={styles.rowFigure}>{formatCardDuration(minutes)}</Text>
            {cardioOnly && cardio.length === 0 ? '' : ' · '}
          </>
        ) : null}
        {cardioOnly ? null : (
          <>
            <Text style={styles.rowFigure}>{exercises}</Text>
            {exercises === 1 ? ' exercise · ' : ' exercises · '}
            <Text style={styles.rowFigure}>{sets}</Text>
            {' sets'}
            {cardio.length > 0 ? ' · ' : ''}
          </>
        )}
        {cardio.map(cardioName).join(' · ')}
      </Text>
    </Pressable>
  );
}

export function WorkoutHistoryScreen({ navigation }: Props) {
  const { user, session } = useAuth();
  const userId = user?.id ?? '';
  const { theme, activeWorkoutSplitId, themeLoading } = useProgressTheme();
  // The shared history: its first workout is where rest days start.
  const { allWorkouts, refetch: refetchAllTimeStats } = useAllTimeStats();

  const now = new Date();
  const calendar = useCalendarMonth(
    { year: now.getFullYear(), month: now.getMonth() + 1 },
    (year, month) => loadMonth(year, month),
  );
  const { year, month, selectedDateKey } = calendar;
  const todayKey = toLocalDateKey(now);

  const [activeWorkout, setActiveWorkout] = useState<WorkoutSummary | null>(null);

  // What this page showed last time (lib/lastShown.ts): a reopened Train page
  // starts from it -- no spinners -- and refreshes in the background as always.
  const [shown] = useState(() => ({
    month: recallShown<EnrichedWorkoutSummary[]>(userId, `history.month.${year}-${month}`),
    recent: recallShown<{ rows: EnrichedWorkoutSummary[]; hasMore: boolean }>(
      userId,
      'history.recent',
    ),
    nextPlan: recallShown<NextWorkoutPlan | null>(userId, 'history.nextPlan'),
  }));
  const [monthWorkouts, setMonthWorkouts] = useState<EnrichedWorkoutSummary[]>(shown.month ?? []);
  const [monthLoading, setMonthLoading] = useState(!shown.month);
  const [monthError, setMonthError] = useState<string | null>(null);

  const [recentWorkouts, setRecentWorkouts] = useState<EnrichedWorkoutSummary[]>(
    shown.recent?.rows ?? [],
  );
  const [recentPage, setRecentPage] = useState(0);
  const [recentHasMore, setRecentHasMore] = useState(shown.recent?.hasMore ?? false);
  const [recentLoading, setRecentLoading] = useState(!shown.recent);
  const [recentLoadingMore, setRecentLoadingMore] = useState(false);
  // The recent list's muscle filter (Harbir's call, 2026-12-03): every finished workout with at
  // least one exercise of that muscle group. Read in the database, so paging still works; held in
  // a ref too so a read already going knows whether it's still the one wanted.
  const [muscleFilter, setMuscleFilter] = useState<MuscleGroup | null>(null);
  const muscleFilterRef = useRef<MuscleGroup | null>(null);
  const recentRead = useRef(0);
  const [recentError, setRecentError] = useState<string | null>(null);
  // Each listed workout's gym, by workout -- read with the list, never in its way.
  const [gyms, setGyms] = useState<ReadonlyMap<string, string>>(new Map());
  const loadGyms = useCallback(async (ids: string[]) => {
    // Not while the gym is out of the app (gyms/gymsAvailability.ts): nothing read, none named.
    if (!WORKOUT_GYMS_OPEN) return;
    try {
      const found = await fetchGymsForWorkouts(ids);
      setGyms((current) => {
        const next = new Map(current);
        for (const [id, gym] of found) next.set(id, gym.name);
        return next;
      });
    } catch {
      // No gyms shown: the list stands without them.
    }
  }, []);

  // The next workout of the active split -- worked out exactly as Feed's (computeNextWorkout:
  // the day after the last one done; a missed workout never moves it on). Undefined until known.
  const [nextPlan, setNextPlan] = useState<NextWorkoutPlan | null | undefined>(shown.nextPlan);

  const [activeAssessment, setActiveAssessment] = useState<UnfinishedWorkoutAssessment | null>(
    null,
  );
  const [promptOpen, setPromptOpen] = useState(false);
  const [finishingSuggested, setFinishingSuggested] = useState(false);
  const [finishError, setFinishError] = useState<string | null>(null);
  // Workouts the user already waved off with "Not now" this session. The
  // prompt is only ever raised once per workout per session -- a forgotten
  // workout still shows the banner, but never nags on every refocus.
  const dismissedPromptIdsRef = useRef(new Set<string>());

  const loadActive = useCallback(async () => {
    if (!userId) return;
    let active: WorkoutSummary | null;
    try {
      active = await fetchActiveWorkout(userId);
    } catch {
      // The resume banner just stays hidden -- recent/month errors already surface a retry.
      return;
    }
    setActiveWorkout(active);
    if (!active) {
      setActiveAssessment(null);
      setPromptOpen(false);
      return;
    }
    try {
      const detail = await fetchWorkoutDetail(active.id);
      const assessment = assessUnfinishedWorkout(toUnfinishedWorkoutInput(detail), new Date());
      setActiveAssessment(assessment);
      const shouldPrompt =
        assessment.state === 'suspected_complete' && !dismissedPromptIdsRef.current.has(active.id);
      setPromptOpen(shouldPrompt);
    } catch {
      // Assessment is an extra on top of the banner: if it can't load, the banner still works.
      setActiveAssessment(null);
      setPromptOpen(false);
    }
  }, [userId]);

  // Read on every focus, like this page's other lists: finishing a workout (one hop away) is
  // what moves it on.
  const loadNext = useCallback(async () => {
    if (!userId || !activeWorkoutSplitId) {
      setNextPlan(null);
      return;
    }
    try {
      const plan = await fetchNextWorkout(userId, activeWorkoutSplitId);
      setNextPlan(plan);
      rememberShown(userId, 'history.nextPlan', plan);
    } catch {
      // Starting a workout is still one tap away (Start New Workout) -- not worth an error.
      setNextPlan(null);
    }
  }, [userId, activeWorkoutSplitId]);

  // The active split arrives with the profile, after the first focus.
  useEffect(() => {
    if (!themeLoading) void loadNext();
  }, [themeLoading, loadNext]);
  const loadNextRef = useRef(loadNext);
  loadNextRef.current = loadNext;

  async function finishSuggested() {
    if (!activeWorkout || !activeAssessment?.suggestedEndAt || finishingSuggested) return;
    setFinishError(null);
    setFinishingSuggested(true);
    try {
      await completeWorkout(activeWorkout.id, activeAssessment.suggestedEndAt);
      announceWorkoutFinished(session?.access_token, activeWorkout.id);
      // Same stats refresh as a live Finish in ActiveWorkoutScreen.
      void refetchAllTimeStats();
      navigation.reset({
        index: 1,
        routes: [
          { name: 'WorkoutHistory' },
          { name: 'ShareWorkout', params: { workoutId: activeWorkout.id, justFinished: true } },
        ],
      });
    } catch (err) {
      haptic('error');
      setFinishError(err instanceof Error ? err.message : 'Failed to finish workout');
      setFinishingSuggested(false);
    }
  }

  function notNowSuggested() {
    if (activeWorkout) dismissedPromptIdsRef.current.add(activeWorkout.id);
    setPromptOpen(false);
  }

  // silent skips the setXLoading(true) that would otherwise blank the
  // calendar/list back to a spinner -- used only for the focus-listener's
  // background refresh below, once this screen has already loaded once.
  // Explicit user actions (switching months, "Load More") always pass the
  // default (loud) so they keep their own real loading feedback.
  const loadMonth = useCallback(
    async (targetYear: number, targetMonth: number, options: { silent?: boolean } = {}) => {
      if (!userId) return;
      if (!options.silent) setMonthLoading(true);
      setMonthError(null);
      try {
        const raw = await fetchWorkoutsForMonth(userId, targetYear, targetMonth);
        const enriched = await enrichWorkoutSummaries(raw, userId);
        setMonthWorkouts(enriched);
        rememberShown(userId, `history.month.${targetYear}-${targetMonth}`, enriched);
      } catch (err) {
        setMonthError(err instanceof Error ? err.message : 'Failed to load workouts');
      } finally {
        setMonthLoading(false);
      }
    },
    [userId],
  );

  const loadRecent = useCallback(
    async (options: { silent?: boolean } = {}) => {
      if (!userId) return;
      const read = ++recentRead.current;
      const filter = muscleFilterRef.current;
      if (!options.silent) setRecentLoading(true);
      setRecentError(null);
      try {
        const history = await fetchWorkoutHistory(userId, 0, RECENT_PAGE_SIZE, filter);
        const rows = await enrichWorkoutSummaries(history.rows, userId);
        // A newer read (the filter changed meanwhile) wins.
        if (read !== recentRead.current) return;
        void loadGyms(rows.map((row) => row.id));
        setRecentWorkouts(rows);
        setRecentHasMore(history.hasMore);
        setRecentPage(0);
        if (filter === null) {
          rememberShown(userId, 'history.recent', { rows, hasMore: history.hasMore });
        }
      } catch (err) {
        if (read !== recentRead.current) return;
        setRecentError(err instanceof Error ? err.message : 'Failed to load workouts');
      } finally {
        if (read === recentRead.current) setRecentLoading(false);
      }
    },
    [userId, loadGyms],
  );

  // Only the very first focus should replace the calendar/list with
  // spinners -- every later focus (returning here after starting/completing
  // a workout) is a background refresh, same pattern as
  // DashboardScreen/ProfileScreen. loadActive never blanks anything itself
  // (no loading flag of its own), so it isn't silenced.
  const hasLoadedOnce = useRef(Boolean(shown.month && shown.recent));

  useEffect(() => {
    // Re-load every time this screen gains focus, not just on mount -- same
    // established convention as before, now covering all three data sources
    // (active workout, the viewed month, and the recent list) so returning
    // here after starting/completing a workout shows current data.
    const unsubscribe = navigation.addListener('focus', () => {
      const silent = hasLoadedOnce.current;
      loadActive();
      void loadNextRef.current();
      loadMonth(year, month, { silent });
      loadRecent({ silent });
      hasLoadedOnce.current = true;
    });
    return unsubscribe;
  }, [navigation, loadActive, loadMonth, loadRecent, year, month]);

  // A workout held in the list: what its own page offers -- Edit, Share and Delete -- in iPhone's
  // own menu. Deleting asks first (it can't be undone), then the month, the list and the lifetime
  // figures are read again without it.
  function workoutMenu(workout: EnrichedWorkoutSummary) {
    showItemMenu({
      title: workout.splitDayName ?? workout.name,
      actions: [
        {
          label: 'Edit',
          onPress: () => navigation.navigate('EditWorkout', { workoutId: workout.id }),
        },
        {
          label: 'Share',
          onPress: () => navigation.navigate('ShareWorkout', { workoutId: workout.id }),
        },
        {
          label: 'Delete',
          destructive: true,
          onPress: () =>
            confirmDestructive({
              title: 'Delete this workout?',
              message: 'It will be removed from your history. This cannot be undone.',
              confirmLabel: 'Delete',
              keepLabel: 'Keep it',
              onConfirm: () => {
                deleteWorkout(workout.id)
                  .then(() => {
                    void refetchAllTimeStats();
                    void loadMonth(year, month, { silent: true });
                    void loadRecent({ silent: true });
                  })
                  .catch((err: unknown) => {
                    haptic('error');
                    Alert.alert(
                      'Couldn’t delete the workout',
                      err instanceof Error ? err.message : 'Please try again.',
                    );
                  });
              },
            }),
        },
      ],
    });
  }

  async function handleLoadMoreRecent() {
    if (!userId || recentLoadingMore || !recentHasMore) return;
    setRecentLoadingMore(true);
    const read = recentRead.current;
    try {
      const next = recentPage + 1;
      const history = await fetchWorkoutHistory(
        userId,
        next,
        RECENT_PAGE_SIZE,
        muscleFilterRef.current,
      );
      const enriched = await enrichWorkoutSummaries(history.rows, userId);
      // The filter changed meanwhile: this page belongs to the list before.
      if (read !== recentRead.current) return;
      void loadGyms(enriched.map((row) => row.id));
      setRecentWorkouts((prev) => [...prev, ...enriched]);
      setRecentHasMore(history.hasMore);
      setRecentPage(next);
    } catch (err) {
      setRecentError(err instanceof Error ? err.message : 'Failed to load workouts');
    } finally {
      setRecentLoadingMore(false);
    }
  }

  const markedDateKeys = new Set(monthWorkouts.map((w) => isoToLocalDateKey(w.performedAt)));
  const monthSummary = computeMonthSummary(monthWorkouts);
  const selectedDayWorkouts = selectedDateKey
    ? monthWorkouts.filter((w) => isoToLocalDateKey(w.performedAt) === selectedDateKey)
    : [];

  // The page shows all at once: the first time, each part keeps its placeholder until the next
  // workout, the month and the recent workouts are all in (or a few seconds pass), then they show
  // together. After that, a part refreshing on its own (a month swiped to) shows its own.
  const nextPending = nextPlan === undefined && Boolean(themeLoading || activeWorkoutSplitId);
  const showPage = useShowAllAtOnce(!monthLoading && !recentLoading && !nextPending);
  // The Workouts tab's first-time tutorial, once the page is in.
  useOfferTutorial('workouts', showPage);
  const monthPending = monthLoading || !showPage;
  // Rest days: the month's days gone by with no workout, from the first one ever -- only once the
  // month's workouts are in, so a workout day never shows a moon while it's read.
  const restDays = monthPending
    ? new Set<string>()
    : restDayKeys(
        year,
        month,
        markedDateKeys,
        firstWorkoutDayKey([...allWorkouts, ...monthWorkouts]),
        todayKey,
      );
  const recentPending = recentLoading || !showPage;

  const hasAnyHistory = recentWorkouts.length > 0;
  const showEmptyState =
    muscleFilter === null && !recentPending && !recentError && !activeWorkout && !hasAnyHistory;
  const showFilteredEmpty =
    muscleFilter !== null && !recentPending && !recentError && recentWorkouts.length === 0;

  function chooseMuscle(next: MuscleGroup | 'all') {
    const filter = next === 'all' ? null : next;
    if (filter === muscleFilterRef.current) return;
    haptic('selection');
    muscleFilterRef.current = filter;
    setMuscleFilter(filter);
    void loadRecent();
  }

  return (
    <Screen
      contentContainerStyle={styles.content}
      // Its other pages (Workout Splits, the Exercise Library, Log a Past Workout) are in the side
      // menu, whose button is on the left.
      header={
        <AppHeader
          testID="workout-history-header"
          title="Workouts"
          menu
          menuTutorialTarget="workouts.menu"
        />
      }
    >
      {/* One widget: what's next -- the workout to resume, the next day, or a start -- over the
          month's calendar. */}
      <Card testID="workout-history-calendar-card">
        <TutorialTarget id="workouts.next">
          {!showPage ? (
            <Skeleton testID="workout-history-next-loading" height={176} radius={radii.lg} />
          ) : activeWorkout ? (
            <View testID="active-workout-banner">
              <Text style={[styles.actionLine, { color: colors.textPrimary }]}>
                You have a workout in progress
              </Text>
              {activeAssessment?.state === 'possibly_inactive' ? (
                <Text
                  testID="active-workout-idle-indicator"
                  style={[styles.actionLine, { color: colors.textSecondary }]}
                >
                  {`Last set logged ${formatIdleMinutes(activeAssessment.idleMinutes)}`}
                </Text>
              ) : null}
              <PrimaryButton
                testID="resume-active-workout"
                label={`Resume "${activeWorkout.name}"`}
                onPress={() =>
                  navigation.navigate('ActiveWorkout', { workoutId: activeWorkout.id })
                }
                accentColor={theme.accent}
                onAccentColor={theme.onAccent}
              />
            </View>
          ) : nextPlan ? (
            <View testID="workout-history-next">
              <Text style={[feedStyles.nextWorkoutEyebrow, { color: colors.textSecondary }]}>
                Next Workout
              </Text>
              <Text style={[feedStyles.nextWorkoutDayName, { color: colors.textPrimary }]}>
                {nextPlan.day.name}
              </Text>
              {nextPlan.day.muscleGroups.length > 0 ? (
                <Text style={[feedStyles.nextWorkoutMuscles, { color: colors.textSecondary }]}>
                  {musclesLabel(nextPlan.day)}
                </Text>
              ) : null}
              <Text style={[feedStyles.nextWorkoutMeta, { color: colors.textMuted }]}>
                {nextPlan.previousDayName
                  ? `Up next after ${nextPlan.previousDayName}`
                  : "Let's get started"}
              </Text>
              {/* Start Workout's own page, as Feed's Start Workout opens: the next day suggested,
                the split's other days, a group, or something different. */}
              <View style={feedStyles.nextWorkoutAction}>
                <PrimaryButton
                  testID="workout-history-start-workout"
                  label="Start Workout"
                  accessibilityLabel={`Start Workout. Next: ${nextPlan.day.name}${
                    nextPlan.day.muscleGroups.length > 0 ? `, ${musclesLabel(nextPlan.day)}` : ''
                  }`}
                  onPress={() => navigation.navigate('NewWorkout')}
                  accentColor={theme.accent}
                  onAccentColor={theme.onAccent}
                />
              </View>
            </View>
          ) : nextPending ? (
            <Skeleton testID="workout-history-next-loading" height={176} radius={radii.lg} />
          ) : (
            <View testID="workout-history-start">
              <Text style={[styles.actionLine, { color: colors.textPrimary }]}>
                {activeWorkoutSplitId || themeLoading
                  ? 'Ready to train?'
                  : 'Choose a workout split, and the next day is always one tap away.'}
              </Text>
              <PrimaryButton
                testID="start-new-workout"
                label="Start New Workout"
                onPress={() => navigation.navigate('NewWorkout')}
                accentColor={theme.accent}
                onAccentColor={theme.onAccent}
              />
              {!activeWorkoutSplitId && !themeLoading ? (
                <View style={styles.chooseSplitWrap}>
                  <TextButton
                    testID="workout-history-choose-split"
                    label="Choose a Workout Split"
                    onPress={() => navigation.navigate('ChooseWorkoutSplit')}
                  />
                </View>
              ) : null}
            </View>
          )}
        </TutorialTarget>

        <View style={styles.planDivider} />

        <TutorialTarget id="workouts.calendar">
          <MonthCalendar
            testID="workout-calendar"
            year={year}
            month={month}
            markedDateKeys={markedDateKeys}
            markedDescription="workout completed"
            // A day trained is one of the judges' lights, in chalk; the month follows the finger.
            markStyle="light"
            swipeable
            restDateKeys={restDays}
            selectedDateKey={selectedDateKey}
            todayKey={todayKey}
            accentColor={theme.accent}
            onAccentColor={theme.onAccent}
            onSelectDate={calendar.selectDate}
            onPrevMonth={calendar.prevMonth}
            onNextMonth={calendar.nextMonth}
          />
        </TutorialTarget>

        <CalendarLegend
          items={[
            { color: colors.chalk, label: 'Completed' },
            { color: theme.accent, label: 'Today' },
            { color: colors.textMuted, label: 'Rest day', icon: 'moon' },
          ]}
        />

        {monthError ? (
          <Text testID="workout-month-error" style={styles.errorText}>
            {monthError}
          </Text>
        ) : monthPending ? (
          <Skeleton testID="workout-month-loading" height={280} radius={radii.lg} />
        ) : (
          <View testID="workout-month-summary" style={styles.summaryRow}>
            <StatBlock
              testID="workout-month-total"
              value={String(monthSummary.totalWorkouts)}
              label="Workouts"
            />
            <StatBlock
              testID="workout-month-time"
              value={formatTotalTime(monthSummary.totalMinutes)}
              label="Total Time"
            />
            <StatBlock
              testID="workout-month-sets"
              value={String(monthSummary.totalSets)}
              label="Total Sets"
            />
          </View>
        )}
      </Card>

      {selectedDateKey ? (
        <Card testID="selected-day-section">
          <SectionHeader
            label={new Date(selectedDateKey).toLocaleDateString(undefined, {
              weekday: 'long',
              month: 'long',
              day: 'numeric',
            })}
          />
          {selectedDayWorkouts.length > 0 ? (
            selectedDayWorkouts.map((workout, index) => (
              <WorkoutRow
                key={workout.id}
                workout={workout}
                divider={index > 0}
                onPress={() => navigation.navigate('WorkoutDetail', { workoutId: workout.id })}
                onLongPress={() => workoutMenu(workout)}
              />
            ))
          ) : restDays.has(selectedDateKey) ? (
            <EmptyState
              testID="selected-day-rest"
              icon={<Feather name="moon" size={22} color={colors.textMuted} />}
              title="Rest day"
              description="No workout logged this day."
            />
          ) : (
            <EmptyState testID="selected-day-empty" title="No workout on this day" />
          )}
        </Card>
      ) : null}

      <TutorialTarget id="workouts.recent">
        <Card testID="workout-history-recent">
          <SectionHeader label="Recent Workouts" />
          {hasAnyHistory || muscleFilter !== null ? (
            <View style={styles.muscleFilter}>
              <FilterChips<MuscleGroup | 'all'>
                testID="workout-history-muscle-filter"
                options={[
                  { value: 'all', label: 'All' },
                  ...MUSCLE_GROUPS.filter((group) => group !== 'other').map((group) => ({
                    value: group,
                    label: MUSCLE_GROUP_LABELS[group],
                  })),
                ]}
                value={muscleFilter ?? 'all'}
                onChange={chooseMuscle}
                accentColor={theme.accent}
                onAccentColor={theme.onAccent}
              />
            </View>
          ) : null}

          {recentError ? (
            <ErrorState testID="workout-history-error" message={recentError} onRetry={loadRecent} />
          ) : recentPending ? (
            <SkeletonRows testID="workout-history-loading" count={4} />
          ) : showEmptyState ? (
            <EmptyState
              testID="workout-history-empty"
              title="No workouts yet. Complete your first workout and your training history will appear here."
            />
          ) : showFilteredEmpty && muscleFilter ? (
            <EmptyState
              testID="workout-history-filter-empty"
              title={`No finished workouts with ${MUSCLE_GROUP_LABELS[muscleFilter]} yet.`}
            />
          ) : (
            recentWorkouts.map((workout, index) => (
              <WorkoutRow
                key={workout.id}
                workout={workout}
                divider={index > 0}
                onPress={() => navigation.navigate('WorkoutDetail', { workoutId: workout.id })}
                onLongPress={() => workoutMenu(workout)}
                gymName={gyms.get(workout.id)}
              />
            ))
          )}

          {recentHasMore ? (
            <TextButton
              testID="workout-history-load-more"
              label="Load More"
              loading={recentLoadingMore}
              onPress={handleLoadMoreRecent}
            />
          ) : null}
        </Card>
      </TutorialTarget>
      {activeWorkout && activeAssessment ? (
        <UnfinishedWorkoutSheet
          visible={promptOpen}
          workoutName={activeWorkout.name}
          assessment={activeAssessment}
          finishing={finishingSuggested}
          onFinish={() => void finishSuggested()}
          onResume={() => {
            setPromptOpen(false);
            navigation.navigate('ActiveWorkout', { workoutId: activeWorkout.id });
          }}
          onNotNow={notNowSuggested}
        />
      ) : null}
      {finishError ? <Text testID="finish-suggested-error">{finishError}</Text> : null}
    </Screen>
  );
}
