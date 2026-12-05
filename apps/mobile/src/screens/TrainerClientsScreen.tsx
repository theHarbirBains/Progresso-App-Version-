import { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useAuth } from '../auth/AuthProvider';
import { AppHeader } from '../design/AppHeader';
import { PrimaryButton } from '../design/Button';
import { EmptyState } from '../design/EmptyState';
import { ErrorState } from '../design/ErrorState';
import { FilterChips } from '../design/FilterChips';
import { Screen } from '../design/Screen';
import { SkeletonRows } from '../design/Skeleton';
import { HeroFigure, StatStrip } from '../design/StatStrip';
import { Text } from '../design/Text';
import { TextInput } from '../design/TextInput';
import { colors, spacing, typeScale } from '../design/theme';
import { getTrainerStatus, listTrainerClients, type TrainerClient } from '../lib/api';
import { recallShown, rememberShown } from '../lib/lastShown';
import type { RootStackScreenProps } from '../navigation/types';
import { useProgressTheme } from '../progress/useProgressTheme';
import { SettingsGroup, SettingsNote, settingsListStyles } from '../settings/SettingsList';
import { ClientRosterRow } from '../trainer/ClientRosterRow';
import { clientName } from '../trainer/clientPicker';
import { fetchMyOpenLiveSessions } from '../trainer/clientQueries';
import { fetchClientsNextDays } from '../trainer/clientSplit';
import { fetchClientsTraining, type ClientTraining } from '../trainer/clientTraining';
import { trainerClientStatusLabel } from '../trainer/trainerLabels';
import type { NextWorkoutPlan } from '../workouts/nextWorkout';
import { useWorkspace } from '../workspace/WorkspaceContext';
import { WorkspaceSwitcher } from '../workspace/WorkspaceSwitcher';

type Props = RootStackScreenProps<'TrainerClients'>;

/** The groups a client list is split into, in the order they are shown. */
interface ClientGroups {
  active: TrainerClient[];
  tracked: TrainerClient[];
  pending: TrainerClient[];
  invited: TrainerClient[];
}

/**
 * Sorts each client into the one group that says what needs doing for them: a tracked
 * client with no account yet, an active client, a link they have not accepted, or an
 * invite that has not been opened. Each group is sorted by name.
 */
function groupClients(clients: TrainerClient[]): ClientGroups {
  const byName = (a: TrainerClient, b: TrainerClient) =>
    clientName(a).localeCompare(clientName(b), undefined, { sensitivity: 'base' });
  const groups: ClientGroups = { active: [], tracked: [], pending: [], invited: [] };
  for (const client of clients) {
    if (client.status === 'invited') groups.invited.push(client);
    else if (client.awaitingClaim) groups.tracked.push(client);
    else if (client.status === 'pending') groups.pending.push(client);
    else groups.active.push(client);
  }
  groups.active.sort(byName);
  groups.tracked.sort(byName);
  groups.pending.sort(byName);
  groups.invited.sort(byName);
  return groups;
}

type NextDays = ReadonlyMap<string, NextWorkoutPlan | null>;

/** A client's line: their link, and for one you train, their next split day (or that they've none). */
export function clientLine(client: TrainerClient, nextDays: NextDays): string {
  const status = trainerClientStatusLabel(client);
  if (!client.clientId || !nextDays.has(client.clientId)) return status;
  const next = nextDays.get(client.clientId);
  return `${status} · ${next ? `Next: ${next.day.name}` : 'No split yet'}`;
}

/** The roster's filters: everyone, by this week's training, or by what's waiting on them. */
export type RosterFilter = 'all' | 'week' | 'quiet' | 'tracked' | 'waiting';

/** Whether a client is under a filter -- this week's training from `training`, where read. */
export function inFilter(
  client: TrainerClient,
  filter: RosterFilter,
  training: ReadonlyMap<string, ClientTraining>,
): boolean {
  const trains = client.status === 'active' && client.clientId !== null;
  const thisWeek = client.clientId ? (training.get(client.clientId)?.thisWeek ?? 0) : 0;
  switch (filter) {
    case 'all':
      return true;
    case 'week':
      return trains && thisWeek > 0;
    case 'quiet':
      return trains && thisWeek === 0;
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

const NO_TRAINING: ReadonlyMap<string, ClientTraining> = new Map();

/** A search box earns its place once the list is long enough to look through. */
const SEARCH_FROM = 6;

interface Roster {
  isTrainer: boolean;
  clients: TrainerClient[];
}

/**
 * The Trainer Workspace's home: every client at a glance (Harbir's ask, 2026-12-05 -- "a good way
 * to view all clients"). The pool in figures -- clients, how many have trained this week, their
 * workouts this week, who's waiting -- and Add Client; then, past a handful of clients, a search;
 * filters for this week's training and what's waiting; and the roster, grouped by what needs doing
 * for each: every client's picture in its rank frame, their link and next split day, their week as
 * lights and when they last trained, Live while you're running their workout. Read each time the
 * page comes into view (they train, and their splits change, elsewhere), starting from what it
 * showed last; only the first read shows placeholders, and an extra that can't be read (the week,
 * the next day, who's live) leaves the rows without it.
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
  const [live, setLive] = useState<ReadonlySet<string>>(new Set());
  const [filter, setFilter] = useState<RosterFilter>('all');
  const [query, setQuery] = useState('');

  const loadExtras = useCallback(
    async (clients: TrainerClient[]) => {
      const trains = clients.filter((c) => c.status === 'active' && c.clientId !== null);
      const trainedIds = trains.map((c) => c.clientId!);
      // Next split days only for those you train with an account or tracked alike; each extra on
      // its own, so one failing never takes the others with it.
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
              .then((open) => setLive(new Set(open.map((session) => session.clientId))))
              .catch(() => undefined)
          : Promise.resolve(),
      ]);
    },
    [userId],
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
  const groups = useMemo(() => groupClients(clients), [clients]);
  const shown = useMemo(() => {
    const keep = (client: TrainerClient) =>
      inFilter(client, filter, training) && matchesSearch(client, query);
    return {
      active: groups.active.filter(keep),
      tracked: groups.tracked.filter(keep),
      pending: groups.pending.filter(keep),
      invited: groups.invited.filter(keep),
    };
  }, [groups, filter, training, query]);
  const shownCount =
    shown.active.length + shown.tracked.length + shown.pending.length + shown.invited.length;

  // The pool in figures.
  const trainedThisWeek = [...training.values()].filter((t) => t.thisWeek > 0).length;
  const workoutsThisWeek = [...training.values()].reduce((sum, t) => sum + t.thisWeek, 0);
  const workoutsThisMonth = [...training.values()].reduce((sum, t) => sum + t.last30, 0);
  // The clients you train: active, with an account or tracked.
  const trainingCount = groups.active.length + groups.tracked.length;
  const waitingCount = groups.pending.length + groups.invited.length;
  const filters = useMemo(() => {
    const has = (f: RosterFilter) => clients.some((c) => inFilter(c, f, training));
    return [
      { value: 'all' as const, label: 'All' },
      ...(has('week') ? [{ value: 'week' as const, label: 'Trained This Week' }] : []),
      ...(has('quiet') ? [{ value: 'quiet' as const, label: 'Not Yet This Week' }] : []),
      ...(has('tracked') ? [{ value: 'tracked' as const, label: 'Not on Progresso' }] : []),
      ...(has('waiting') ? [{ value: 'waiting' as const, label: 'Waiting' }] : []),
    ];
  }, [clients, training]);
  // A filter that's emptied (they all trained) goes back to All.
  const activeFilter = filters.some((f) => f.value === filter) ? filter : 'all';
  useEffect(() => {
    if (activeFilter !== filter) setFilter(activeFilter);
  }, [activeFilter, filter]);

  const today = (new Date().getDay() + 6) % 7;
  const goToAdd = () => navigation.navigate('TrainerClientForm');

  function openDetail(client: TrainerClient) {
    if (!client.clientId) return;
    navigation.navigate('TrainerClientDetail', {
      clientId: client.clientId,
      clientName: client.displayName ?? undefined,
    });
  }

  function group(title: string, testID: string, rows: TrainerClient[], hint?: string) {
    if (rows.length === 0) return null;
    return (
      <SettingsGroup testID={testID} title={title}>
        {hint ? (
          <SettingsNote>
            <Text style={styles.hint}>{hint}</Text>
          </SettingsNote>
        ) : null}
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
              training={client.clientId ? training.get(client.clientId) : undefined}
              today={today}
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
          // In the Trainer Workspace, Add Client is in the side menu (Harbir's call: nothing
          // doubled up); anywhere else it stays here.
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
          {/* The pool at a glance: a strip of figures, then Add Client. */}
          <SettingsNote testID="trainer-clients-summary">
            {/* The coaching figure: how many of the clients you train have trained this week. */}
            {read ? (
              <HeroFigure
                testID="trainer-clients-hero"
                value={String(trainedThisWeek)}
                tail={` of ${trainingCount}`}
                label="trained this week"
                accessibilityLabel={`${trainedThisWeek} of ${trainingCount} clients trained this week`}
              />
            ) : null}
            <StatStrip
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
                  value: String(waitingCount),
                  label: 'Waiting',
                },
              ]}
            />
            <PrimaryButton
              testID="trainer-clients-add-another"
              label="Add Client"
              icon="user-plus"
              onPress={goToAdd}
              accentColor={theme.accent}
              onAccentColor={theme.onAccent}
            />
          </SettingsNote>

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
              <FilterChips
                testID="trainer-clients-filters"
                options={filters}
                value={activeFilter}
                onChange={setFilter}
                accentColor={theme.accent}
                onAccentColor={theme.onAccent}
              />
            ) : null}
          </View>

          {shownCount === 0 ? (
            <SettingsNote testID="trainer-clients-none-match">
              <Text style={styles.hint}>
                {query.trim() ? `No clients match “${query.trim()}”.` : 'No clients here.'}
              </Text>
            </SettingsNote>
          ) : null}

          {group('Active', 'trainer-clients-active', shown.active)}
          {group(
            'Not on Progresso yet',
            'trainer-clients-tracked',
            shown.tracked,
            'Their history waits here. They can link it later with a claim code.',
          )}
          {group('Waiting to accept', 'trainer-clients-pending', shown.pending)}
          {group('Invites sent', 'trainer-clients-invited', shown.invited)}
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  hint: {
    ...typeScale.subhead,
    color: colors.textSecondary,
  },
  tools: {
    gap: spacing.md,
    marginTop: -spacing.sm,
  },
  gutter: {
    paddingHorizontal: spacing.lg,
  },
});
