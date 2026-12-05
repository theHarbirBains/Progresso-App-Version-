import { useEffect, useMemo, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useAuth } from '../auth/AuthProvider';
import { AppHeader } from '../design/AppHeader';
import { Avatar, nameInitial } from '../design/Avatar';
import { PrimaryButton, SecondaryButton, TextButton } from '../design/Button';
import { ErrorState } from '../design/ErrorState';
import { haptic } from '../design/haptics';
import { ListRow } from '../design/ListRow';
import { Part } from '../design/Part';
import { Screen } from '../design/Screen';
import { SkeletonRows } from '../design/Skeleton';
import { SwipeBack } from '../design/SwipeBack';
import { Text } from '../design/Text';
import { TextInput } from '../design/TextInput';
import { colors, spacing, typeScale } from '../design/theme';
import {
  createGroup,
  getTrainerStatus,
  listFollowing,
  listTrainerClients,
  type FollowUser,
  type TrainerClient,
} from '../lib/api';
import type { RootStackScreenProps } from '../navigation/types';
import { useProgressTheme } from '../progress/useProgressTheme';
import { pickableClients, clientName } from '../trainer/clientPicker';
import { useProfileIfAny } from '../profile/profileContext';
import { CrewStack, type CrewMember } from '../workouts/CrewStack';
import { fetchWorkoutSplitDetail, type WorkoutSplitDay } from '../workouts/workoutSplitQueries';

type Props = RootStackScreenProps<'GroupStart'>;

/** The two steps: who is working out today, then which workout they are doing. */
type Step = 'people' | 'workout';

/** The workout choice for "create my own"; any other value is a split day's id. */
const OWN = 'own';

/**
 * Working out as a group, opened from Start Workout. Step one asks who is working out
 * today (friends, the trainer's clients, or guests by name). Step two is the workout:
 * create their own with a name, or choose a day from their own split. Friends and
 * clients join the group straight away; a guest needs no account.
 */
export function GroupStartScreen({ navigation, route }: Props) {
  const { session } = useAuth();
  const accessToken = session?.access_token;
  const { theme, activeWorkoutSplitId } = useProgressTheme();
  const me = useProfileIfAny();

  const [friends, setFriends] = useState<FollowUser[]>([]);
  const [clients, setClients] = useState<TrainerClient[]>([]);
  const [days, setDays] = useState<WorkoutSplitDay[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [step, setStep] = useState<Step>('people');
  // A friend chosen already: Work Out Together on their profile opens here with them ticked.
  const [pickedFriends, setPickedFriends] = useState<Set<string>>(
    () => new Set(route?.params?.invite ? [route.params.invite] : []),
  );
  const [pickedClients, setPickedClients] = useState<Set<string>>(new Set());
  const [guests, setGuests] = useState<string[]>([]);
  const [guestName, setGuestName] = useState('');

  const [workout, setWorkout] = useState<string | null>(null);
  const [ownName, setOwnName] = useState('');
  const [starting, setStarting] = useState(false);

  useEffect(() => {
    if (!accessToken) return;
    let cancelled = false;
    async function load() {
      try {
        const [following, status] = await Promise.all([
          listFollowing(accessToken!),
          getTrainerStatus(accessToken!),
        ]);
        const trainerClients = status.isTrainer ? await listTrainerClients(accessToken!) : [];
        if (cancelled) return;
        setFriends(following);
        setClients(trainerClients);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Could not load your people');
      } finally {
        if (!cancelled) setLoaded(true);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [accessToken]);

  useEffect(() => {
    if (!activeWorkoutSplitId) return;
    let cancelled = false;
    fetchWorkoutSplitDetail(activeWorkoutSplitId)
      .then((detail) => {
        if (!cancelled) setDays([...detail.days].sort((a, b) => a.orderIndex - b.orderIndex));
      })
      .catch(() => {
        if (!cancelled) setDays([]);
      });
    return () => {
      cancelled = true;
    };
  }, [activeWorkoutSplitId]);

  const pickableClientList = useMemo(() => pickableClients(clients, new Set()), [clients]);
  const selectedCount = pickedFriends.size + pickedClients.size + guests.length;
  const workoutName =
    workout === OWN ? ownName.trim() : (days.find((d) => d.id === workout)?.name ?? '');
  const canStart = workout !== null && workoutName !== '' && !starting;

  function toggle(set: Set<string>, id: string, update: (next: Set<string>) => void) {
    const next = new Set(set);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    update(next);
  }

  function addGuest() {
    const trimmed = guestName.trim();
    if (trimmed === '') return;
    setGuests((prev) => [...prev, trimmed]);
    setGuestName('');
  }

  async function start() {
    if (!accessToken || !canStart) return;
    setStarting(true);
    setError(null);
    try {
      // Everyone working out today goes into the start request, so nobody can be added after it.
      const pickedFriendList = friends.filter((f) => pickedFriends.has(f.id));
      const friendUsernames = pickedFriendList.flatMap((f) => (f.username ? [f.username] : []));
      const clientIds = pickableClientList.flatMap((c) =>
        c.clientId && pickedClients.has(c.clientId) ? [c.clientId] : [],
      );
      const people = { friendUsernames, clientIds, guestNames: guests };
      const { groupId, skipped } =
        workout === OWN
          ? await createGroup(accessToken, { name: workoutName, workoutName, ...people })
          : await createGroup(accessToken, {
              name: workoutName,
              splitDayId: workout as string,
              ...people,
            });

      const notAdded = [
        ...pickedFriendList.filter((f) => !f.username).map((f) => f.displayName ?? 'a friend'),
        ...skipped.map((key) => nameFor(key)),
      ];
      if (notAdded.length > 0) {
        Alert.alert(
          'Some people were not added',
          `${notAdded.join(', ')} can be added from the group.`,
        );
      }
      navigation.replace('GroupSession', { groupId });
    } catch (err) {
      Alert.alert('Could not start the workout', err instanceof Error ? err.message : 'Try again');
    } finally {
      setStarting(false);
    }
  }

  /** The name to show for one of the identifiers the server reports as not added. */
  function nameFor(key: string): string {
    const friend = friends.find((f) => f.username === key);
    if (friend) return friend.displayName ?? key;
    const client = clients.find((c) => c.clientId === key);
    if (client) return clientName(client);
    return key;
  }

  const check = (on: boolean) => (
    <Feather
      name={on ? 'check-circle' : 'circle'}
      size={22}
      color={on ? theme.accent : colors.textMuted}
    />
  );

  const summary =
    selectedCount === 0
      ? 'Just you'
      : `You and ${selectedCount} ${selectedCount === 1 ? 'other' : 'others'}`;

  // Everyone working out today, you first: the crew stack.
  const crew: CrewMember[] = useMemo(
    () => [
      { key: 'me', name: me?.displayName ?? 'You', avatarUrl: me?.avatarUrl ?? null },
      ...friends
        .filter((friend) => pickedFriends.has(friend.id))
        .map((friend) => ({
          key: `friend-${friend.id}`,
          name: friend.displayName ?? friend.username ?? 'Friend',
          avatarUrl: friend.avatarUrl,
        })),
      ...pickableClientList
        .filter((client) => client.clientId && pickedClients.has(client.clientId))
        .map((client) => ({
          key: `client-${client.clientId}`,
          name: clientName(client),
          avatarUrl: null,
        })),
      ...guests.map((name, index) => ({ key: `guest-${index}-${name}`, name, avatarUrl: null })),
    ],
    [me, friends, pickedFriends, pickableClientList, pickedClients, guests],
  );

  // Each choice ticks, as it's made or taken back.
  function pick(set: Set<string>, id: string, update: (next: Set<string>) => void) {
    haptic('selection');
    toggle(set, id, update);
  }

  return (
    // On What are you doing?, a swipe right goes back to who's working out, as Back does.
    <SwipeBack
      onBack={step === 'workout' ? () => setStep('people') : null}
      testID="group-start-swipe"
    >
      <Screen
        scrollTestID="group-start-scroll"
        contentContainerStyle={styles.content}
        header={
          <AppHeader
            title="Working Out as a Group"
            subtitle={step === 'people' ? "Who's working out today?" : 'What are you doing?'}
            onBack={() => (step === 'workout' ? setStep('people') : navigation.goBack())}
            testID="group-start-header"
          />
        }
      >
        {error ? <ErrorState testID="group-start-error" message={error} /> : null}
        {!loaded ? <SkeletonRows testID="group-start-loading" count={6} /> : null}

        {loaded && step === 'people' ? (
          <>
            {friends.length > 0 ? (
              <Part testID="group-start-friends" title="Friends" first>
                <View>
                  {friends.map((friend, index) => {
                    const name = friend.displayName ?? friend.username ?? 'Friend';
                    return (
                      <ListRow
                        key={friend.id}
                        testID={`group-start-friend-${friend.id}`}
                        style={[styles.row, index > 0 && styles.divider]}
                        leading={
                          <Avatar
                            uri={friend.avatarUrl}
                            initial={nameInitial(name)}
                            size={40}
                            iconSize={18}
                            iconColor={colors.textSecondary}
                          />
                        }
                        title={name}
                        subtitle={friend.username ? `@${friend.username}` : undefined}
                        trailing={check(pickedFriends.has(friend.id))}
                        onPress={() => pick(pickedFriends, friend.id, setPickedFriends)}
                      />
                    );
                  })}
                </View>
              </Part>
            ) : null}

            {pickableClientList.length > 0 ? (
              <Part testID="group-start-clients" title="Clients" first={friends.length === 0}>
                <View>
                  {pickableClientList.map((client, index) => (
                    <ListRow
                      key={client.clientId ?? clientName(client)}
                      testID={`group-start-client-${client.clientId}`}
                      style={[styles.row, index > 0 && styles.divider]}
                      title={clientName(client)}
                      trailing={check(pickedClients.has(client.clientId as string))}
                      onPress={() =>
                        pick(pickedClients, client.clientId as string, setPickedClients)
                      }
                    />
                  ))}
                </View>
              </Part>
            ) : null}

            <Part
              testID="group-start-guests"
              title="Guests"
              first={friends.length === 0 && pickableClientList.length === 0}
            >
              <Text style={styles.hint}>Guests need no account. Add them by name.</Text>
              {guests.length > 0 ? (
                <View>
                  {guests.map((name, index) => (
                    <ListRow
                      key={`${name}-${index}`}
                      testID={`group-start-guest-${index}`}
                      style={[styles.row, index > 0 && styles.divider]}
                      title={name}
                      subtitle="No account needed"
                      trailing={check(true)}
                      onPress={() => {
                        haptic('selection');
                        setGuests((prev) => prev.filter((_, i) => i !== index));
                      }}
                    />
                  ))}
                </View>
              ) : null}
              <View style={styles.guestRow}>
                <View style={styles.guestField}>
                  <TextInput
                    testID="group-start-guest-name"
                    label="Add a guest"
                    value={guestName}
                    onChangeText={setGuestName}
                    placeholder="Their name"
                  />
                </View>
                <SecondaryButton
                  testID="group-start-guest-add"
                  label="Add"
                  size="sm"
                  disabled={guestName.trim() === ''}
                  onPress={() => {
                    haptic('selection');
                    addGuest();
                  }}
                />
              </View>
            </Part>

            <View style={styles.footer}>
              <CrewStack members={crew} summary={summary} testID="group-start-crew" />
              <PrimaryButton
                testID="group-start-continue"
                label="Continue"
                accentColor={theme.accent}
                onAccentColor={theme.onAccent}
                onPress={() => setStep('workout')}
              />
            </View>
          </>
        ) : null}

        {loaded && step === 'workout' ? (
          <>
            <Part testID="group-start-workout" title="Create your own" first>
              <ListRow
                testID="group-start-own"
                style={styles.row}
                title="Create my own workout"
                subtitle="Name it, then add exercises as you go"
                trailing={check(workout === OWN)}
                onPress={() => {
                  haptic('selection');
                  setWorkout(OWN);
                }}
              />
              {workout === OWN ? (
                <TextInput
                  testID="group-start-own-name"
                  label="Workout name"
                  value={ownName}
                  onChangeText={setOwnName}
                  placeholder="e.g. Arms and abs"
                />
              ) : null}
            </Part>

            <Part testID="group-start-split" title="From your split">
              {days.length === 0 ? (
                <Text style={styles.hint}>You have no active split yet.</Text>
              ) : (
                <View>
                  {days.map((day, index) => (
                    <ListRow
                      key={day.id}
                      testID={`group-start-day-${day.id}`}
                      style={[styles.row, index > 0 && styles.divider]}
                      title={day.name}
                      trailing={check(workout === day.id)}
                      onPress={() => {
                        haptic('selection');
                        setWorkout(day.id);
                      }}
                    />
                  ))}
                </View>
              )}
            </Part>

            <View style={styles.footer}>
              <CrewStack
                members={crew}
                summary={`${workoutName ? workoutName : 'No workout chosen'} · ${summary}`}
                testID="group-start-crew"
              />
              <PrimaryButton
                testID="group-start-submit"
                label={starting ? 'Starting…' : 'Start Workout'}
                onPress={() => void start()}
                disabled={!canStart}
                loading={starting}
                accentColor={theme.accent}
                onAccentColor={theme.onAccent}
              />
              <TextButton
                testID="group-start-back-people"
                label="Change who's training"
                onPress={() => setStep('people')}
              />
            </View>
          </>
        ) : null}
      </Screen>
    </SwipeBack>
  );
}

// Meet Day (section 6): the page's gutter, each list a part on a hairline -- people with their
// photos, a tick of the accent on each chosen -- and at the foot the crew stack over the one
// primary. A row reaches the screen's edges, so a pressed one lights edge to edge.
const styles = StyleSheet.create({
  content: {
    gap: spacing.xl,
    paddingHorizontal: spacing.lg,
  },
  row: {
    marginHorizontal: -spacing.lg,
    paddingHorizontal: spacing.lg,
  },
  divider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairlineStrong,
  },
  hint: {
    ...typeScale.subhead,
    color: colors.textSecondary,
  },
  guestRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.sm,
  },
  guestField: {
    flex: 1,
  },
  footer: {
    gap: spacing.md,
    paddingTop: spacing.sm,
  },
});
