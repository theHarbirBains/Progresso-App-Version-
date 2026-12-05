import { useRangeFor } from '../workouts/topSetRanges';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { useAuth } from '../auth/AuthProvider';
import { AppHeader } from '../design/AppHeader';
import { BottomSheet } from '../design/BottomSheet';
import { PrimaryButton, SecondaryButton, TextButton } from '../design/Button';
import { EmptyState } from '../design/EmptyState';
import { ErrorState } from '../design/ErrorState';
import { CrossFade } from '../design/CrossFade';
import { haptic } from '../design/haptics';
import { ListRow } from '../design/ListRow';
import { LoadingState } from '../design/LoadingState';
import { Screen } from '../design/Screen';
import { Part } from '../design/Part';
import { StatStrip } from '../design/StatStrip';
import { Text } from '../design/Text';
import { UnderlineTabs } from '../design/UnderlineTabs';
import { colors, spacing, typeScale } from '../design/theme';
import { SettingsGroup, SettingsNote, SettingsRow } from '../settings/SettingsList';
import { settingsStyles } from '../settings/settingsStyles';
import { WorkoutFeedCard } from '../feed/WorkoutFeedCard';
import {
  endTrainerClient,
  listTrainerClients,
  regenerateTrainerClaimCode,
  type TrainerClient,
} from '../lib/api';
import { formatWeightKg, toKg } from '../lib/units';
import { ageFromBirthday } from '../nutrition/calorieEstimationInput';
import { feetAndInchesFromCm } from '../onboarding/weightHeightConversion';
import type { RootStackScreenProps } from '../navigation/types';
import { AllTimeSection } from '../progress/AllTimeSection';
import { CardioProgressSection } from '../progress/CardioProgressSection';
import { FigureGenderProvider } from '../progress/figureSex';
import { MuscleActivitySection } from '../progress/MuscleActivitySection';
import { SectionsInline } from '../progress/progressPage';
import { trainingFiguresFrom } from '../progress/trainingFigures';
import { computeLifetimeStats } from '../progress/lifetimeStats';
import { OverviewSection } from '../progress/OverviewSection';
import { CLIENT_PROGRESS_SECTIONS, type ProgressSection } from '../progress/progressSections';
import { progressStyles } from '../progress/progressStyles';
import { TopSetsSection } from '../progress/TopSetsSection';
import { EditTopSetSheet, type TopSetToEdit } from '../progress/EditTopSetSheet';
import { useProgressTheme } from '../progress/useProgressTheme';
import { TrainingFigures } from '../social/TrainingFigures';
import { ClientAvatar } from '../trainer/ClientAvatar';
import { ClientSplitSection } from '../trainer/ClientSplitSection';
import { fetchClientWorkoutFeed, fetchOpenLiveSession } from '../trainer/clientQueries';
import { fetchClientsNextDays } from '../trainer/clientSplit';
import { lastTrainedText, trainingFrom } from '../trainer/clientTraining';
import { trainerClientStatusLabel } from '../trainer/trainerLabels';
import { WeekLights } from '../trainer/WeekLights';
import {
  fetchAllExerciseHistory,
  groupByExercise,
  type HistoricalSetWithExercise,
} from '../workouts/allExerciseHistoryQueries';
import { workingSets } from '../workouts/exerciseHistoryGrouping';
import { fetchAllCompletedWorkouts } from '../progress/progressStatsQueries';
import {
  fetchAllExerciseRecords,
  fetchAllOneRepMaxes,
  type ExerciseRecordWithExercise,
  type OneRepMaxWithExercise,
} from '../workouts/prSummaryQueries';
import { formatSetValues } from '../workouts/setValues';
import type { EnrichedWorkoutSummary } from '../workouts/workoutHistoryEnrichment';
import type { WorkoutSummary } from '../workouts/workoutQueries';

type Props = RootStackScreenProps<'TrainerClientDetail'>;

/** A client's page always shows pounds, whatever the trainer's own unit setting is. */
const CLIENT_WEIGHT_UNIT = 'lb';

// Progress's tabs, without Steps (on the client's phone only). All Time is its workouts alone
// here: a trainer doesn't see a client's food.

type Tab = 'stats' | 'workouts' | 'progress' | 'split' | 'records';

interface ClientData {
  client: TrainerClient | null;
  workouts: EnrichedWorkoutSummary[];
  hasMore: boolean;
  allWorkouts: WorkoutSummary[];
  allSetHistory: HistoricalSetWithExercise[];
  /** The client's PRs: a weighted exercise's PR is its true 1RM. */
  oneRepMaxes: OneRepMaxWithExercise[];
  /** The client's most reps / longest time on bodyweight and timed exercises. */
  exerciseRecords: ExerciseRecordWithExercise[];
}

/** "5 ft 11 in" for a height stored in cm. */
function feetAndInchesText(heightCm: number): string {
  const { feet, inches } = feetAndInchesFromCm(heightCm);
  return `${feet} ft ${inches} in`;
}

/**
 * One client, as a profile for their trainer (the Trainer Workspace redesign, Harbir's ask,
 * 2026-12-05 -- "view their progress, stats, everything"): their picture in its rank frame, their
 * name, username and next split day, their week as lights with when they last trained, this week's,
 * the last 30 days' and all their workouts in figures, then Start Workout (their live workout, run
 * on your phone -- Resume while one's going) beside Log Past Workout. Under it, tabs: Stats (the
 * same workout figures their own profile's Stats shows, and their height, weight and age), Workouts
 * (the same Feed cards the client sees, with their top-set carousels), Progress (everything their
 * own Progress has from their workouts: Overview, Top Sets, Muscles, Cardio, All Time), Split and
 * Records. Rep Ranges, Edit Details, Get Claim Code and End Trainer Link sit behind the menu. The
 * data comes under the trainer RLS policies, so a lapsed subscription or ended link shows nothing.
 */
export function TrainerClientDetailScreen({ navigation, route }: Props) {
  const { clientId, clientName } = route.params;
  // The client's rep ranges: each top set is the heaviest within theirs.
  const rangeFor = useRangeFor(clientId);
  const { session, user } = useAuth();
  const accessToken = session?.access_token;
  const { theme } = useProgressTheme();

  const [data, setData] = useState<ClientData | null>(null);
  const [page, setPage] = useState(0);
  const [tab, setTab] = useState<Tab>('stats');
  // Their next split day, for the line under their name -- an extra: a failure leaves it off.
  const [nextDayName, setNextDayName] = useState<string | null | undefined>(undefined);
  const [progressSection, setProgressSection] = useState<ProgressSection>('Overview');
  const [manageOpen, setManageOpen] = useState(false);
  // A client's top set opened to fix it -- only while the link is active, as RLS requires.
  const [editing, setEditing] = useState<TopSetToEdit | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ending, setEnding] = useState(false);
  const [liveSession, setLiveSession] = useState<{
    id: string;
    name: string;
    startedAt: string;
  } | null>(null);

  const load = useCallback(async () => {
    if (!accessToken) return;
    setLoading(true);
    setError(null);
    try {
      const clients = await listTrainerClients(accessToken);
      const client = clients.find((row) => row.clientId === clientId) ?? null;
      if (!client) {
        setData({
          client: null,
          workouts: [],
          hasMore: false,
          allWorkouts: [],
          allSetHistory: [],
          oneRepMaxes: [],
          exerciseRecords: [],
        });
        return;
      }
      // The same whole-history reads ProgressOverviewScreen's own
      // AllTimeStatsProvider makes for the signed-in user, just scoped to
      // this client -- the trainer RLS policies (trainer_mode migration)
      // are what actually allow this.
      const [feed, allWorkouts, allSetHistory, oneRepMaxes, exerciseRecords] = await Promise.all([
        fetchClientWorkoutFeed(clientId, 0),
        fetchAllCompletedWorkouts(clientId),
        fetchAllExerciseHistory(clientId),
        fetchAllOneRepMaxes(clientId),
        fetchAllExerciseRecords(clientId),
      ]);
      setLiveSession(await fetchOpenLiveSession(clientId, user?.id ?? ''));
      if (client.status === 'active') {
        fetchClientsNextDays([clientId])
          .then((days) =>
            setNextDayName(days.has(clientId) ? (days.get(clientId)?.day.name ?? null) : undefined),
          )
          .catch(() => undefined);
      }
      setPage(0);
      setData({
        client,
        workouts: feed.workouts,
        hasMore: feed.hasMore,
        allWorkouts,
        allSetHistory,
        oneRepMaxes,
        exerciseRecords,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load this client');
    } finally {
      setLoading(false);
    }
  }, [accessToken, clientId, user?.id]);

  // Loads each time the page comes into view -- including the first, so no separate mount load --
  // and coming back from editing or logging a workout shows the change straight away. The split
  // is read again then too (back from its editor).
  const [focusKey, setFocusKey] = useState(0);
  useEffect(() => {
    const unsubscribe = navigation.addListener('focus', () => {
      void load();
      setFocusKey((key) => key + 1);
    });
    return unsubscribe;
  }, [navigation, load]);

  async function loadMore() {
    if (loadingMore || !data) return;
    setLoadingMore(true);
    try {
      const next = page + 1;
      const feed = await fetchClientWorkoutFeed(clientId, next);
      setData((prev) =>
        prev
          ? { ...prev, workouts: [...prev.workouts, ...feed.workouts], hasMore: feed.hasMore }
          : prev,
      );
      setPage(next);
    } catch (err) {
      Alert.alert('Could not load more', err instanceof Error ? err.message : 'Try again');
    } finally {
      setLoadingMore(false);
    }
  }

  async function getClaimCode() {
    if (!accessToken) return;
    try {
      const { claimCode } = await regenerateTrainerClaimCode(accessToken, clientId);
      navigation.navigate('TrainerClaimCode', {
        code: claimCode,
        clientId,
        clientName: client?.displayName ?? clientName,
      });
    } catch (err) {
      Alert.alert('Could not get a code', err instanceof Error ? err.message : 'Try again');
    }
  }

  function confirmEnd() {
    setManageOpen(false);
    Alert.alert(
      'End trainer link',
      'You will no longer be able to log workouts for this client or see their data. Their existing workouts are kept.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'End link',
          style: 'destructive',
          onPress: () => void endLink(),
        },
      ],
    );
  }

  async function endLink() {
    if (!accessToken || ending) return;
    setEnding(true);
    try {
      await endTrainerClient(accessToken, clientId);
      navigation.goBack();
    } catch (err) {
      Alert.alert('Could not end the link', err instanceof Error ? err.message : 'Try again');
      setEnding(false);
    }
  }

  const client = data?.client ?? null;
  const title = client?.displayName ?? clientName ?? 'Client';
  const canLog = client?.status === 'active';

  // Same derivations ProgressOverviewScreen makes from useAllTimeStats(),
  // just over this client's own fetched history instead of the signed-in
  // trainer's -- see the comment on fetchAllCompletedWorkouts/
  // fetchAllExerciseHistory in load() above.
  const progressGroups = useMemo(
    () => groupByExercise(data?.allSetHistory ?? []),
    [data?.allSetHistory],
  );
  const lifetimeStats = useMemo(
    () => computeLifetimeStats(data?.allWorkouts ?? []),
    [data?.allWorkouts],
  );
  const totalPRs = (data?.oneRepMaxes.length ?? 0) + (data?.exerciseRecords.length ?? 0);
  // Their week and counts, from the finished workouts already read.
  const training = useMemo(
    () =>
      trainingFrom(
        (data?.allWorkouts ?? []).map((workout) => ({
          userId: clientId,
          performedAt: workout.performedAt,
        })),
        [clientId],
      ).get(clientId)!,
    [data?.allWorkouts, clientId],
  );
  const figures = useMemo(
    () => trainingFiguresFrom(data?.allWorkouts ?? [], data?.allSetHistory ?? []),
    [data?.allWorkouts, data?.allSetHistory],
  );
  const today = (new Date().getDay() + 6) % 7;
  const age = client?.birthday ? ageFromBirthday(client.birthday) : null;
  const statusLine = client
    ? [
        trainerClientStatusLabel(client),
        nextDayName === undefined ? null : nextDayName ? `Next: ${nextDayName}` : 'No split yet',
      ]
        .filter(Boolean)
        .join(' · ')
    : '';
  // The four Progress section components type their own `navigation` prop as
  // RootStackScreenProps<'ProgressOverview'>['navigation'] -- cosmetic, since
  // all they ever call on it is `.navigate()`, which accepts any route in the
  // one shared RootStackParamList regardless of the current screen. Only
  // setParams' route-specific params type actually differs, which these
  // sections never call.
  const progressNavigation =
    navigation as unknown as RootStackScreenProps<'ProgressOverview'>['navigation'];

  return (
    <Screen
      scrollTestID="trainer-client-detail-scroll"
      contentContainerStyle={styles.page}
      header={
        <AppHeader
          title={title}
          onBack={() => navigation.goBack()}
          rightAction={
            client
              ? {
                  icon: 'more-horizontal',
                  onPress: () => setManageOpen(true),
                  accessibilityLabel: 'Client actions',
                  testID: 'trainer-client-manage',
                }
              : undefined
          }
          testID="trainer-client-detail-header"
        />
      }
    >
      {loading ? <LoadingState testID="trainer-client-detail-loading" /> : null}

      {!loading && error ? (
        <SettingsNote>
          <ErrorState
            testID="trainer-client-detail-error"
            message={error}
            onRetry={() => void load()}
          />
        </SettingsNote>
      ) : null}

      {!loading && !error && data && !client ? (
        <SettingsNote>
          <EmptyState
            testID="trainer-client-detail-gone"
            title="This client is no longer linked"
            description="You can't see or log workouts for them any more."
          />
        </SettingsNote>
      ) : null}

      {!loading && !error && client ? (
        <>
          {/* Who they are, their week and figures, then what to do: in the gutter, as a
              profile's top is (Meet Day, section 8). */}
          <View testID="trainer-client-profile" style={styles.profile}>
            <View style={styles.identity}>
              <ClientAvatar
                name={title}
                avatarUrl={client.avatarUrl}
                rankPeak={client.rankPeak}
                size={88}
                live={liveSession !== null}
                entrance
                testID="trainer-client-avatar"
              />
              <View style={styles.identityBody}>
                <Text style={styles.name} numberOfLines={2} accessibilityRole="header">
                  {title}
                </Text>
                {client.username ? (
                  <Text testID="trainer-client-username" style={styles.username}>
                    @{client.username}
                  </Text>
                ) : null}
                <Text testID="trainer-client-status" style={styles.status}>
                  {statusLine}
                </Text>
              </View>
            </View>

            {canLog ? (
              <View testID="trainer-client-week" style={styles.week}>
                <WeekLights
                  week={training.week}
                  today={today}
                  labelled
                  testID="trainer-client-week-lights"
                />
                <View style={styles.lastTrained}>
                  <Text style={styles.lastLabel}>Last trained</Text>
                  <Text testID="trainer-client-last-trained" style={styles.lastValue}>
                    {lastTrainedText(training.lastTrainedAt)}
                  </Text>
                </View>
              </View>
            ) : null}

            <StatStrip
              testID="trainer-client-figures"
              figures={[
                {
                  testID: 'trainer-client-figure-week',
                  value: String(training.thisWeek),
                  label: 'This Week',
                },
                {
                  testID: 'trainer-client-figure-month',
                  value: String(training.last30),
                  label: 'Last 30 Days',
                },
                {
                  testID: 'trainer-client-figure-total',
                  value: (data?.allWorkouts.length ?? 0).toLocaleString(),
                  label: 'All Workouts',
                },
              ]}
            />

            {/* Their live workout, run on your phone: Start opens Start Workout on their split --
                no asking them, your link is their say-so (Harbir's call, 2026-12-04) -- or Resume
                the one going; beside it, a workout they've done already. */}
            <View style={styles.actions}>
              <View style={styles.action}>
                {canLog && liveSession ? (
                  <PrimaryButton
                    testID="trainer-client-resume-live"
                    label="Resume Workout"
                    icon="play"
                    accentColor={theme.accent}
                    onAccentColor={theme.onAccent}
                    onPress={() =>
                      navigation.navigate('TrainerLiveWorkout', {
                        workoutId: liveSession.id,
                        clientId,
                        clientName: title,
                      })
                    }
                  />
                ) : (
                  <PrimaryButton
                    testID="trainer-client-start-workout"
                    label="Start Workout"
                    icon="play"
                    disabled={!canLog}
                    accentColor={theme.accent}
                    onAccentColor={theme.onAccent}
                    onPress={() =>
                      navigation.navigate('NewWorkout', { client: { id: clientId, name: title } })
                    }
                  />
                )}
              </View>
              <View style={styles.action}>
                <SecondaryButton
                  testID="trainer-client-log-workout"
                  label="Log Past"
                  icon="edit-3"
                  disabled={!canLog}
                  accessibilityLabel="Log Past Workout"
                  onPress={() =>
                    navigation.navigate('TrainerLogWorkout', { clientId, clientName: title })
                  }
                />
              </View>
            </View>
          </View>

          <UnderlineTabs<Tab>
            categories={[
              { key: 'stats', label: 'Stats', icon: 'grid' },
              { key: 'workouts', label: 'Workouts', icon: 'activity' },
              { key: 'progress', label: 'Progress', icon: 'bar-chart-2' },
              // Their split, set and edited by you too -- only while you're their trainer.
              ...(canLog
                ? [{ key: 'split' as const, label: 'Split', icon: 'calendar' as const }]
                : []),
              { key: 'records', label: 'Records', icon: 'award' },
            ]}
            active={tab}
            onSelect={(next) => {
              if (next !== tab) haptic('selection');
              setTab(next);
            }}
            accentColor={theme.accent}
            testID="trainer-client-tabs"
            compact
          />

          {/* A tab switched to fades up over the last, as a profile's do. */}
          <CrossFade swapKey={tab}>
            {tab === 'stats' ? (
              <View testID="trainer-client-stats" style={styles.gutter}>
                <TrainingFigures
                  testID="trainer-client-training"
                  idPrefix="trainer-client"
                  figures={figures}
                  weightUnit={CLIENT_WEIGHT_UNIT}
                  isSelf={false}
                />
                <Part title="Body">
                  <StatStrip
                    figures={[
                      {
                        testID: 'trainer-client-height-value',
                        value:
                          client.heightValue === null ? '—' : feetAndInchesText(client.heightValue),
                        label: 'Height',
                      },
                      {
                        testID: 'trainer-client-weight-value',
                        value:
                          client.weightValue === null
                            ? '—'
                            : `${formatWeightKg(toKg(client.weightValue, client.weightUnit), CLIENT_WEIGHT_UNIT)} ${CLIENT_WEIGHT_UNIT}`,
                        label: 'Weight',
                      },
                      {
                        testID: 'trainer-client-age-value',
                        value: age === null ? '—' : String(age),
                        label: 'Age',
                      },
                    ]}
                  />
                </Part>
              </View>
            ) : null}

            {tab === 'workouts' ? (
              <>
                {data?.workouts.length === 0 ? (
                  <SettingsNote>
                    <Text testID="trainer-client-no-workouts" style={styles.empty}>
                      No finished workouts yet.
                    </Text>
                  </SettingsNote>
                ) : null}
                {data?.workouts.map((workout, index) => (
                  <WorkoutFeedCard
                    key={workout.id}
                    idPrefix="trainer-client-workout"
                    divider={index > 0}
                    workout={workout}
                    authorName={title}
                    avatarUrl={client.avatarUrl}
                    rankPeak={client.rankPeak}
                    timestamp={workout.performedAt}
                    weightUnit={CLIENT_WEIGHT_UNIT}
                    onPress={() =>
                      navigation.navigate('WorkoutDetail', {
                        workoutId: workout.id,
                        clientId,
                        clientName: title,
                      })
                    }
                  />
                ))}
                {data?.hasMore ? (
                  <SettingsNote>
                    <SecondaryButton
                      testID="trainer-client-workouts-more"
                      label={loadingMore ? 'Loading…' : 'Load More'}
                      disabled={loadingMore}
                      onPress={() => void loadMore()}
                    />
                  </SettingsNote>
                ) : null}
              </>
            ) : null}

            {tab === 'records' ? (
              <SettingsGroup testID="trainer-client-records" title="Personal Records">
                {data?.oneRepMaxes.length === 0 && data.exerciseRecords.length === 0 ? (
                  <SettingsRow
                    first
                    title="No personal records yet"
                    testID="trainer-client-no-records"
                  />
                ) : null}
                {/* A weighted exercise's true 1 Rep Max. */}
                {data?.oneRepMaxes.map((max, index) => (
                  <SettingsRow
                    key={max.exerciseId}
                    testID={`trainer-client-record-${max.exerciseId}`}
                    title={max.exerciseName}
                    subtitle="1 Rep Max"
                    value={`${formatWeightKg(max.weightKg, CLIENT_WEIGHT_UNIT)} ${CLIENT_WEIGHT_UNIT}`}
                    first={index === 0}
                  />
                ))}
                {/* Bodyweight and timed exercises: the most reps, the longest time. */}
                {data?.exerciseRecords.map((record, index) => (
                  <SettingsRow
                    key={`${record.measurementType}-${record.exerciseId}`}
                    testID={`trainer-client-exercise-record-${record.exerciseId}`}
                    title={record.exerciseName}
                    subtitle={record.measurementType === 'timed' ? 'Longest' : 'Most Reps'}
                    value={formatSetValues(
                      {
                        measurementType: record.measurementType,
                        reps: record.value,
                        durationSeconds: record.value,
                      },
                      CLIENT_WEIGHT_UNIT,
                    )}
                    first={index === 0 && (data?.oneRepMaxes.length ?? 0) === 0}
                  />
                ))}
              </SettingsGroup>
            ) : null}

            {tab === 'split' && canLog ? (
              <ClientSplitSection
                client={{ id: clientId, name: title }}
                focusKey={focusKey}
                onEdit={(splitId) =>
                  navigation.navigate('WorkoutSplitForm', {
                    splitId,
                    forClient: { id: clientId, name: title },
                  })
                }
                onCreate={() =>
                  navigation.navigate('WorkoutSplitForm', {
                    activateOnCreate: true,
                    forClient: { id: clientId, name: title },
                  })
                }
                accentColor={theme.accent}
              />
            ) : null}

            {tab === 'progress' ? (
              <>
                <View style={progressStyles.tabsWrap}>
                  <UnderlineTabs
                    testID="trainer-client-progress-tabs"
                    categories={CLIENT_PROGRESS_SECTIONS}
                    active={progressSection}
                    onSelect={setProgressSection}
                    accentColor={theme.accent}
                    compact
                  />
                </View>

                {/* In the gutter, as Progress itself gives its sections -- laid out in this page's
                    own scroll, on the client's own figure. */}
                <SectionsInline>
                  <FigureGenderProvider gender={client.gender}>
                    <View testID="trainer-client-progress-section" style={styles.gutter}>
                      {progressSection === 'Overview' ? (
                        <OverviewSection
                          groups={progressGroups}
                          oneRepMaxes={data?.oneRepMaxes ?? []}
                          exerciseRecords={data?.exerciseRecords}
                          weightUnit={CLIENT_WEIGHT_UNIT}
                          accentColor={theme.accent}
                          navigation={progressNavigation}
                          onViewAllMilestones={() => setProgressSection('AllTime')}
                        />
                      ) : null}

                      {progressSection === 'TopSets' ? (
                        <TopSetsSection
                          rangeFor={rangeFor}
                          history={data?.allSetHistory ?? []}
                          weightUnit={CLIENT_WEIGHT_UNIT}
                          accentColor={theme.accent}
                          onAccentColor={theme.onAccent}
                          navigation={progressNavigation}
                          opensExercise={false}
                          onEdit={canLog ? setEditing : undefined}
                        />
                      ) : null}

                      {progressSection === 'AllTime' ? (
                        <AllTimeSection
                          rangeFor={rangeFor}
                          groups={progressGroups}
                          history={data?.allSetHistory ?? []}
                          completedWorkouts={data?.allWorkouts ?? []}
                          lifetimeStats={lifetimeStats}
                          totalCompletedSets={workingSets(data?.allSetHistory ?? []).length}
                          totalPRs={totalPRs}
                          oneRepMaxes={data?.oneRepMaxes ?? []}
                          weightUnit={CLIENT_WEIGHT_UNIT}
                          accentColor={theme.accent}
                          navigation={progressNavigation}
                        />
                      ) : null}

                      {progressSection === 'Muscles' ? (
                        <MuscleActivitySection
                          ownerId={clientId}
                          readAgain={focusKey}
                          accentColor={theme.accent}
                          onAccentColor={theme.onAccent}
                          weightUnit={CLIENT_WEIGHT_UNIT}
                        />
                      ) : null}

                      {progressSection === 'Cardio' ? (
                        <CardioProgressSection
                          ownerId={clientId}
                          accentColor={theme.accent}
                          onAccentColor={theme.onAccent}
                          onOpenWorkout={(workoutId) =>
                            navigation.navigate('WorkoutDetail', {
                              workoutId,
                              clientId,
                              clientName: title,
                            })
                          }
                        />
                      ) : null}
                    </View>
                  </FigureGenderProvider>
                </SectionsInline>
              </>
            ) : null}
          </CrossFade>
        </>
      ) : null}

      <BottomSheet
        visible={manageOpen}
        onClose={() => setManageOpen(false)}
        testID="trainer-client-manage-sheet"
      >
        <Text accessibilityRole="header" style={settingsStyles.sheetTitle}>
          Manage
        </Text>
        {client && client.status === 'active' ? (
          <ListRow
            testID="trainer-client-rep-ranges"
            title="Rep Ranges"
            subtitle="Their range, and exercises outside it"
            onPress={() => {
              setManageOpen(false);
              navigation.navigate('TrainerClientRepRanges', { clientId, clientName: title });
            }}
          />
        ) : null}
        {client && client.status === 'active' ? (
          <ListRow
            testID="trainer-client-group"
            title="Group Workout"
            subtitle="Coach them with other clients at once"
            divider
            onPress={() => {
              setManageOpen(false);
              navigation.navigate('TrainerGroupStart', { clientIds: [clientId] });
            }}
          />
        ) : null}
        {client?.source === 'managed' ? (
          <ListRow
            testID="trainer-client-edit"
            title="Edit Details"
            divider
            onPress={() => {
              setManageOpen(false);
              navigation.navigate('TrainerEditClient', { clientId });
            }}
          />
        ) : null}
        {client?.awaitingClaim ? (
          <ListRow
            testID="trainer-client-claim-code"
            title="Get Claim Code"
            subtitle="Hand this to them so they can link their history"
            divider
            onPress={() => {
              setManageOpen(false);
              void getClaimCode();
            }}
          />
        ) : null}
        <View style={styles.endAction}>
          <TextButton
            testID="trainer-client-end-link"
            label={ending ? 'Ending…' : 'End Trainer Link'}
            destructive
            disabled={ending}
            onPress={confirmEnd}
          />
        </View>
      </BottomSheet>
      <EditTopSetSheet
        target={editing}
        weightUnit={CLIENT_WEIGHT_UNIT}
        accentColor={theme.accent}
        onAccentColor={theme.onAccent}
        onClose={() => setEditing(null)}
        onSaved={() => void load()}
      />
    </Screen>
  );
}

const styles = {
  page: {
    gap: spacing.lg,
    paddingBottom: spacing.xxl,
  },
  gutter: {
    paddingHorizontal: spacing.lg,
  },
  profile: {
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
  },
  identity: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: spacing.lg,
  },
  identityBody: {
    flex: 1,
    gap: 2,
  },
  name: {
    ...typeScale.title1,
    color: colors.textPrimary,
  },
  username: {
    ...typeScale.subhead,
    color: colors.textSecondary,
  },
  status: {
    ...typeScale.footnote,
    color: colors.textMuted,
    marginTop: 2,
  },
  week: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    justifyContent: 'space-between' as const,
    gap: spacing.md,
    paddingVertical: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.hairline,
  },
  lastTrained: {
    alignItems: 'flex-end' as const,
    gap: 2,
    flexShrink: 1,
  },
  lastLabel: {
    ...typeScale.caption,
    color: colors.textMuted,
  },
  lastValue: {
    ...typeScale.figureS,
    color: colors.textPrimary,
  },
  actions: {
    flexDirection: 'row' as const,
    gap: spacing.sm,
  },
  action: {
    flex: 1,
  },
  empty: {
    ...typeScale.subhead,
    color: colors.textMuted,
  },
  endAction: {
    marginTop: spacing.md,
    alignItems: 'flex-start' as const,
  },
};
