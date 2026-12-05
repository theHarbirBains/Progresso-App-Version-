import { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useAuth } from '../auth/AuthProvider';
import { AppHeader } from '../design/AppHeader';
import { PrimaryButton, SecondaryButton } from '../design/Button';
import { EmptyState } from '../design/EmptyState';
import { ErrorState } from '../design/ErrorState';
import { Screen } from '../design/Screen';
import { SkeletonRows } from '../design/Skeleton';
import { Text } from '../design/Text';
import { TextInput } from '../design/TextInput';
import { UnderlineTabs } from '../design/UnderlineTabs';
import { colors, spacing, typeScale } from '../design/theme';
import {
  getTrainerStatus,
  listGroups,
  listTrainerClients,
  type GroupSummary,
  type TrainerClient,
} from '../lib/api';
import { recallShown, rememberShown } from '../lib/lastShown';
import type { RootStackScreenProps } from '../navigation/types';
import { useProgressTheme } from '../progress/useProgressTheme';
import { SettingsGroup, SettingsNote, settingsListStyles } from '../settings/SettingsList';
import { CenteredFigures } from '../trainer/CenteredFigures';
import { ClientRosterRow } from '../trainer/ClientRosterRow';
import { clientName } from '../trainer/clientPicker';
import { fetchMyOpenLiveSessions, type TrainerOpenSession } from '../trainer/clientQueries';
import { fetchClientsNextDays } from '../trainer/clientSplit';
import { fetchClientsTraining, type ClientTraining } from '../trainer/clientTraining';
import { LiveNowSection } from '../trainer/LiveNowSection';
import type { NextWorkoutPlan } from '../workouts/nextWorkout';
import { useWorkspace } from '../workspace/WorkspaceContext';
import { WorkspaceSwitcher } from '../workspace/WorkspaceSwitcher';

type Props = RootStackScreenProps<'TrainerClients'>;

const byName = (a: TrainerClient, b: TrainerClient) =>
  clientName(a).localeCompare(clientName(b), undefined, { sensitivity: 'base' });

/** Whether you train them: active, with an account or tracked. */
function trains(client: TrainerClient): boolean {
  return client.status === 'active' && client.clientId !== null;
}

type NextDays = ReadonlyMap<string, NextWorkoutPlan | null>;

/**
 * A client's line on the roster: their next split day -- and first, only where it sets them apart,
 * that they're not on Progresso yet, or still to accept, or only invited (Harbir's call,
 * 2026-12-05: someone on Progresso needs no saying so).
 */
export function clientLine(client: TrainerClient, nextDays: NextDays): string {
  const apart =
    client.status === 'invited'
      ? 'Invite sent'
      : client.status === 'pending'
        ? 'Waiting for them to accept'
        : client.awaitingClaim
          ? 'Not on Progresso yet'
          : null;
  const next =
    client.clientId && nextDays.has(client.clientId)
      ? nextDays.get(client.clientId)
        ? `Next: ${nextDays.get(client.clientId)!.day.name}`
        : 'No split yet'
      : null;
  return [apart, next].filter(Boolean).join(' · ');
}

/** The roster's filters: everyone, by this week's training, or by what's waiting on them. */
export type RosterFilter = 'all' | 'week' | 'quiet' | 'tracked' | 'waiting';

const FILTER_LABELS: Record<RosterFilter, string> = {
  all: 'All',
  week: 'Trained This Week',
  quiet: 'Not Yet This Week',
  tracked: 'Not on Progresso',
  waiting: 'Waiting',
};

/** Whether a client is under a filter -- this week's training from `training`, where read. */
export function inFilter(
  client: TrainerClient,
  filter: RosterFilter,
  training: ReadonlyMap<string, ClientTraining>,
): boolean {
  const thisWeek = client.clientId ? (training.get(client.clientId)?.thisWeek ?? 0) : 0;
  switch (filter) {
    case 'all':
      return true;
    case 'week':
      return trains(client) && thisWeek > 0;
    case 'quiet':
      return trains(client) && thisWeek === 0;
    case 'tracked':
      return client.awaitingClaim;
    case 'waiting':
      return client.status === 'pending' || client.status === 'invited';
  }
}

/** Matches a name or username anywhere in it, ignoring case. An empty search matches everyone. */
export function matchesSearch(client: TrainerClient, query: string): boolean {
  const needle = query.trim().toLowerCase().replace(/^@/, '');
  if (needle === '') return true;
  return [client.displayName, client.username, client.email].some((field) =>
    (field ?? '').toLowerCase().includes(needle),
  );
}

/** A search box earns its place once the list is long enough to look through. */
const SEARCH_FROM = 6;

const NO_TRAINING: ReadonlyMap<string, ClientTraining> = new Map();

interface Roster {
  isTrainer: boolean;
  clients: TrainerClient[];
}

/**
 * The Trainer Workspace's home: every client at a glance (Harbir's asks, 2026-12-05). Centred at
 * the top, the coaching figure -- how many of your clients have trained this week -- with this
 * week's workouts, the last 30 days' and who's waiting; then **Group Workout** (your clients
 * training together, coached by you -- the page's first action) beside Add Client; what you're
 * running now (Live now); past a handful of clients, a search; tabs as Progress has them -- All,
 * Trained This Week, Not Yet This Week, Not on Progresso, Waiting; and the roster -- your clients,
 * then those you're waiting on -- each with their picture in its rank frame, their next split day,
 * when they last trained, and Live while you're running their workout. Read each time the page
 * comes into view (they train, and their splits change, elsewhere), starting from what it showed
 * last; only the first read shows placeholders, and an extra that can't be read (their training,
 * next days, what's live) leaves the page without it.
 */
export function TrainerClientsScreen({ navigation }: Props) {
  const { session, user } = useAuth();
  const accessToken = session?.access_token;
  const userId = user?.id;
  const { theme } = useProgressTheme();
  // The workspace switcher (absent outside the app shell, e.g. in a test).
  const workspace = useWorkspace();

  const [roster, setRoster] = useState<Roster | null>(
    () => recallShown<Roster>(userId, 'trainer.clients') ?? null,
  );
  const [error, setError] = useState<string | null>(null);
  // Each client's week -- null until read, so the page never says 0 trained before it knows.
  const [read, setTraining] = useState<ReadonlyMap<string, ClientTraining> | null>(null);
  const training = read ?? NO_TRAINING;
  const [nextDays, setNextDays] = useState<NextDays>(new Map());
  const [open, setOpen] = useState<TrainerOpenSession[]>([]);
  const [groupsLive, setGroupsLive] = useState<GroupSummary[]>([]);
  const [filter, setFilter] = useState<RosterFilter>('all');
  const [query, setQuery] = useState('');

  const loadExtras = useCallback(
    async (clients: TrainerClient[]) => {
      const trainedIds = clients.filter(trains).map((c) => c.clientId!);
      // Each extra on its own, so one failing never takes the others with it.
      await Promise.all([
        fetchClientsTraining(trainedIds)
          .then(setTraining)
          .catch(() => undefined),
        trainedIds.length > 0
          ? fetchClientsNextDays(trainedIds)
              .then(setNextDays)
              .catch(() => undefined)
          : Promise.resolve(),
        userId
          ? fetchMyOpenLiveSessions(userId)
              .then(setOpen)
              .catch(() => undefined)
          : Promise.resolve(),
        accessToken
          ? listGroups(accessToken)
              .then(setGroupsLive)
              .catch(() => undefined)
          : Promise.resolve(),
      ]);
    },
    [userId, accessToken],
  );

  const load = useCallback(async () => {
    if (!accessToken) return;
    setError(null);
    try {
      const { isTrainer } = await getTrainerStatus(accessToken);
      const clients = isTrainer ? await listTrainerClients(accessToken) : [];
      const next = { isTrainer, clients };
      setRoster(next);
      rememberShown(userId, 'trainer.clients', next);
      if (isTrainer && clients.length > 0) void loadExtras(clients);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load your clients');
    }
  }, [accessToken, userId, loadExtras]);

  // Each time the page comes into view -- the first included, so no separate mount read.
  useEffect(() => {
    const unsubscribe = navigation.addListener?.('focus', () => void load());
    return unsubscribe;
  }, [navigation, load]);
  // A navigator that never says (a test): read once.
  useEffect(() => {
    if (!navigation.addListener) void load();
  }, [navigation, load]);

  const clients = useMemo(() => roster?.clients ?? [], [roster]);
  const isTrainer = roster?.isTrainer === true;
  // Your clients (with an account or tracked), then those you're waiting on.
  const yours = useMemo(() => clients.filter(trains).sort(byName), [clients]);
  const waiting = useMemo(() => clients.filter((c) => !trains(c)).sort(byName), [clients]);
  const keep = (client: TrainerClient) =>
    inFilter(client, filter, training) && matchesSearch(client, query);
  const shownYours = yours.filter(keep);
  const shownWaiting = waiting.filter(keep);
  const live = new Set(open.map((session) => session.clientId));

  // The pool in figures.
  const trainedThisWeek = [...training.values()].filter((t) => t.thisWeek > 0).length;
  const workoutsThisWeek = [...training.values()].reduce((sum, t) => sum + t.thisWeek, 0);
  const workoutsThisMonth = [...training.values()].reduce((sum, t) => sum + t.last30, 0);
  const filters = useMemo(() => {
    const has = (f: RosterFilter) => clients.some((c) => inFilter(c, f, training));
    return (['all', 'week', 'quiet', 'tracked', 'waiting'] as const)
      .filter((f) => f === 'all' || has(f))
      .map((key) => ({ key, label: FILTER_LABELS[key], icon: 'users' as const }));
  }, [clients, training]);
  // A filter that's emptied (they all trained) goes back to All.
  const activeFilter = filters.some((f) => f.key === filter) ? filter : 'all';
  useEffect(() => {
    if (activeFilter !== filter) setFilter(activeFilter);
  }, [activeFilter, filter]);

  const goToAdd = () => navigation.navigate('TrainerClientForm');
  const goToGroup = () => navigation.navigate('TrainerGroupStart');

  function openDetail(client: TrainerClient) {
    if (!client.clientId) return;
    navigation.navigate('TrainerClientDetail', {
      clientId: client.clientId,
      clientName: client.displayName ?? undefined,
    });
  }

  function list(title: string, testID: string, rows: TrainerClient[]) {
    if (rows.length === 0) return null;
    return (
      <SettingsGroup testID={testID} title={title}>
        {rows.map((client, index) => {
          const openable = client.clientId !== null;
          return (
            <ClientRosterRow
              key={client.clientId ?? client.inviteId ?? `${title}-${index}`}
              testID={
                openable ? `trainer-client-${client.clientId}` : `trainer-invite-${client.inviteId}`
              }
              client={client}
              line={clientLine(client, nextDays)}
              training={
                client.clientId && trains(client) ? training.get(client.clientId) : undefined
              }
              live={client.clientId !== null && live.has(client.clientId)}
              first={index === 0}
              onPress={openable ? () => openDetail(client) : undefined}
            />
          );
        })}
      </SettingsGroup>
    );
  }

  return (
    <Screen
      scrollTestID="trainer-clients-scroll"
      contentContainerStyle={settingsListStyles.page}
      header={
        <AppHeader
          title="Clients"
          subtitle="Track workouts for the people you train"
          titleContent={workspace?.isTrainer ? <WorkspaceSwitcher /> : undefined}
          menu
          // In the Trainer Workspace, Add Client is in the side menu too; anywhere else it's here.
          rightAction={
            isTrainer && workspace?.workspace !== 'trainer'
              ? {
                  icon: 'plus',
                  onPress: goToAdd,
                  accessibilityLabel: 'Add client',
                  testID: 'trainer-clients-add',
                }
              : undefined
          }
          testID="trainer-clients-header"
        />
      }
    >
      {!roster && !error ? (
        <SettingsNote>
          <SkeletonRows testID="trainer-clients-loading" count={6} />
        </SettingsNote>
      ) : null}

      {error && !roster ? (
        <SettingsNote>
          <ErrorState testID="trainer-clients-error" message={error} onRetry={() => void load()} />
        </SettingsNote>
      ) : null}

      {roster && !roster.isTrainer ? (
        <SettingsNote>
          <EmptyState
            testID="trainer-clients-not-trainer"
            title="Trainer mode is not available"
            description="Clients are managed with a Trainer subscription."
          />
        </SettingsNote>
      ) : null}

      {isTrainer && clients.length === 0 ? (
        <SettingsNote>
          <EmptyState
            testID="trainer-clients-empty"
            title="No clients yet"
            description="Add someone to your client pool, even if they do not use Progresso yet. Track their workouts from the start."
            action={{ label: 'Add Client', onPress: goToAdd, testID: 'trainer-clients-empty-add' }}
          />
        </SettingsNote>
      ) : null}

      {isTrainer && clients.length > 0 ? (
        <>
          {/* The pool at a glance, centred: the coaching figure, then the week and month. */}
          <View testID="trainer-clients-summary" style={styles.summary}>
            {read ? (
              <View
                testID="trainer-clients-hero"
                style={styles.hero}
                accessible
                accessibilityLabel={`${trainedThisWeek} of ${yours.length} clients trained this week`}
              >
                <Text style={styles.heroValue}>
                  {trainedThisWeek}
                  <Text style={styles.heroTail}> of {yours.length}</Text>
                </Text>
                <Text style={styles.heroLabel}>trained this week</Text>
              </View>
            ) : null}
            <CenteredFigures
              figures={[
                {
                  testID: 'trainer-clients-count-workouts',
                  value: String(workoutsThisWeek),
                  label: 'Workouts This Week',
                },
                {
                  testID: 'trainer-clients-count-month',
                  value: String(workoutsThisMonth),
                  label: 'Last 30 Days',
                },
                {
                  testID: 'trainer-clients-count-waiting',
                  value: String(waiting.length),
                  label: 'Waiting',
                },
              ]}
            />
            {/* Training clients together: the page's first action (Harbir's ask). */}
            <View style={styles.actions}>
              <View style={styles.action}>
                <PrimaryButton
                  testID="trainer-clients-group"
                  label="Group Workout"
                  icon="users"
                  disabled={yours.length === 0}
                  onPress={goToGroup}
                  accentColor={theme.accent}
                  onAccentColor={theme.onAccent}
                />
              </View>
              <View style={styles.action}>
                <SecondaryButton
                  testID="trainer-clients-add-another"
                  label="Add Client"
                  icon="user-plus"
                  onPress={goToAdd}
                />
              </View>
            </View>
          </View>

          <LiveNowSection
            testID="trainer-clients"
            open={open}
            groups={groupsLive}
            clients={yours.map((client) => ({
              clientId: client.clientId!,
              name: clientName(client),
              avatarUrl: client.avatarUrl ?? null,
              rankPeak: client.rankPeak,
            }))}
            accent={theme.accent}
            onResume={(session) =>
              navigation.navigate('TrainerLiveWorkout', {
                workoutId: session.workoutId,
                clientId: session.clientId,
                clientName: session.clientName,
              })
            }
            onOpenGroup={(groupId) => navigation.navigate('GroupSession', { groupId })}
          />

          <View style={styles.tools}>
            {clients.length >= SEARCH_FROM ? (
              <View style={styles.gutter}>
                <TextInput
                  testID="trainer-clients-search"
                  placeholder="Search your clients"
                  value={query}
                  onChangeText={setQuery}
                  autoCapitalize="none"
                  returnKeyType="search"
                  leftAccessory={<Feather name="search" size={16} color={colors.textMuted} />}
                />
              </View>
            ) : null}
            {filters.length > 2 ? (
              <UnderlineTabs<RosterFilter>
                testID="trainer-clients-filters"
                categories={filters}
                active={activeFilter}
                onSelect={setFilter}
                accentColor={theme.accent}
                compact
              />
            ) : null}
          </View>

          {shownYours.length + shownWaiting.length === 0 ? (
            <SettingsNote testID="trainer-clients-none-match">
              <Text style={styles.none}>
                {query.trim() ? `No clients match “${query.trim()}”.` : 'No clients here.'}
              </Text>
            </SettingsNote>
          ) : null}

          {list('Your Clients', 'trainer-clients-list', shownYours)}
          {list('Waiting', 'trainer-clients-waiting', shownWaiting)}
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  summary: {
    gap: spacing.lg,
    paddingHorizontal: spacing.lg,
  },
  hero: {
    alignItems: 'center',
  },
  heroValue: {
    ...typeScale.figureHero,
    fontSize: 44,
    lineHeight: 48,
    color: colors.textPrimary,
  },
  heroTail: {
    ...typeScale.figureL,
    color: colors.textMuted,
  },
  heroLabel: {
    ...typeScale.subhead,
    color: colors.textSecondary,
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  action: {
    flex: 1,
  },
  tools: {
    gap: spacing.md,
  },
  gutter: {
    paddingHorizontal: spacing.lg,
  },
  none: {
    ...typeScale.subhead,
    color: colors.textSecondary,
    textAlign: 'center',
  },
});
