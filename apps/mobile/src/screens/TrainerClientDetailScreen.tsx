import { useRangeFor } from '../workouts/topSetRanges';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, View } from 'react-native';
import { useAuth } from '../auth/AuthProvider';
import { AppHeader } from '../design/AppHeader';
import { Avatar } from '../design/Avatar';
import { BottomSheet } from '../design/BottomSheet';
import { PrimaryButton, SecondaryButton, TextButton } from '../design/Button';
import { EmptyState } from '../design/EmptyState';
import { ErrorState } from '../design/ErrorState';
import { CrossFade } from '../design/CrossFade';
import { haptic } from '../design/haptics';
import { ListRow } from '../design/ListRow';
import { LoadingState } from '../design/LoadingState';
import { Screen } from '../design/Screen';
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
  startLiveWorkout,
  type TrainerClient,
} from '../lib/api';
import { formatWeightKg, toKg } from '../lib/units';
import { feetAndInchesFromCm } from '../onboarding/weightHeightConversion';
import type { RootStackScreenProps } from '../navigation/types';
import { AllTimeSection } from '../progress/AllTimeSection';
import { computeLifetimeStats } from '../progress/lifetimeStats';
import { OverviewSection } from '../progress/OverviewSection';
import { CLIENT_PROGRESS_SECTIONS, type ProgressSection } from '../progress/progressSections';
import { progressStyles } from '../progress/progressStyles';
import { TopSetsSection } from '../progress/TopSetsSection';
import { EditTopSetSheet, type TopSetToEdit } from '../progress/EditTopSetSheet';
import { useProgressTheme } from '../progress/useProgressTheme';
import { ClientSplitSection } from '../trainer/ClientSplitSection';
import { fetchClientWorkoutFeed, fetchOpenLiveSession } from '../trainer/clientQueries';
import { trainerClientStatusLabel } from '../trainer/trainerLabels';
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

type Tab = 'workouts' | 'split' | 'records' | 'progress';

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
 * One client, as a profile for their trainer: an identity card with the logging action,
 * then Workouts (the same Feed cards the client sees, with their top-set carousels) and
 * Records. Edit Details, Start Live Session, Get Claim Code and End Trainer Link sit
 * behind the menu, so the page itself stays about the person. The data comes under the
 * trainer RLS policies, so a lapsed subscription or ended link shows nothing.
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
  const [tab, setTab] = useState<Tab>('workouts');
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

  async function startLive() {
    if (!accessToken) return;
    try {
      const startedAt = new Date().toISOString();
      const { workoutId } = await startLiveWorkout(accessToken, clientId, 'Live session');
      navigation.navigate('TrainerLiveWorkout', {
        workoutId,
        clientId,
        clientName: client?.displayName ?? clientName,
        startedAt,
      });
    } catch (err) {
      Alert.alert('Could not start the session', err instanceof Error ? err.message : 'Try again');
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
  const initial = title.charAt(0).toUpperCase();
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
          {/* Who they are, their height and weight, then what to do: in the gutter, as a
              profile's top is (Meet Day, section 8). */}
          <View testID="trainer-client-profile" style={styles.profile}>
            <View style={styles.identity}>
              <Avatar
                initial={initial}
                size={64}
                iconSize={28}
                iconColor={colors.textSecondary}
                initialStyle={styles.identityInitial}
              />
              <View style={styles.identityBody}>
                <Text style={styles.name} numberOfLines={1}>
                  {title}
                </Text>
                <Text style={styles.status}>{trainerClientStatusLabel(client)}</Text>
              </View>
            </View>
            <StatStrip
              figures={[
                {
                  testID: 'trainer-client-height-value',
                  value: client.heightValue === null ? '—' : feetAndInchesText(client.heightValue),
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
              ]}
            />
            <PrimaryButton
              testID="trainer-client-log-workout"
              label="Log Workout"
              disabled={!canLog}
              accentColor={theme.accent}
              onAccentColor={theme.onAccent}
              onPress={() =>
                navigation.navigate('TrainerLogWorkout', { clientId, clientName: title })
              }
            />
            {client.status === 'active' && liveSession ? (
              <SecondaryButton
                testID="trainer-client-resume-live"
                label="Resume Live Session"
                onPress={() =>
                  navigation.navigate('TrainerLiveWorkout', {
                    workoutId: liveSession.id,
                    clientId,
                    clientName: client.displayName ?? clientName,
                    startedAt: liveSession.startedAt,
                  })
                }
              />
            ) : null}
          </View>

          <UnderlineTabs<Tab>
            categories={[
              { key: 'workouts', label: 'Workouts', icon: 'activity' },
              // Their split, set and edited by you too -- only while you're their trainer.
              ...(canLog
                ? [{ key: 'split' as const, label: 'Split', icon: 'calendar' as const }]
                : []),
              { key: 'records', label: 'Records', icon: 'award' },
              { key: 'progress', label: 'Progress', icon: 'bar-chart-2' },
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
            {tab === 'workouts' ? (
              <>
                <SettingsNote>
                  <SecondaryButton
                    testID="trainer-client-log-past"
                    label="Log Past Workout"
                    onPress={() =>
                      navigation.navigate('TrainerLogWorkout', { clientId, clientName: title })
                    }
                  />
                  {data?.workouts.length === 0 ? (
                    <Text testID="trainer-client-no-workouts" style={styles.empty}>
                      No finished workouts yet.
                    </Text>
                  ) : null}
                </SettingsNote>
                {data?.workouts.map((workout, index) => (
                  <WorkoutFeedCard
                    key={workout.id}
                    idPrefix="trainer-client-workout"
                    divider={index > 0}
                    workout={workout}
                    authorName={title}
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

                {/* In the gutter, as Progress itself gives its sections. */}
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
                </View>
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
        {client && client.status === 'active' && !liveSession ? (
          <ListRow
            testID="trainer-client-start-live"
            title="Start Live Session"
            subtitle="Log their workout as it happens"
            onPress={() => {
              setManageOpen(false);
              void startLive();
            }}
          />
        ) : null}
        {client && client.status === 'active' ? (
          <ListRow
            testID="trainer-client-rep-ranges"
            title="Rep Ranges"
            subtitle="Their range, and exercises outside it"
            divider={!liveSession}
            onPress={() => {
              setManageOpen(false);
              navigation.navigate('TrainerClientRepRanges', { clientId, clientName: title });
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
    gap: spacing.md,
  },
  identityInitial: {
    ...typeScale.title2,
    color: colors.textSecondary,
  },
  identityBody: {
    flex: 1,
  },
  name: {
    ...typeScale.title2,
    color: colors.textPrimary,
  },
  status: {
    ...typeScale.footnote,
    color: colors.textSecondary,
    marginTop: 2,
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
