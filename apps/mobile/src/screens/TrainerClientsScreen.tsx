import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { AppHeader } from '../design/AppHeader';
import { PrimaryButton } from '../design/Button';
import { EmptyState } from '../design/EmptyState';
import { ErrorState } from '../design/ErrorState';
import { LoadingState } from '../design/LoadingState';
import { Screen } from '../design/Screen';
import { StatStrip } from '../design/StatStrip';
import { Text } from '../design/Text';
import { colors, typeScale } from '../design/theme';
import { getTrainerStatus, listTrainerClients, type TrainerClient } from '../lib/api';
import type { RootStackScreenProps } from '../navigation/types';
import { useProgressTheme } from '../progress/useProgressTheme';
import {
  SettingsGroup,
  SettingsNote,
  SettingsRow,
  settingsListStyles,
} from '../settings/SettingsList';
import { clientName } from '../trainer/clientPicker';
import { fetchClientsNextDays } from '../trainer/clientSplit';
import { trainerClientStatusLabel } from '../trainer/trainerLabels';
import type { NextWorkoutPlan } from '../workouts/nextWorkout';
import { useWorkspace } from '../workspace/WorkspaceContext';
import { WorkspaceSwitcher } from '../workspace/WorkspaceSwitcher';

type Props = RootStackScreenProps<'TrainerClients'>;

type State =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; isTrainer: boolean; clients: TrainerClient[] };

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

/**
 * A trainer's clients, grouped by what each one needs: the hero counts them and offers
 * Add Client, then one widget per group -- each client you train with their next split day
 * (Harbir's call, 2026-12-03), read each time the page comes into view (they train, and their
 * split changes, elsewhere). Trainer mode is workouts only; logging for a client is in
 * TrainerClientDetail.
 */
export function TrainerClientsScreen({ navigation }: Props) {
  const { session } = useAuth();
  const accessToken = session?.access_token;
  const { theme } = useProgressTheme();
  // The workspace switcher (absent outside the app shell, e.g. in a test).
  const workspace = useWorkspace();
  const [state, setState] = useState<State>({ status: 'loading' });

  const load = useCallback(async () => {
    if (!accessToken) return;
    setState({ status: 'loading' });
    try {
      const { isTrainer } = await getTrainerStatus(accessToken);
      const clients = isTrainer ? await listTrainerClients(accessToken) : [];
      setState({ status: 'ready', isTrainer, clients });
    } catch (err) {
      setState({
        status: 'error',
        message: err instanceof Error ? err.message : 'Could not load your clients',
      });
    }
  }, [accessToken]);

  useEffect(() => {
    void load();
  }, [load]);

  const isTrainer = state.status === 'ready' && state.isTrainer;
  const clients = useMemo(() => (state.status === 'ready' ? state.clients : []), [state]);

  // Each client you train's next split day -- a failure leaves the lines as they were.
  const [nextDays, setNextDays] = useState<NextDays>(new Map());
  const trainedIds = useMemo(
    () =>
      clients
        .filter((client) => client.status === 'active' && client.clientId !== null)
        .map((client) => client.clientId!),
    [clients],
  );
  const loadNextDays = useCallback(async () => {
    if (trainedIds.length === 0) return;
    try {
      setNextDays(await fetchClientsNextDays(trainedIds));
    } catch {
      // Only an extra on each line.
    }
  }, [trainedIds]);
  useEffect(() => {
    void loadNextDays();
  }, [loadNextDays]);
  // Back from a client's page (their split set or changed): read again.
  const focusedBefore = useRef(false);
  const loadNextDaysRef = useRef(loadNextDays);
  loadNextDaysRef.current = loadNextDays;
  useEffect(
    () =>
      navigation.addListener?.('focus', () => {
        if (focusedBefore.current) void loadNextDaysRef.current();
        focusedBefore.current = true;
      }),
    [navigation],
  );
  const groups = useMemo(() => groupClients(clients), [clients]);
  const activeCount = groups.active.length;
  const trackedCount = groups.tracked.length;
  const waitingCount = groups.pending.length + groups.invited.length;

  const goToAdd = () => navigation.navigate('TrainerClientForm');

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
      {state.status === 'loading' ? <LoadingState testID="trainer-clients-loading" /> : null}

      {state.status === 'error' ? (
        <SettingsNote>
          <ErrorState
            testID="trainer-clients-error"
            message={state.message}
            onRetry={() => void load()}
          />
        </SettingsNote>
      ) : null}

      {state.status === 'ready' && !state.isTrainer ? (
        <SettingsNote>
          <EmptyState
            testID="trainer-clients-not-trainer"
            title="Trainer mode is not available"
            description="Clients are managed with a Trainer subscription."
          />
        </SettingsNote>
      ) : null}

      {state.status === 'ready' && state.isTrainer && clients.length === 0 ? (
        <SettingsNote>
          <EmptyState
            testID="trainer-clients-empty"
            title="No clients yet"
            description="Add someone to your client pool, even if they do not use Progresso yet. Track their workouts from the start."
            action={{ label: 'Add Client', onPress: goToAdd, testID: 'trainer-clients-empty-add' }}
          />
        </SettingsNote>
      ) : null}

      {state.status === 'ready' && state.isTrainer && clients.length > 0 ? (
        <>
          {/* The pool at a glance: a strip of figures, then Add Client. */}
          <SettingsNote testID="trainer-clients-summary">
            <StatStrip
              figures={[
                {
                  testID: 'trainer-clients-count-active',
                  value: String(activeCount),
                  label: 'Active',
                },
                {
                  testID: 'trainer-clients-count-tracked',
                  value: String(trackedCount),
                  label: 'Tracked',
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
              onPress={goToAdd}
              accentColor={theme.accent}
              onAccentColor={theme.onAccent}
            />
          </SettingsNote>

          {groups.active.length > 0 ? (
            <ClientGroupCard
              title="Active"
              testID="trainer-clients-active"
              clients={groups.active}
              nextDays={nextDays}
              onOpen={openDetail}
            />
          ) : null}
          {groups.tracked.length > 0 ? (
            <ClientGroupCard
              title="Not on Progresso yet"
              hint="Their history waits here. They can link it later with a claim code."
              testID="trainer-clients-tracked"
              clients={groups.tracked}
              nextDays={nextDays}
              onOpen={openDetail}
            />
          ) : null}
          {groups.pending.length > 0 ? (
            <ClientGroupCard
              title="Waiting to accept"
              testID="trainer-clients-pending"
              clients={groups.pending}
              nextDays={nextDays}
              onOpen={openDetail}
            />
          ) : null}
          {groups.invited.length > 0 ? (
            <ClientGroupCard
              title="Invites sent"
              testID="trainer-clients-invited"
              clients={groups.invited}
              nextDays={nextDays}
              onOpen={openDetail}
            />
          ) : null}
        </>
      ) : null}
    </Screen>
  );

  function openDetail(client: TrainerClient) {
    if (!client.clientId) return;
    navigation.navigate('TrainerClientDetail', {
      clientId: client.clientId,
      clientName: client.displayName ?? undefined,
    });
  }
}

interface GroupCardProps {
  title: string;
  hint?: string;
  testID: string;
  clients: TrainerClient[];
  nextDays: NextDays;
  onOpen: (client: TrainerClient) => void;
}

/**
 * One group of clients under its quiet heading, its rows to the screen's edges (Meet Day,
 * section 8). An invite has no account yet, so its row has nothing to open and is shown without a
 * chevron.
 */
function ClientGroupCard({ title, hint, testID, clients, nextDays, onOpen }: GroupCardProps) {
  return (
    <SettingsGroup testID={testID} title={title}>
      {hint ? (
        <SettingsNote>
          <Text style={styles.hint}>{hint}</Text>
        </SettingsNote>
      ) : null}
      {clients.map((client, index) => {
        const openable = client.clientId !== null;
        return (
          <SettingsRow
            key={client.clientId ?? client.inviteId ?? `${title}-${index}`}
            testID={
              openable ? `trainer-client-${client.clientId}` : `trainer-invite-${client.inviteId}`
            }
            title={client.displayName ?? client.email ?? 'Unnamed client'}
            subtitle={clientLine(client, nextDays)}
            chevron={openable}
            first={index === 0}
            onPress={openable ? () => onOpen(client) : undefined}
          />
        );
      })}
    </SettingsGroup>
  );
}

const styles = {
  hint: {
    ...typeScale.subhead,
    color: colors.textSecondary,
  },
};
