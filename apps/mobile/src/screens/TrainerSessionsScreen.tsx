import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useAuth } from '../auth/AuthProvider';
import { AppHeader } from '../design/AppHeader';
import { PrimaryButton, SecondaryButton } from '../design/Button';
import { ErrorState } from '../design/ErrorState';
import { Screen } from '../design/Screen';
import { SkeletonCards } from '../design/Skeleton';
import { Text } from '../design/Text';
import { colors, radii, spacing, typeScale } from '../design/theme';
import { listGroups, listTrainerClients, type GroupSummary } from '../lib/api';
import { recallShown, rememberShown } from '../lib/lastShown';
import type { RootStackScreenProps } from '../navigation/types';
import { useProgressTheme } from '../progress/useProgressTheme';
import {
  SettingsGroup,
  SettingsNote,
  SettingsRow,
  settingsListStyles,
} from '../settings/SettingsList';
import { withAlpha } from '../theme/accentColor';
import { ClientAvatar } from '../trainer/ClientAvatar';
import { clientName, pickableClients } from '../trainer/clientPicker';
import {
  fetchMyOpenLiveSessions,
  type ActivityClient,
  type TrainerOpenSession,
} from '../trainer/clientQueries';
import { useWorkspace } from '../workspace/WorkspaceContext';
import { WorkspaceSwitcher } from '../workspace/WorkspaceSwitcher';

type Props = RootStackScreenProps<'TrainerSessions'>;

interface SessionsData {
  open: TrainerOpenSession[];
  /** The live group workouts you're in -- coaching your clients, or training with them. */
  groups: GroupSummary[];
  clients: ActivityClient[];
}

function startedLabel(iso: string): string {
  return `Started ${new Date(iso).toLocaleTimeString(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  })}`;
}

/**
 * The Trainer Workspace's Sessions tab: what you're running now, to pick back up -- each client's
 * live workout, in their rank frame, and each group workout you're in -- then a Group Workout of
 * your clients alone (Harbir's ask, 2026-12-05: coached, with nothing logged for you), then every
 * client with the two ways to log for them: Start their live workout as they train (or Resume
 * theirs), or Log one they've already done. Start opens Start Workout on their split, never asking
 * them -- the link is their say-so (Harbir's call, 2026-12-04); and only one client's live workout
 * runs at a time, so Start waits while another is open (a group is apart from that).
 */
export function TrainerSessionsScreen({ navigation }: Props) {
  const { session, user } = useAuth();
  const accessToken = session?.access_token;
  const userId = user?.id;
  const { theme } = useProgressTheme();
  // The workspace switcher (absent outside the app shell, e.g. in a test).
  const workspace = useWorkspace();

  // What this page showed last time (lib/lastShown.ts): reopening the tab starts from it.
  const [data, setData] = useState<SessionsData | null>(
    () => recallShown<SessionsData>(userId, 'trainer.sessions.v2') ?? null,
  );
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!accessToken || !userId) return;
    setError(null);
    try {
      const [open, clients, groups] = await Promise.all([
        fetchMyOpenLiveSessions(userId),
        listTrainerClients(accessToken),
        // The groups are an extra: a failure leaves them out.
        listGroups(accessToken).catch(() => [] as GroupSummary[]),
      ]);
      const next: SessionsData = {
        open,
        groups,
        // Active clients only (sorted by name) -- you can't log for someone who hasn't accepted yet.
        clients: pickableClients(clients, new Set()).map((client) => ({
          clientId: client.clientId as string,
          name: clientName(client),
          avatarUrl: client.avatarUrl ?? null,
          rankPeak: client.rankPeak,
        })),
      };
      setData(next);
      rememberShown(userId, 'trainer.sessions.v2', next);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load sessions');
    }
  }, [accessToken, userId]);

  // Loads each time the page comes into view -- including the first, so no separate mount load.
  useEffect(() => {
    const unsubscribe = navigation.addListener('focus', () => void load());
    return unsubscribe;
  }, [navigation, load]);

  // A trainer runs one client's live workout at a time (the database allows no second), so
  // while one is open the other clients' Start waits for it to finish.
  const running = data?.open[0];
  const groups = data?.groups ?? [];
  const faces = new Map((data?.clients ?? []).map((client) => [client.clientId, client]));

  function resume(open: TrainerOpenSession) {
    navigation.navigate('TrainerLiveWorkout', {
      workoutId: open.workoutId,
      clientId: open.clientId,
      clientName: open.clientName,
    });
  }

  // Their Start Workout page: the day of their split to start, or a custom workout.
  function start(client: ActivityClient) {
    navigation.navigate('NewWorkout', { client: { id: client.clientId, name: client.name } });
  }

  return (
    <Screen
      contentContainerStyle={settingsListStyles.page}
      header={
        <AppHeader
          testID="trainer-sessions-header"
          title="Sessions"
          titleContent={workspace?.isTrainer ? <WorkspaceSwitcher /> : undefined}
          menu
        />
      }
    >
      {error && !data ? (
        <SettingsNote>
          <ErrorState testID="trainer-sessions-error" message={error} onRetry={() => void load()} />
        </SettingsNote>
      ) : null}

      {!data && !error ? (
        <SettingsNote>
          <SkeletonCards testID="trainer-sessions-loading" />
        </SettingsNote>
      ) : null}

      {running || groups.length > 0 ? (
        <SettingsGroup testID="trainer-sessions-live" title="Live now">
          {data?.open.map((open, index) => {
            const face = faces.get(open.clientId);
            return (
              <SettingsRow
                key={open.workoutId}
                testID={`trainer-sessions-live-${open.workoutId}`}
                leading={
                  <ClientAvatar
                    name={open.clientName}
                    avatarUrl={face?.avatarUrl}
                    rankPeak={face?.rankPeak}
                    size={44}
                    live
                  />
                }
                title={open.clientName}
                subtitle={startedLabel(open.startedAt)}
                trailing={<ResumePill accent={theme.accent} />}
                chevron={false}
                accessibilityLabel={`${open.clientName}, ${startedLabel(open.startedAt)}, resume`}
                first={index === 0}
                onPress={() => resume(open)}
              />
            );
          })}
          {groups.map((group, index) => (
            <SettingsRow
              key={group.id}
              testID={`trainer-sessions-group-${group.id}`}
              leading={
                <View
                  style={[styles.groupWell, { backgroundColor: withAlpha(theme.accent, 0.14) }]}
                >
                  <Feather name="users" size={20} color={theme.accent} />
                </View>
              }
              title={group.name}
              subtitle={`Group workout · ${startedLabel(group.startedAt)}`}
              trailing={<ResumePill accent={theme.accent} />}
              chevron={false}
              accessibilityLabel={`${group.name}, group workout, ${startedLabel(group.startedAt)}, resume`}
              first={index === 0 && (data?.open.length ?? 0) === 0}
              onPress={() => navigation.navigate('GroupSession', { groupId: group.id })}
            />
          ))}
        </SettingsGroup>
      ) : null}

      {data && data.clients.length > 0 ? (
        <SettingsGroup testID="trainer-sessions-group-start" title="Train together">
          <SettingsRow
            testID="trainer-sessions-start-group"
            first
            leading={
              <View style={[styles.groupWell, { backgroundColor: withAlpha(theme.accent, 0.14) }]}>
                <Feather name="users" size={20} color={theme.accent} />
              </View>
            }
            title="Group Workout"
            subtitle="Coach several clients at once — just them, not you"
            onPress={() => navigation.navigate('TrainerGroupStart')}
          />
        </SettingsGroup>
      ) : null}

      {data ? (
        <SettingsGroup testID="trainer-sessions-clients" title="Your clients">
          {data.clients.length === 0 ? (
            <SettingsNote>
              <Text testID="trainer-sessions-no-clients" style={styles.note}>
                No clients yet. Add someone to start logging their workouts.
              </Text>
              <PrimaryButton
                testID="trainer-sessions-add-client"
                label="Add Client"
                onPress={() => navigation.navigate('TrainerClientForm')}
                accentColor={theme.accent}
                onAccentColor={theme.onAccent}
              />
            </SettingsNote>
          ) : (
            <>
              <SettingsNote>
                <Text testID="trainer-sessions-clients-note" style={styles.note}>
                  {running
                    ? `You run one client’s live workout at a time. Finish ${running.clientName}’s to start another, or log a past workout for anyone.`
                    : 'Start their workout as they train, or log one they’ve already done.'}
                </Text>
              </SettingsNote>
              {data.clients.map((client, index) => {
                const open = data.open.find((session) => session.clientId === client.clientId);
                return (
                  <SettingsRow
                    key={client.clientId}
                    testID={`trainer-sessions-client-${client.clientId}`}
                    leading={
                      <ClientAvatar
                        name={client.name}
                        avatarUrl={client.avatarUrl}
                        rankPeak={client.rankPeak}
                        size={44}
                        live={open !== undefined}
                      />
                    }
                    title={client.name}
                    first={index === 0}
                    trailing={
                      <View style={styles.actions}>
                        <SecondaryButton
                          testID={`trainer-sessions-log-${client.clientId}`}
                          label="Log"
                          size="sm"
                          onPress={() =>
                            navigation.navigate('TrainerLogWorkout', {
                              clientId: client.clientId,
                              clientName: client.name,
                            })
                          }
                        />
                        <PrimaryButton
                          testID={`trainer-sessions-start-${client.clientId}`}
                          label={open ? 'Resume' : 'Start'}
                          size="sm"
                          disabled={running !== undefined && !open}
                          accentColor={theme.accent}
                          onAccentColor={theme.onAccent}
                          onPress={() => (open ? resume(open) : start(client))}
                        />
                      </View>
                    }
                  />
                );
              })}
            </>
          )}
        </SettingsGroup>
      ) : null}
    </Screen>
  );
}

/** "Resume", quietly, at a live row's end. */
function ResumePill({ accent }: { accent: string }) {
  return (
    <View style={[styles.resume, { backgroundColor: withAlpha(accent, 0.16) }]}>
      <Feather name="play" size={12} color={accent} />
      <Text style={[styles.resumeText, { color: accent }]}>Resume</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  note: {
    ...typeScale.subhead,
    color: colors.textSecondary,
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  groupWell: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  resume: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radii.pill,
  },
  resumeText: {
    ...typeScale.label,
  },
});
