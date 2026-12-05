import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useAuth } from '../auth/AuthProvider';
import { AppHeader } from '../design/AppHeader';
import { BottomSheet } from '../design/BottomSheet';
import { PrimaryButton, SecondaryButton, TextButton } from '../design/Button';
import { CrossFade } from '../design/CrossFade';
import { EmptyState } from '../design/EmptyState';
import { ErrorState } from '../design/ErrorState';
import { haptic } from '../design/haptics';
import { ListRow } from '../design/ListRow';
import { LoadingState } from '../design/LoadingState';
import { Part } from '../design/Part';
import { Screen } from '../design/Screen';
import { Text } from '../design/Text';
import { UnderlineTabs } from '../design/UnderlineTabs';
import { colors, radii, spacing, typeScale } from '../design/theme';
import { WorkoutFeedCard } from '../feed/WorkoutFeedCard';
import {
  endTrainerClient,
  listTrainerClients,
  regenerateTrainerClaimCode,
  updateTrainerClientProfile,
  type TrainerClient,
} from '../lib/api';
import { formatWeightKg } from '../lib/units';
import type { RootStackScreenProps } from '../navigation/types';
import { ageFromBirthday } from '../nutrition/calorieEstimationInput';
import { AllTimeSection } from '../progress/AllTimeSection';
import { CardioProgressSection } from '../progress/CardioProgressSection';
import { EditTopSetSheet, type TopSetToEdit } from '../progress/EditTopSetSheet';
import { FigureGenderProvider } from '../progress/figureSex';
import { computeLifetimeStats } from '../progress/lifetimeStats';
import { MuscleActivitySection } from '../progress/MuscleActivitySection';
import { SectionsInline } from '../progress/progressPage';
import { CLIENT_PROGRESS_SECTIONS, type ProgressSection } from '../progress/progressSections';
import { progressStyles } from '../progress/progressStyles';
import { TopSetsSection } from '../progress/TopSetsSection';
import { useProgressTheme } from '../progress/useProgressTheme';
import { SettingsNote } from '../settings/SettingsList';
import { settingsStyles } from '../settings/settingsStyles';
import { withAlpha } from '../theme/accentColor';
import { ClientAvatar } from '../trainer/ClientAvatar';
import { ClientBody, type BodyChange } from '../trainer/ClientBody';
import { ClientOverview } from '../trainer/ClientOverview';
import { ClientSplitSection } from '../trainer/ClientSplitSection';
import { fetchClientWorkoutFeed, fetchOpenLiveSession } from '../trainer/clientQueries';
import { fetchClientsNextDays } from '../trainer/clientSplit';
import { lastTrainedText, trainingFrom } from '../trainer/clientTraining';
import { clientSinceText, trainerClientStatusLabel } from '../trainer/trainerLabels';
import { WeekStrip } from '../trainer/WeekStrip';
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
import { useRangeFor } from '../workouts/topSetRanges';
import type { EnrichedWorkoutSummary } from '../workouts/workoutHistoryEnrichment';
import type { WorkoutSummary } from '../workouts/workoutQueries';

type Props = RootStackScreenProps<'TrainerClientDetail'>;

/** A client's page always shows pounds, whatever the trainer's own unit setting is. */
const CLIENT_WEIGHT_UNIT = 'lb';

type Tab = 'overview' | 'workouts' | 'progress' | 'split';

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

/**
 * One client, as a profile for their trainer (the Trainer Workspace redesign, Harbir's asks,
 * 2026-12-05): centred at the top, their picture in its rank frame, their name and username, how
 * long they've been your client (or, for someone not on Progresso yet or still to accept, that),
 * and their next split day; their height, weight and age, which you can change; their week as a
 * calendar row with how many workouts and when they last trained; then Start Workout (their live
 * workout, run on your phone -- Resume while one's going) beside Log Past. Under it, tabs:
 * Overview (what tells you how they're doing: the last eight weeks, this week against last, their
 * recent PRs and 1 rep maxes, the muscles they've trained most), Workouts (the same Feed cards the
 * client sees), Progress (Top Sets, Muscles, Cardio, All Time -- their own Progress, from their
 * workouts) and Split. Group Workout, Rep Ranges, Edit Details, Get Claim Code and End Trainer
 * Link sit behind the menu. The data comes under the trainer RLS policies, so a lapsed
 * subscription or ended link shows nothing.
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
  const [tab, setTab] = useState<Tab>('overview');
  // Their next split day, for the line under their name -- an extra: a failure leaves it off.
  const [nextDayName, setNextDayName] = useState<string | null | undefined>(undefined);
  const [progressSection, setProgressSection] = useState<ProgressSection>('TopSets');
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

  // Their height and weight, changed from their page -- then the page reads them again.
  async function saveBody(change: BodyChange) {
    if (!accessToken) return;
    await updateTrainerClientProfile(accessToken, clientId, change);
    haptic('success');
    await load();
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
  const age = client?.birthday ? ageFromBirthday(client.birthday) : null;
  // Someone on Progresso needs no saying so: how long they've been your client. Anyone else, why
  // they're different -- not on Progresso yet, or still to accept.
  const member = client !== null && client.status === 'active' && !client.awaitingClaim;
  const standing = client
    ? member
      ? clientSinceText(client.clientSince)
      : trainerClientStatusLabel(client)
    : null;
  // Their height and weight: a client you track or made, or (with the server's say-so) one with
  // an account of their own -- only while you train them.
  const bodyEditable = canLog;
  const weekLine = [
    `${training.thisWeek} ${training.thisWeek === 1 ? 'workout' : 'workouts'} this week`,
    `Last trained ${lastTrainedText(training.lastTrainedAt).toLowerCase()}`,
  ].join(' · ');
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
      {/* Only the first read shows placeholders: coming back, the page stays as it was. */}
      {loading && !data ? <LoadingState testID="trainer-client-detail-loading" /> : null}

      {error && !data ? (
        <SettingsNote>
          <ErrorState
            testID="trainer-client-detail-error"
            message={error}
            onRetry={() => void load()}
          />
        </SettingsNote>
      ) : null}

      {data && !client ? (
        <SettingsNote>
          <EmptyState
            testID="trainer-client-detail-gone"
            title="This client is no longer linked"
            description="You can't see or log workouts for them any more."
          />
        </SettingsNote>
      ) : null}

      {data && client ? (
        <>
          {/* Who they are, centred as a profile's top: their framed picture, name, how long
              they've been your client and what's next on their split. */}
          <View testID="trainer-client-profile" style={styles.profile}>
            <View style={styles.hero}>
              <ClientAvatar
                name={title}
                avatarUrl={client.avatarUrl}
                rankPeak={client.rankPeak}
                size={104}
                live={liveSession !== null}
                entrance
                testID="trainer-client-avatar"
              />
              <Text style={styles.name} numberOfLines={2} accessibilityRole="header">
                {title}
              </Text>
              {client.username ? (
                <Text testID="trainer-client-username" style={styles.username}>
                  @{client.username}
                </Text>
              ) : null}
              {standing ? (
                <Text testID="trainer-client-status" style={styles.status}>
                  {standing}
                </Text>
              ) : null}
              {canLog && nextDayName !== undefined ? (
                <View
                  testID="trainer-client-next"
                  style={[styles.nextPill, { backgroundColor: withAlpha(theme.accent, 0.14) }]}
                >
                  <Feather name="calendar" size={13} color={theme.accent} />
                  <Text style={[styles.nextText, { color: theme.accent }]} numberOfLines={1}>
                    {nextDayName ? `Next: ${nextDayName}` : 'No split yet'}
                  </Text>
                </View>
              ) : null}
            </View>

            <ClientBody client={client} age={age} editable={bodyEditable} onSave={saveBody} />

            {canLog ? (
              <View testID="trainer-client-week" style={styles.week}>
                <WeekStrip week={training.week} testID="trainer-client-week-days" />
                <Text testID="trainer-client-last-trained" style={styles.weekLine}>
                  {weekLine}
                </Text>
              </View>
            ) : null}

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
              { key: 'overview', label: 'Overview', icon: 'grid' },
              { key: 'workouts', label: 'Workouts', icon: 'activity' },
              { key: 'progress', label: 'Progress', icon: 'bar-chart-2' },
              // Their split, set and edited by you too -- only while you're their trainer.
              ...(canLog
                ? [{ key: 'split' as const, label: 'Split', icon: 'calendar' as const }]
                : []),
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
            {tab === 'overview' ? (
              <View testID="trainer-client-overview" style={styles.gutter}>
                <ClientOverview
                  workouts={data.allWorkouts}
                  history={data.allSetHistory}
                  rangeFor={rangeFor}
                  weightUnit={CLIENT_WEIGHT_UNIT}
                />
                {data.oneRepMaxes.length > 0 ? (
                  <Part title="1 Rep Maxes" testID="trainer-client-records">
                    {data.oneRepMaxes.map((max, index) => (
                      <View
                        key={max.exerciseId}
                        testID={`trainer-client-record-${max.exerciseId}`}
                        style={[styles.maxRow, index > 0 && styles.maxDivider]}
                        accessible
                        accessibilityLabel={`${max.exerciseName}, 1 Rep Max, ${formatWeightKg(max.weightKg, CLIENT_WEIGHT_UNIT)} ${CLIENT_WEIGHT_UNIT}`}
                      >
                        <Text style={styles.maxName} numberOfLines={1}>
                          {max.exerciseName}
                        </Text>
                        <Text style={styles.maxValue}>
                          {formatWeightKg(max.weightKg, CLIENT_WEIGHT_UNIT)} {CLIENT_WEIGHT_UNIT}
                        </Text>
                      </View>
                    ))}
                  </Part>
                ) : null}
              </View>
            ) : null}

            {tab === 'workouts' ? (
              <>
                {data.workouts.length === 0 ? (
                  <SettingsNote>
                    <Text testID="trainer-client-no-workouts" style={styles.empty}>
                      No finished workouts yet.
                    </Text>
                  </SettingsNote>
                ) : null}
                {data.workouts.map((workout, index) => (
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
                {data.hasMore ? (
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
                    <View testID="trainer-client-progress-section" style={styles.section}>
                      {progressSection === 'TopSets' ? (
                        <TopSetsSection
                          rangeFor={rangeFor}
                          history={data.allSetHistory}
                          weightUnit={CLIENT_WEIGHT_UNIT}
                          accentColor={theme.accent}
                          onAccentColor={theme.onAccent}
                          navigation={progressNavigation}
                          opensExercise={false}
                          onEdit={canLog ? setEditing : undefined}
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

                      {progressSection === 'AllTime' ? (
                        <AllTimeSection
                          rangeFor={rangeFor}
                          groups={progressGroups}
                          history={data.allSetHistory}
                          completedWorkouts={data.allWorkouts}
                          lifetimeStats={lifetimeStats}
                          totalCompletedSets={workingSets(data.allSetHistory).length}
                          totalPRs={totalPRs}
                          oneRepMaxes={data.oneRepMaxes}
                          weightUnit={CLIENT_WEIGHT_UNIT}
                          accentColor={theme.accent}
                          navigation={progressNavigation}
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

const styles = StyleSheet.create({
  page: {
    gap: spacing.lg,
    paddingBottom: spacing.xxl,
  },
  gutter: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
  },
  // A Progress section in the gutter, a little below its tabs.
  section: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
  },
  profile: {
    gap: spacing.xl,
    paddingHorizontal: spacing.lg,
  },
  hero: {
    alignItems: 'center',
    gap: spacing.xs,
  },
  name: {
    ...typeScale.title1,
    color: colors.textPrimary,
    textAlign: 'center',
    marginTop: spacing.md,
  },
  username: {
    ...typeScale.subhead,
    color: colors.textSecondary,
  },
  status: {
    ...typeScale.footnote,
    color: colors.textMuted,
    textAlign: 'center',
  },
  nextPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radii.pill,
    marginTop: spacing.sm,
    maxWidth: '100%',
  },
  nextText: {
    ...typeScale.label,
    flexShrink: 1,
  },
  week: {
    gap: spacing.md,
    paddingVertical: spacing.lg,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.hairline,
  },
  weekLine: {
    ...typeScale.footnote,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  action: {
    flex: 1,
  },
  maxRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
  },
  maxDivider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairline,
  },
  maxName: {
    ...typeScale.headline,
    color: colors.textPrimary,
    flex: 1,
  },
  maxValue: {
    ...typeScale.figureM,
    color: colors.textPrimary,
  },
  empty: {
    ...typeScale.subhead,
    color: colors.textMuted,
    textAlign: 'center',
  },
  endAction: {
    marginTop: spacing.md,
    alignItems: 'flex-start',
  },
});
