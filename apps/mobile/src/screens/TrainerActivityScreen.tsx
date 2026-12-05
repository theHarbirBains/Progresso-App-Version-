import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useAuth } from '../auth/AuthProvider';
import { AppHeader } from '../design/AppHeader';
import { SecondaryButton } from '../design/Button';
import { EmptyState } from '../design/EmptyState';
import { ErrorState } from '../design/ErrorState';
import { Screen } from '../design/Screen';
import { SkeletonCards } from '../design/Skeleton';
import { WorkoutFeedCard } from '../feed/WorkoutFeedCard';
import { listTrainerClients } from '../lib/api';
import { startOfDay } from '../lib/dayKey';
import { recallShown, rememberShown } from '../lib/lastShown';
import type { RootStackScreenProps } from '../navigation/types';
import { SettingsGroup, SettingsNote, settingsListStyles } from '../settings/SettingsList';
import { useProgressTheme } from '../progress/useProgressTheme';
import { clientName, pickableClients } from '../trainer/clientPicker';
import {
  fetchClientsActivity,
  fetchClientWorkoutFeed,
  type ClientActivityItem,
} from '../trainer/clientQueries';
import { ClientStrip, type StripClient } from '../trainer/ClientStrip';
import { useWorkspace } from '../workspace/WorkspaceContext';
import { WorkspaceSwitcher } from '../workspace/WorkspaceSwitcher';
import { spacing } from '../design/theme';

type Props = RootStackScreenProps<'TrainerActivity'>;

interface ActivityData {
  clients: StripClient[];
  items: ClientActivityItem[];
}

/** "Today", "Yesterday", else "Tuesday, Dec 1": the day a workout heads under. */
export function dayHeading(iso: string, now: Date = new Date()): string {
  const days = Math.round(
    (startOfDay(now).getTime() - startOfDay(new Date(iso)).getTime()) / (24 * 60 * 60 * 1000),
  );
  if (days === 0) return 'Today';
  if (days === 1) return 'Yesterday';
  return new Date(iso).toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  });
}

/** The items under their days, newest day first, in the order given. */
export function byDay(
  items: readonly ClientActivityItem[],
  now: Date = new Date(),
): { day: string; items: ClientActivityItem[] }[] {
  const days: { day: string; items: ClientActivityItem[] }[] = [];
  for (const item of items) {
    const day = dayHeading(item.workout.performedAt, now);
    const last = days[days.length - 1];
    if (last && last.day === day) last.items.push(item);
    else days.push({ day, items: [item] });
  }
  return days;
}

/**
 * The Trainer Workspace's Activity tab: every client's latest finished workouts in one feed, newest
 * first, under their days, as the same cards Feed shows -- the client's name, picture and rank frame
 * in the byline. Over it, a row of client faces (Harbir's ask, 2026-12-05): a tap shows just that
 * client's latest twenty, with their page a tap away; All goes back. Tapping a workout opens that
 * client. Read each time it comes into view (a client training, or you logging for them, changes
 * it elsewhere), starting from what it showed last.
 */
export function TrainerActivityScreen({ navigation }: Props) {
  const { session, user } = useAuth();
  const accessToken = session?.access_token;
  const userId = user?.id;
  const { weightUnit } = useProgressTheme();
  // The workspace switcher (absent outside the app shell, e.g. in a test).
  const workspace = useWorkspace();

  // What this page showed last time (lib/lastShown.ts): reopening the tab starts from it.
  const [data, setData] = useState<ActivityData | null>(
    () => recallShown<ActivityData>(userId, 'trainer.activity.v2') ?? null,
  );
  const [error, setError] = useState<string | null>(null);
  // One client chosen on the strip, and their own latest workouts.
  const [selected, setSelected] = useState<string | null>(null);
  const [theirs, setTheirs] = useState<ClientActivityItem[] | null>(null);
  const [theirsError, setTheirsError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!accessToken) return;
    setError(null);
    try {
      const all = await listTrainerClients(accessToken);
      // Active clients only -- an invite or request still waiting has nothing to read yet.
      const clients = pickableClients(all, new Set()).map((client) => ({
        clientId: client.clientId as string,
        name: clientName(client),
        avatarUrl: client.avatarUrl ?? null,
        rankPeak: client.rankPeak,
      }));
      const items = await fetchClientsActivity(clients);
      const next = { clients, items };
      setData(next);
      rememberShown(userId, 'trainer.activity.v2', next);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load activity');
    }
  }, [accessToken, userId]);

  // Loads each time the page comes into view -- including the first, so no separate mount load.
  useEffect(() => {
    const unsubscribe = navigation.addListener('focus', () => void load());
    return unsubscribe;
  }, [navigation, load]);

  // A client chosen: their own latest, read for them (only the latest choice is kept).
  const latestPick = useRef(0);
  const clients = data?.clients;
  const loadTheirs = useCallback(
    async (clientId: string) => {
      const mine = ++latestPick.current;
      setTheirs(null);
      setTheirsError(null);
      try {
        const { workouts } = await fetchClientWorkoutFeed(clientId, 0);
        const name = clients?.find((c) => c.clientId === clientId)?.name ?? 'Client';
        if (mine === latestPick.current) {
          setTheirs(workouts.map((workout) => ({ clientId, clientName: name, workout })));
        }
      } catch (err) {
        if (mine === latestPick.current) {
          setTheirsError(err instanceof Error ? err.message : 'Could not load their workouts');
        }
      }
    },
    [clients],
  );
  useEffect(() => {
    if (selected) void loadTheirs(selected);
  }, [selected, loadTheirs]);

  const faces = useMemo(
    () => new Map((data?.clients ?? []).map((client) => [client.clientId, client])),
    [data?.clients],
  );
  const shown = selected ? theirs : (data?.items ?? null);
  const days = useMemo(() => byDay(shown ?? []), [shown]);
  const chosen = selected ? faces.get(selected) : undefined;

  return (
    <Screen
      contentContainerStyle={settingsListStyles.page}
      header={
        <AppHeader
          testID="trainer-activity-header"
          title="Activity"
          titleContent={workspace?.isTrainer ? <WorkspaceSwitcher /> : undefined}
          menu
        />
      }
    >
      {error && !data ? (
        <SettingsNote>
          <ErrorState testID="trainer-activity-error" message={error} onRetry={() => void load()} />
        </SettingsNote>
      ) : null}

      {data && data.clients.length > 1 ? (
        <ClientStrip
          testID="trainer-activity-strip"
          clients={data.clients}
          selected={selected}
          onSelect={setSelected}
        />
      ) : null}

      {(!data && !error) || (selected && !theirs && !theirsError) ? (
        <SettingsNote>
          <SkeletonCards testID="trainer-activity-loading" heights={[220, 220]} />
        </SettingsNote>
      ) : null}

      {selected && theirsError ? (
        <SettingsNote>
          <ErrorState
            testID="trainer-activity-client-error"
            message={theirsError}
            onRetry={() => void loadTheirs(selected)}
          />
        </SettingsNote>
      ) : null}

      {shown && shown.length === 0 ? (
        <SettingsNote testID="trainer-activity-empty">
          <EmptyState
            title={chosen ? `No workouts from ${chosen.name} yet` : 'No client workouts yet'}
            description={
              chosen
                ? 'When they finish a workout, or you log one for them, it shows up here.'
                : 'When a client finishes a workout, or you log one for them, it shows up here, newest first.'
            }
          />
        </SettingsNote>
      ) : null}

      {/* As Feed's: each workout a row to the screen's edges, on a hairline after the first. */}
      {days.map(({ day, items }) => (
        <SettingsGroup key={day} title={day} testID={`trainer-activity-day-${day}`}>
          {items.map((item, index) => {
            const face = faces.get(item.clientId);
            return (
              <WorkoutFeedCard
                key={item.workout.id}
                idPrefix="trainer-activity-workout"
                divider={index > 0}
                workout={item.workout}
                authorName={item.clientName}
                avatarUrl={face?.avatarUrl ?? null}
                rankPeak={face?.rankPeak}
                timestamp={item.workout.performedAt}
                weightUnit={weightUnit}
                onPress={() =>
                  navigation.navigate('TrainerClientDetail', {
                    clientId: item.clientId,
                    clientName: item.clientName,
                  })
                }
              />
            );
          })}
        </SettingsGroup>
      ))}

      {chosen && theirs && theirs.length > 0 ? (
        <View style={styles.more}>
          <SecondaryButton
            testID="trainer-activity-open-client"
            label={`Open ${chosen.name}’s Page`}
            onPress={() =>
              navigation.navigate('TrainerClientDetail', {
                clientId: chosen.clientId,
                clientName: chosen.name,
              })
            }
          />
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  more: {
    paddingHorizontal: spacing.lg,
  },
});
