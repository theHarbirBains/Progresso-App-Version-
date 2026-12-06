import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, ScrollView, View } from 'react-native';
import { AppCard } from '../design/AppCard';
import { RiseIn } from '../design/RiseIn';
import { AppHeader } from '../design/AppHeader';
import { PrimaryButton, TextButton } from '../design/Button';
import { ErrorState } from '../design/ErrorState';
import { ListRow } from '../design/ListRow';
import { Screen } from '../design/Screen';
import { SkeletonRows } from '../design/Skeleton';
import { Text } from '../design/Text';
import { useAuth } from '../auth/AuthProvider';
import { cancelGroupWorkout, finishGroup, getGroup, type GroupDetail } from '../lib/api';
import type { RootStackScreenProps } from '../navigation/types';
import { useProgressTheme } from '../progress/useProgressTheme';
import { useLiveFooterInset } from '../workouts/useLiveFooterInset';
import { LiveWorkoutBar } from '../workouts/LiveWorkoutBar';
import { PeopleTabs } from '../workouts/PeopleTabs';
import { useProfileIfAny } from '../profile/profileContext';
import { liveWorkoutStyles as styles } from './liveWorkoutStyles';
import { useAllTimeStats } from '../progress/AllTimeStatsProvider';
import { firstName, hasLoggedSets } from '../workouts/groupWorkoutHistory';
import { GroupInvitations } from '../workouts/GroupInvitations';
import { GroupWorkoutEditor, type LiveWorkoutFinish } from '../workouts/GroupWorkoutEditor';
import { forgetCoachedMuscles, useCoachedMuscles } from '../workouts/coachedGroupMuscles';
import { usePreviousExercises } from '../workouts/usePreviousExercises';
import { refreshNextWorkout } from '../widgets/nextWorkoutRefresh';
import { showNextWorkoutWidget } from '../widgets/widgetUpdates';
import {
  endWorkoutActivities,
  endWorkoutActivity,
  showWorkoutActivity,
} from '../widgets/workoutActivity';

type Props = RootStackScreenProps<'GroupSession'>;

/**
 * One group session, laid out like the regular live workout: the header, then the
 * workout's exercises and sets, then Finish. The only addition is a row of tabs across
 * the top of the workout, one per person in the group. Who is training is chosen when
 * the group starts (see GroupStartScreen); more friends can be invited while it's going, and
 * every invite and its answer shows under the workout (GroupInvitations).
 */
export function GroupSessionScreen({ navigation, route }: Props) {
  const { groupId } = route.params;
  const footerInset = useLiveFooterInset();
  const { session, user } = useAuth();
  const accessToken = session?.access_token;
  const userId = user?.id ?? '';
  const { theme, activeWorkoutSplitId } = useProgressTheme();
  // The editor's Finish step, called before the group is finished.
  const editorFinish = useRef<LiveWorkoutFinish | null>(null);
  const { refetch: refetchAllTimeStats } = useAllTimeStats();

  const [group, setGroup] = useState<GroupDetail | null>(null);
  // A trainer coaching a group of their clients alone: the host, with no workout of their own.
  const coaching =
    group !== null &&
    group.hostId === userId &&
    !group.members.some((member) => member.userId === userId && member.workoutId);
  // The person shown (their tab pinned under the bar), and the sets they've done, for the bar.
  const [shownPerson, setShownPerson] = useState(userId);
  const [shownSets, setShownSets] = useState(0);
  // Whose previous exercises Add Exercise offers: the signed-in person's own, with their split
  // day's muscles when their group workout is one (unknown until the group is read) -- or, for a
  // trainer coaching, the client whose tab is shown (the first, until one's chosen; their trainer
  // can read them), on the muscle groups the trainer picked as it started (coachedGroupMuscles.ts).
  const isTraining = (member: GroupDetail['members'][number]) =>
    member.status === 'joined' && member.workoutId !== null;
  const coached = coaching
    ? (group.members.find((member) => member.userId === shownPerson && isTraining(member)) ??
      group.members.find(isTraining))
    : undefined;
  const coachedMuscles = useCoachedMuscles(groupId, coaching);
  const previousExercises = usePreviousExercises(
    coaching ? coached?.userId : userId || undefined,
    group
      ? coaching
        ? (coached?.workoutSplitDayId ?? null)
        : (group.members.find((member) => member.userId === userId)?.workoutSplitDayId ?? null)
      : undefined,
    coaching ? coachedMuscles : null,
  );
  const previousPerson = coached
    ? { firstName: firstName(coached.displayName), avatarUrl: null }
    : null;
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const me = useProfileIfAny();

  const load = useCallback(async () => {
    if (!accessToken) return;
    setError(null);
    try {
      setGroup(await getGroup(accessToken, groupId));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load this group');
    }
  }, [accessToken, groupId]);

  useEffect(() => {
    void load();
  }, [load]);

  // While the group is going and you're training in it, it's on the Lock Screen and the Next
  // Workout widget; found finished, its Lock Screen card ends.
  useEffect(() => {
    if (!group) return;
    const key = `group:${group.id}`;
    const training = group.members.some(
      (member) => member.userId === userId && member.status === 'joined',
    );
    if (group.status === 'live' && training) {
      const url = `progresso://groups/${group.id}`;
      void showWorkoutActivity(
        key,
        { title: group.name, kind: 'Group workout', startedAt: Date.parse(group.startedAt) },
        url,
      );
      void showNextWorkoutWidget(
        { title: group.name, kind: 'Group workout', startedAt: group.startedAt, url },
        null,
      );
    } else {
      void endWorkoutActivity(key);
    }
  }, [group, userId]);

  /** The group ended for you: off the Lock Screen, and Next Workout shows what's next again. */
  function afterEnded() {
    void endWorkoutActivities();
    void forgetCoachedMuscles(groupId);
    void refreshNextWorkout(userId, activeWorkoutSplitId);
  }

  /** Runs one change. Resolves true only if it saved, so a failed change never leaves the screen. */
  async function run(action: () => Promise<unknown>, failure: string): Promise<boolean> {
    if (busy) return false;
    setBusy(true);
    try {
      await action();
      await load();
      return true;
    } catch (err) {
      Alert.alert(failure, err instanceof Error ? err.message : 'Try again');
      return false;
    } finally {
      setBusy(false);
    }
  }

  function finish() {
    if (!accessToken) return;
    Alert.alert('Finish the group', 'This completes everyone’s workout in the group.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Finish',
        style: 'destructive',
        onPress: () =>
          void (async () => {
            // Timers stopped, sets left empty asked about, and everything typed saved first.
            if (!((await editorFinish.current?.readyToFinish()) ?? true)) return;
            const saved = await run(
              () => finishGroup(accessToken, groupId),
              'Could not finish the group',
            );
            if (!saved) return;
            afterEnded();
            // Your workout in the group is in your history and stats now, like a solo one.
            void refetchAllTimeStats();
            // Trained in it yourself: on to your share card, as after a solo workout, with
            // Workout History underneath. Only coached (nothing of your own logged): back.
            const mine = group?.members.find((member) => member.userId === userId)?.workoutId;
            if (mine && (await hasLoggedSets(mine))) {
              navigation.reset({
                index: 1,
                routes: [
                  { name: 'WorkoutHistory' },
                  { name: 'ShareWorkout', params: { workoutId: mine, justFinished: true } },
                ],
              });
              return;
            }
            navigation.goBack();
          })(),
      },
    ]);
  }

  // Discards the caller's workout, so it is never kept in history. The host ending it ends the group for everyone.
  function cancel() {
    if (!accessToken) return;
    Alert.alert(
      coaching ? 'Cancel the group workout?' : 'Cancel your workout?',
      isHost
        ? 'Everyone’s open workout in this group is discarded and the group ends. Nothing is saved. This cannot be undone.'
        : 'Your workout is discarded and you leave the group. This cannot be undone.',
      [
        { text: 'Keep going', style: 'cancel' },
        {
          text: 'Cancel workout',
          style: 'destructive',
          onPress: () =>
            void run(() => cancelGroupWorkout(accessToken, groupId), 'Could not cancel').then(
              (saved) => {
                if (!saved) return;
                afterEnded();
                navigation.goBack();
              },
            ),
        },
      ],
    );
  }

  const isHost = group?.hostId === userId;
  const isLive = group?.status === 'live';
  const joined = group?.members.filter((member) => member.status === 'joined') ?? [];
  const editorMembers = joined.flatMap((member) =>
    member.workoutId
      ? [{ userId: member.userId, displayName: member.displayName, workoutId: member.workoutId }]
      : [],
  );

  if (!group && error) {
    return (
      <Screen
        scroll={false}
        header={<AppHeader title="Group" onBack={() => navigation.goBack()} />}
      >
        <ErrorState testID="group-session-error" message={error} onRetry={() => void load()} />
      </Screen>
    );
  }

  if (!group) {
    // The page's own frame, holding its shape while the group is read -- never a bare spinner.
    return (
      <Screen
        scroll={false}
        header={<AppHeader title="Group" onBack={() => navigation.goBack()} />}
      >
        <View style={styles.liveContent}>
          <SkeletonRows testID="group-session-loading" count={5} />
        </View>
      </Screen>
    );
  }

  // Laid out like the solo live workout (Harbir's pick): the slim bar -- the group's name, the
  // clock and the sets of whoever's shown -- with the people as photo tabs pinned under it.
  const training = isLive && editorMembers.length > 0;
  const people = editorMembers.map((member) => ({
    key: member.userId,
    label: member.userId === userId ? 'You' : firstName(member.displayName),
    avatarUrl: member.userId === userId ? (me?.avatarUrl ?? null) : null,
  }));
  const header = training ? (
    <View>
      <LiveWorkoutBar
        testID="group-session-header"
        name={group.name}
        performedAt={group.startedAt}
        active
        totalSets={shownSets}
        onBack={() => navigation.goBack()}
      />
      {people.length > 1 ? (
        <PeopleTabs
          testID="group-workout-tabs"
          people={people}
          active={
            editorMembers.some((m) => m.userId === shownPerson) ? shownPerson : people[0]!.key
          }
          onSelect={setShownPerson}
          accentColor={theme.accent}
        />
      ) : null}
    </View>
  ) : (
    <AppHeader
      title={group.name}
      subtitle={isLive ? `${joined.length} in the group` : 'Finished'}
      onBack={() => navigation.goBack()}
      testID="group-session-header"
    />
  );

  return (
    <Screen
      scroll={false}
      padded={false}
      keyboardAvoiding
      // The group editor rolls its own widgets out; the cards around it rise on their own.
      rollout={false}
      header={header}
    >
      <ScrollView
        keyboardDismissMode="on-drag"
        style={styles.flex}
        contentContainerStyle={training ? styles.liveContent : styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {error ? (
          <Text testID="group-session-error" style={styles.errorText}>
            {error}
          </Text>
        ) : null}

        {group.status === 'finished' ? (
          <RiseIn>
            <AppCard testID="group-session-finished">
              <ListRow
                title="This group has finished"
                subtitle="Its workouts are in each person’s history"
              />
            </AppCard>
          </RiseIn>
        ) : null}

        {isLive && editorMembers.length > 0 ? (
          <GroupWorkoutEditor
            previousExercises={previousExercises}
            previousPerson={previousPerson}
            members={editorMembers}
            finishRef={editorFinish}
            startedAt={group.startedAt}
            userId={userId}
            accentColor={theme.accent}
            onAccentColor={theme.onAccent}
            warmupsAndDrops
            slim
            selectedPerson={shownPerson}
            onSelectPerson={setShownPerson}
            onShownSets={setShownSets}
            testID="group-workout"
          />
        ) : null}

        {accessToken ? (
          <RiseIn>
            <GroupInvitations
              group={group}
              accessToken={accessToken}
              accentColor={theme.accent}
              onAccentColor={theme.onAccent}
              onChanged={load}
            />
          </RiseIn>
        ) : null}
      </ScrollView>

      {isLive ? (
        <View style={[styles.footer, footerInset]}>
          <PrimaryButton
            testID="group-finish"
            label={busy ? 'Finishing…' : 'Finish Group Workout'}
            onPress={finish}
            disabled={busy}
            accentColor={theme.accent}
            onAccentColor={theme.onAccent}
          />
          <TextButton
            testID="group-cancel"
            label={coaching ? 'Cancel Group Workout' : 'Cancel Workout'}
            destructive
            onPress={cancel}
          />
        </View>
      ) : null}
    </Screen>
  );
}
