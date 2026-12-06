import { useRangeFor } from '../workouts/topSetRanges';
import { topLoggedSet } from '../workouts/topSetRule';
import { useEffect, useRef, useState } from 'react';
import { Alert, TouchableOpacity, View, type ScrollViewInstance } from 'react-native';
import { Text } from '../design/Text';
import { Feather } from '@expo/vector-icons';
import { useAuth } from '../auth/AuthProvider';
import { AppHeader } from '../design/AppHeader';
import { TextButton } from '../design/Button';
import { Card } from '../design/Card';
import { FilterChips } from '../design/FilterChips';
import { Screen } from '../design/Screen';
import { useReduceMotionPreference } from '../navigation/navigationTransitions';
import { Lights } from '../design/Lights';
import { RecordMark } from '../design/RecordMark';
import { RollingNumber } from '../design/RollingNumber';
import { colors } from '../design/theme';
import { UnderlineTabs } from '../design/UnderlineTabs';
import { ExercisePhoto } from '../exercises/ExercisePhoto';
import { machineLine } from '../exercises/machineDetails';
import { MUSCLE_GROUP_LABELS } from '../exercises/muscleGroups';
import { getFriendWorkout, type FollowUser } from '../lib/api';
import { listTrainerClients } from '../lib/trainerApi';
import { friendWorkoutDetail } from '../social/friendWorkout';
import { HiddenWorkoutCard } from '../social/HiddenWorkoutCard';
import { announceBlocked } from '../social/blockEvents';
import { PersonActionsSheet, personName } from '../social/PersonActionsSheet';
import { GymPicker } from '../gyms/GymPicker';
import { WORKOUT_GYMS_OPEN } from '../gyms/gymsAvailability';
import {
  fetchWorkoutGym,
  removeWorkoutGym,
  setWorkoutGym,
  type WorkoutGym,
} from '../gyms/workoutGyms';
import { personLabel } from '../social/PeopleList';
import { WorkoutComments } from '../social/WorkoutComments';
import { formatWeightKg } from '../lib/units';
import type { RootStackScreenProps } from '../navigation/types';
import { useAllTimeStats } from '../progress/AllTimeStatsProvider';
import { useProgressTheme } from '../progress/useProgressTheme';
import { measurementTypeOf, type MeasurementType } from '../exercises/movementTypes';
import { fetchEarlierSets } from '../workouts/earlierSets';
import { fetchOneRepMax, type OneRepMax } from '../workouts/prQueries';
import type { RecordMark as RecordKind } from '../workouts/progression';
import { formatSetValues, loggedSets, setValuesOf, shownSets } from '../workouts/setValues';
import { isTopSetPR } from '../workouts/topSetPRs';
import { computeDurationMinutes } from '../workouts/topSetSummary';
import {
  completedSetsOnly,
  deleteWorkout,
  fetchWorkoutDetail,
  type SetRecord,
  type WorkoutDetail,
} from '../workouts/workoutQueries';
import { formatCardDuration } from '../workouts/workoutFormat';
import { workoutMuscleTabs, type MuscleTab } from '../workouts/workoutMuscleTabs';
import { WorkoutCardio } from '../cardio/CardioSection';
import { finishedSetTimes, formatMinutes, workoutTimes } from '../cardio/workoutTime';
import { setLabels } from '../workouts/dropSets';
import { formatVolume, volumeInUnit } from '../workouts/workoutSummary';
import { workoutDetailStyles as styles } from './workoutDetailStyles';
import { SkeletonCards } from '../design/Skeleton';
import {
  fetchFriendGroupWorkouts,
  fetchGroupWorkouts,
  firstName,
  type FriendGroupEntry,
  type GroupWorkoutPerson,
} from '../workouts/groupWorkoutHistory';

type Props = RootStackScreenProps<'WorkoutDetail'>;

/** What a finished workout's chips show: every exercise, one muscle group's, or its cardio. */
type DetailTab = MuscleTab | 'cardio';

/** A unilateral set's sides, as its rows name them; a set done with both hands has none. */
const SIDE_NAMES: Record<'left' | 'right' | 'none', string | null> = {
  left: 'Left',
  right: 'Right',
  none: null,
};

/** The sets in their order -- a unilateral set's left side before its right. */
function bySetThenSide(
  a: { setIndex: number; side?: 'left' | 'right' | null },
  b: { setIndex: number; side?: 'left' | 'right' | null },
): number {
  const rank = (side?: 'left' | 'right' | null) => (side === 'right' ? 1 : 0);
  return a.setIndex - b.setIndex || rank(a.side) - rank(b.side);
}

function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

// Read-only history view -- top set is a pure client-side derivation over
// the sets already fetched for display, matching the Phase 3 top-set
// foundation (no separate storage or query).
//
// Layout: the workout's name and date in the header (Back on the left, Share
// on the right once it is completed), then a stack of widgets 6px apart: a
// summary card (muscles trained, and duration / sets / volume / records as
// stat blocks) and one card per exercise -- its name (opens PR history), the
// top set called out, and a row per logged set with a PR / 1RM badge while
// that set is still the live record.
//
// A group workout shows everyone's: a tab per person across the top (You first by the
// group's order), each tab their own workout as they logged it. Only the workout the page was
// opened on is yours to edit, share or delete, and only its sets carry record tags -- another
// person's records are theirs. Someone who logged nothing (a trainer who only coached) has no
// tab, and Share only shows for a workout with something logged in it.
/** One of the record's figures: a mono value over its label. */
interface Figure {
  testID: string;
  value: string;
  label: string;
  color?: string;
}

export function WorkoutDetailScreen({ route, navigation }: Props) {
  const { workoutId, clientId, clientName, authorId, focusComments } = route.params;
  const { refetch: refetchAllTimeStats } = useAllTimeStats();
  // The page's scroll: a comment posted at the foot of the page is brought into view.
  const scrollRef = useRef<ScrollViewInstance>(null);
  const reduceMotion = useReduceMotionPreference();

  // A trainer removes a client's workout from the client's history, or the user
  // removes one of their own, from their own history -- either way it's a soft
  // delete (deleteWorkout) and can't be logged again.
  function confirmDeleteWorkout() {
    Alert.alert(
      'Delete this workout?',
      clientId
        ? 'It will be removed from the client’s history. This cannot be undone.'
        : 'It will be removed from your history. This cannot be undone.',
      [
        { text: 'Keep it', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            deleteWorkout(workoutId)
              .then(() => {
                // A client's workout was never part of the trainer's own stats.
                if (!clientId) void refetchAllTimeStats();
                navigation.goBack();
              })
              .catch((err: unknown) =>
                Alert.alert('Could not delete', err instanceof Error ? err.message : 'Try again'),
              );
          },
        },
      ],
    );
  }

  const { user, session } = useAuth();
  const userId = user?.id ?? '';
  const accessToken = session?.access_token;
  const { theme, weightUnit } = useProgressTheme();
  // Someone else's workout, from the Friends feed or their profile: read through the API, to
  // read and to like and comment on -- never to edit, share or delete, and with no record tags
  // (their records are theirs).
  const friend = authorId !== undefined && authorId !== userId;
  const [author, setAuthor] = useState<FollowUser | null>(null);

  const [workout, setWorkout] = useState<WorkoutDetail | null>(null);
  // Each set's lights come on as the page first shows its workout -- the lifts counted, as at the
  // finish (Meet Day). Already lit on a later read; simply lit under Reduce Motion (Lights).
  const [lit, setLit] = useState(false);
  useEffect(() => {
    if (!workout) return;
    const frame = requestAnimationFrame(() => setLit(true));
    return () => cancelAnimationFrame(frame);
  }, [workout]);
  const [oneRepMaxes, setOneRepMaxes] = useState<Record<string, OneRepMax | null>>({});
  // Every set of its exercises from earlier workouts, by exercise -- what its PRs beat. Null
  // until read, or when it can't be: no PR is marked then.
  const [earlierSets, setEarlierSets] = useState<Map<string, SetRecord[]> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // Everyone's workout in the group this one was part of; null when it wasn't one.
  const [people, setPeople] = useState<GroupWorkoutPerson[] | null>(null);
  // A friend's group workout: everyone in it in the group's order, each theirs to read or, where
  // you may not see it (a private profile you don't follow), only who they are.
  const [friendGroup, setFriendGroup] = useState<FriendGroupEntry[] | null>(null);
  // Where this workout was done -- your own only: nobody else is ever shown it.
  const [gym, setGym] = useState<WorkoutGym | null>(null);
  const [gymPickerOpen, setGymPickerOpen] = useState(false);
  // A friend's workout: its report and block sheet (moved here from Feed's rows, Harbir's call).
  const [actionsOpen, setActionsOpen] = useState(false);
  const [gymError, setGymError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState(workoutId);
  // Which muscle group's exercises show, as in the live workout -- or its cardio alone; All to
  // start.
  const [muscleTab, setMuscleTab] = useState<DetailTab>('all');
  // In a group, the people who are this person's active clients: as their trainer, they can fix
  // a set logged wrong in that client's workout (as from the client's own page).
  const [clientIds, setClientIds] = useState<Set<string>>(new Set());
  // Records belong to the workout's owner: a trainer looking at a client's reads the client's.
  const ownerId = clientId ?? userId;
  // Whose rep ranges this workout's top sets are judged in: yours, or your client's. A friend's
  // top sets come picked by the server, in their ranges (theirs are theirs to read).
  const rangeFor = useRangeFor(friend ? null : ownerId);
  const [friendTopSets, setFriendTopSets] = useState<Map<string, string>>(new Map());

  useEffect(() => {
    let cancelled = false;
    async function load() {
      if (!accessToken) return;
      setLoading(true);
      setError(null);
      try {
        if (friend) {
          const theirs = await getFriendWorkout(accessToken, workoutId);
          if (cancelled) return;
          const detail = friendWorkoutDetail(theirs);
          setFriendTopSets(
            new Map(
              theirs.exercises.flatMap((exercise) =>
                exercise.topSetId ? [[exercise.id, exercise.topSetId] as const] : [],
              ),
            ),
          );
          setWorkout(detail);
          setAuthor(theirs.author);
          // The rest of the group follows, each as the API lets you see them.
          void fetchFriendGroupWorkouts(accessToken, theirs, detail, userId).then((entries) => {
            if (cancelled || !entries) return;
            setFriendGroup(entries);
            setPeople(entries.flatMap((entry) => (entry.kind === 'shown' ? [entry.person] : [])));
          });
          return;
        }
        const detail = await fetchWorkoutDetail(workoutId);
        if (cancelled) return;
        setWorkout(detail);
        // Its gym, for your own workout (a trainer's view of a client's has none) -- while the
        // gym is in the app at all (gyms/gymsAvailability.ts).
        if (WORKOUT_GYMS_OPEN && !clientId) {
          void fetchWorkoutGym(workoutId)
            .then((found) => {
              if (!cancelled) setGym(found);
            })
            .catch(() => undefined);
        }
        if (detail.groupId) {
          // The rest of the group follows; the page shows this workout meanwhile.
          void fetchGroupWorkouts(accessToken, detail.groupId, detail).then((group) => {
            if (cancelled) return;
            setPeople(group);
            if (group && group.some((person) => person.userId !== userId)) {
              // Someone who isn't a trainer has no clients to read: nothing more to edit.
              listTrainerClients(accessToken)
                .then((clients) => {
                  if (cancelled) return;
                  setClientIds(
                    new Set(
                      clients
                        .filter((client) => client.status === 'active' && client.clientId)
                        .map((client) => client.clientId as string),
                    ),
                  );
                })
                .catch(() => undefined);
            }
          });
        }

        // Its records: a top set that was a PR when it was set (against every earlier workout's
        // sets -- topSetPRs.ts), and a set that's *still* the true 1RM, re-read against the
        // database's current, authoritative state.
        const [earlier, maxes] = await Promise.all([
          fetchEarlierSets(
            ownerId,
            detail.id,
            detail.performedAt,
            detail.exercises.map((exercise) => ({
              exerciseId: exercise.exerciseId,
              type: measurementTypeOf(exercise),
            })),
          ).catch(() => null),
          Promise.all(
            detail.exercises.map(
              async (exercise) =>
                [
                  exercise.id,
                  measurementTypeOf(exercise) === 'weight_reps'
                    ? await fetchOneRepMax(ownerId, exercise.exerciseId)
                    : null,
                ] as const,
            ),
          ),
        ]);
        if (!cancelled) {
          setEarlierSets(earlier);
          setOneRepMaxes(Object.fromEntries(maxes));
        }
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Failed to load workout');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [workoutId, ownerId, accessToken, userId, friend, clientId]);

  if (loading || !workout) {
    return (
      <Screen
        scroll={false}
        contentContainerStyle={styles.loading}
        header={
          <AppHeader
            leftAction={{
              icon: 'arrow-left',
              onPress: () => navigation.goBack(),
              accessibilityLabel: 'Back',
              testID: 'workout-detail-back',
            }}
          />
        }
      >
        {error ? (
          <Text testID="workout-detail-error" style={styles.errorText}>
            {error}
          </Text>
        ) : (
          <SkeletonCards testID="workout-detail-loading" heights={[160, 200, 200]} />
        )}
      </Screen>
    );
  }

  // The person whose workout is showing: this one, or someone else's in the group -- or, in a
  // friend's, someone whose workout is private to you.
  const shownPerson = people?.find((person) => person.workout.id === selectedId);
  const hiddenPerson = friendGroup?.flatMap((entry) =>
    entry.kind === 'hidden' && `hidden:${entry.person.userId}` === selectedId ? [entry.person] : [],
  )[0];
  const shown = shownPerson?.workout ?? workout;
  const isOwn = !friend && shown.id === workout.id;
  // Likes and comments: on your own finished workout, or a friend's -- not a client's (a
  // trainer's view) or another group member's tab.
  // In a friend's group workout, only on the one opened: the others are their own people's.
  const showsSocial =
    workout.completedAt !== null &&
    !clientId &&
    shown.id === workoutId &&
    hiddenPerson === undefined &&
    (friend || isOwn);
  const comments = showsSocial ? (
    <WorkoutComments
      workoutId={shown.id}
      accentColor={theme.accent}
      onAccentColor={theme.onAccent}
      onOpenPerson={(id) => navigation.navigate('PersonProfile', { userId: id })}
      // At the foot of the page, a comment just posted is scrolled into view with the box under
      // it; opened at its comments, they're at the top already.
      onPosted={
        focusComments
          ? undefined
          : () =>
              requestAnimationFrame(() =>
                scrollRef.current?.scrollToEnd({ animated: !reduceMotion }),
              )
      }
    />
  ) : null;
  // Another person's workout in the group can be edited by their trainer, to fix a set logged
  // wrong -- under the trainer's link, recorded for the client like any trainer edit.
  const editsAsTrainer = !isOwn && shownPerson !== undefined && clientIds.has(shownPerson.userId);
  const canEdit = isOwn || editsAsTrainer;
  const tabs = friendGroup
    ? friendGroup.map((entry) =>
        entry.kind === 'shown'
          ? {
              key: entry.person.workout.id,
              label: firstName(entry.person.displayName),
              icon: 'user' as const,
            }
          : {
              key: `hidden:${entry.person.userId}`,
              label: entry.person.displayName
                ? firstName(entry.person.displayName)
                : entry.person.username
                  ? `@${entry.person.username}`
                  : 'Member',
              icon: 'lock' as const,
            },
      )
    : people && people.length > 1
      ? people.map((person) => ({
          key: person.workout.id,
          label: person.userId === userId ? 'You' : firstName(person.displayName),
          icon: 'user' as const,
        }))
      : null;
  // Whose workout the summary names, in a friend's group: the person whose tab is showing.
  const shownOwner =
    friend && shownPerson && author && shownPerson.userId !== author.id ? shownPerson : null;

  // The workout as a whole, from the sets that were actually logged -- each holding what its
  // exercise records (weight and reps; reps; a time). Its warm-ups show, marked, but never count.
  const loggedByExercise = shown.exercises.map((exercise) => {
    const type = measurementTypeOf(exercise);
    return {
      exercise,
      type,
      sets: loggedSets(exercise.sets, type),
      withWarmups: shownSets(exercise.sets, type),
    };
  });
  // Volume is weight x reps: weighted exercises only, drop sets included.
  const weightedLogged = loggedByExercise
    .filter((entry) => entry.type === 'weight_reps')
    .flatMap((entry) => completedSetsOnly(entry.withWarmups));
  const totalVolume = volumeInUnit(weightedLogged, weightUnit);
  const loggedSetCount = loggedByExercise.reduce((sum, entry) => sum + entry.sets.length, 0);
  const durationMinutes = computeDurationMinutes(shown.performedAt, shown.completedAt);
  // Your own workout's records (records are only ever their owner's): each exercise's top set
  // that was a PR when it was set, and a set that's the true 1RM -- 1RM where one set is both.
  const prSetIds = new Set<string>();
  if (isOwn && earlierSets) {
    for (const { exercise, type, sets } of loggedByExercise) {
      const range = rangeFor(exercise.exerciseId);
      const top = topLoggedSet(sets, type, range);
      if (top && isTopSetPR(type, top, earlierSets.get(exercise.exerciseId) ?? [], range)) {
        prSetIds.add(top.id);
      }
    }
  }
  const recordOf = (
    exerciseId: string,
    type: MeasurementType,
    set: SetRecord,
  ): RecordKind | null => {
    if (!isOwn) return null;
    if (type === 'weight_reps' && oneRepMaxes[exerciseId]?.sourceSetId === set.id) return '1RM';
    return prSetIds.has(set.id) ? 'PR' : null;
  };
  const recordCount = loggedByExercise.reduce(
    (sum, { exercise, type, sets }) =>
      sum + sets.filter((set) => recordOf(exercise.id, type, set) !== null).length,
    0,
  );
  const muscles = Array.from(
    new Set(shown.exercises.map((e) => MUSCLE_GROUP_LABELS[e.muscleGroup])),
  ).join(' • ');
  // One tab per primary muscle group the workout trained, in the order they were first done --
  // all of them from the start, since it's done. Another person's workout in a group has its own;
  // a tab they didn't train shows All.
  const muscleTabs = workoutMuscleTabs(shown.exercises);
  // Its cardio, and its time told apart: strength, cardio and the two together, rests and breaks
  // in none of them (cardio/workoutTime.ts). With lifting too, Cardio is a tab of its own.
  const cardio = shown.cardio ?? [];
  const activeTab: DetailTab =
    muscleTab === 'cardio'
      ? cardio.length > 0
        ? 'cardio'
        : 'all'
      : muscleTab !== 'all' && muscleTabs.includes(muscleTab)
        ? muscleTab
        : 'all';
  const shownExercises = loggedByExercise.filter(
    ({ exercise }) =>
      activeTab === 'all' || (activeTab !== 'cardio' && exercise.muscleGroup === activeTab),
  );
  const times = workoutTimes({
    performedAt: shown.performedAt,
    completedAt: shown.completedAt,
    hasStrength: loggedSetCount > 0,
    setTimes: finishedSetTimes(shown.exercises),
    cardio,
  });
  const cardioOnly = loggedSetCount === 0 && cardio.length > 0;
  // The record's figures (Meet Day): its time big, then the rest as one strip of mono figures --
  // rolling in as the page opens. Sets, volume, and its records (your own) or exercises (anyone
  // else's -- records are only ever their owner's).
  const strip: Figure[] = [
    { testID: 'workout-detail-stat-sets', value: String(loggedSetCount), label: 'Sets' },
    {
      testID: 'workout-detail-stat-volume',
      value: `${formatVolume(totalVolume)} ${weightUnit}`,
      label: 'Volume',
    },
    isOwn
      ? {
          testID: 'workout-detail-stat-records',
          value: String(recordCount),
          label: recordCount === 1 ? 'Record' : 'Records',
          color: recordCount > 0 ? theme.accent : undefined,
        }
      : {
          testID: 'workout-detail-stat-exercises',
          value: String(loggedByExercise.filter((entry) => entry.sets.length > 0).length),
          label: 'Exercises',
        },
  ];
  // A workout logged with no duration (Log Past Workout's is optional) has no time to lead with:
  // the strip alone. With cardio, its Duration is its total time -- the strength training and the
  // cardio together, told apart in its Time card; cardio alone leads with its time and counts its
  // activities.
  const hero: Figure | null = cardioOnly
    ? {
        testID: 'workout-detail-stat-active',
        value: formatMinutes(times.cardioSeconds),
        label: 'Cardio',
      }
    : cardio.length > 0 && times.totalSeconds !== null
      ? {
          testID: 'workout-detail-stat-duration',
          value: formatMinutes(times.totalSeconds),
          label: 'Duration',
        }
      : durationMinutes !== null
        ? {
            testID: 'workout-detail-stat-duration',
            value: formatCardDuration(durationMinutes),
            label: 'Duration',
          }
        : null;
  const figures: Figure[] = cardioOnly
    ? [
        {
          testID: 'workout-detail-stat-activities',
          value: String(cardio.length),
          label: cardio.length === 1 ? 'Activity' : 'Activities',
        },
      ]
    : strip;

  return (
    <Screen
      contentContainerStyle={styles.content}
      scrollRef={scrollRef}
      keyboardAvoiding
      header={
        <AppHeader
          title={workout.name}
          subtitle={formatDateTime(workout.performedAt)}
          leftAction={{
            icon: 'arrow-left',
            onPress: () => navigation.goBack(),
            accessibilityLabel: 'Back',
            testID: 'workout-detail-back',
          }}
          rightAction={
            canEdit
              ? {
                  icon: 'edit-2',
                  onPress: () =>
                    navigation.navigate(
                      'EditWorkout',
                      editsAsTrainer
                        ? {
                            workoutId: shown.id,
                            clientId: shownPerson.userId,
                            clientName: shownPerson.displayName ?? undefined,
                          }
                        : { workoutId, clientId, clientName },
                    ),
                  accessibilityLabel: editsAsTrainer
                    ? `Edit ${firstName(shownPerson.displayName)}'s workout`
                    : 'Edit workout',
                  testID: 'workout-detail-edit',
                }
              : friend && author
                ? {
                    icon: 'more-horizontal',
                    onPress: () => setActionsOpen(true),
                    accessibilityLabel: `Report or block ${personName(author)}`,
                    testID: 'workout-detail-more',
                  }
                : undefined
          }
          rightAction2={
            isOwn && workout.completedAt && !clientId && (loggedSetCount > 0 || cardio.length > 0)
              ? {
                  icon: 'share',
                  onPress: () => navigation.navigate('ShareWorkout', { workoutId }),
                  accessibilityLabel: 'Share workout',
                  testID: 'workout-detail-share',
                }
              : undefined
          }
        />
      }
    >
      {tabs ? (
        <UnderlineTabs
          testID="workout-detail-people"
          categories={tabs}
          active={hiddenPerson ? selectedId : shown.id}
          onSelect={setSelectedId}
          accentColor={theme.accent}
        />
      ) : null}

      {hiddenPerson ? (
        <HiddenWorkoutCard
          person={hiddenPerson}
          onOpenProfile={() =>
            navigation.navigate('PersonProfile', { userId: hiddenPerson.userId })
          }
        />
      ) : (
        <>
          <Card hero testID="workout-detail-summary">
            {!isOwn ? (
              <Text testID="workout-detail-person-workout" style={styles.exerciseTitle}>
                {shown.name}
              </Text>
            ) : null}
            {friend && author && shownOwner ? (
              shownOwner.displayName === 'You' ? (
                <Text style={styles.eyebrow}>Your workout</Text>
              ) : (
                <TouchableOpacity
                  testID="workout-detail-author"
                  onPress={() =>
                    navigation.navigate('PersonProfile', { userId: shownOwner.userId })
                  }
                  accessibilityRole="button"
                  accessibilityLabel={`${shownOwner.displayName ?? 'Member'}, open profile`}
                >
                  <Text style={styles.eyebrow}>
                    {shownOwner.displayName ?? 'Member'}&apos;s workout
                  </Text>
                </TouchableOpacity>
              )
            ) : friend && author ? (
              <TouchableOpacity
                testID="workout-detail-author"
                onPress={() => navigation.navigate('PersonProfile', { userId: author.id })}
                accessibilityRole="button"
                accessibilityLabel={`${personLabel(author).title}, open profile`}
              >
                <Text style={styles.eyebrow}>{personLabel(author).title}&apos;s workout</Text>
              </TouchableOpacity>
            ) : null}
            {muscles ? <Text style={styles.eyebrow}>{muscles}</Text> : null}
            {hero ? (
              <View testID={hero.testID} style={styles.heroFigure}>
                <RollingNumber value={hero.value} style={styles.heroValue} />
                <Text style={styles.figureLabel}>{hero.label}</Text>
              </View>
            ) : null}
            <View style={[styles.figureStrip, hero ? null : styles.figureStripAlone]}>
              {figures.map((figure, index) => (
                <View
                  key={figure.testID}
                  testID={figure.testID}
                  style={[styles.figure, index > 0 && styles.figureDivider]}
                >
                  <RollingNumber
                    value={figure.value}
                    style={[styles.figureValue, figure.color ? { color: figure.color } : null]}
                    adjustsFontSizeToFit
                    minimumFontScale={0.7}
                  />
                  <Text style={styles.figureLabel}>{figure.label}</Text>
                </View>
              ))}
            </View>
            {WORKOUT_GYMS_OPEN && isOwn && !clientId && shown.id === workoutId ? (
              <TouchableOpacity
                testID="workout-detail-gym-row"
                style={styles.gymLine}
                onPress={() => setGymPickerOpen(true)}
                accessibilityRole="button"
                accessibilityLabel={
                  gym ? `Gym: ${gym.name}. Change or remove it` : 'Add the gym you trained at'
                }
              >
                <Feather name="map-pin" size={14} color={theme.accent} />
                <Text style={styles.gymName} numberOfLines={1}>
                  {gym ? gym.name : 'Add Gym'}
                </Text>
                {gym?.address ? (
                  <Text style={styles.gymAddress} numberOfLines={1}>
                    {gym.address}
                  </Text>
                ) : null}
              </TouchableOpacity>
            ) : null}
            {gymError ? (
              <Text testID="workout-detail-gym-error" style={styles.errorText}>
                {gymError}
              </Text>
            ) : null}
          </Card>

          {/* Opened at its comments (a feed card's bubble, a like or comment in the bell): they
          come first. */}
          {focusComments ? comments : null}

          {muscleTabs.length > 0 ? (
            <FilterChips<DetailTab>
              testID="workout-detail-muscle-tabs"
              options={[
                { value: 'all', label: 'All' },
                ...muscleTabs.map((muscle) => ({
                  value: muscle,
                  label: MUSCLE_GROUP_LABELS[muscle],
                })),
                ...(cardio.length > 0 ? [{ value: 'cardio' as const, label: 'Cardio' }] : []),
              ]}
              value={activeTab}
              onChange={setMuscleTab}
              accentColor={theme.accent}
              onAccentColor={theme.onAccent}
            />
          ) : null}

          {shownExercises.map(({ exercise, type, withWarmups: exerciseSets }) => {
            // A workout's history view only ever shows sets that were actually
            // logged -- a blank/incomplete set left over from a live session
            // that was completed anyway is not real performance data.
            const picked = friendTopSets.get(exercise.id);
            const topSet =
              (picked ? exerciseSets.find((set) => set.id === picked) : undefined) ??
              topLoggedSet(exerciseSets, type, rangeFor(exercise.exerciseId));
            // Each set's label, by its place: a unilateral set's two sides share one, and a drop set
            // sits under the set it drops from with none of its own.
            const logical = [...new Map(exerciseSets.map((set) => [set.setIndex, set])).values()];
            const labels = setLabels(logical);
            const labelOf = new Map(
              logical.map((set, position) => [set.setIndex, labels[position]]),
            );
            return (
              <View
                key={exercise.id}
                testID={`exercise-card-${exercise.id}`}
                style={styles.exerciseSection}
              >
                {/* Your own workout's exercise opens its one page (Meet Day: one page per
                exercise -- its picture, latest top set, records, setup and history), whatever it
                measures; someone else's opens nothing, the page being the signed-in person's. */}
                <TouchableOpacity
                  testID={`exercise-title-${exercise.id}`}
                  style={styles.exerciseTitleRow}
                  onPress={() =>
                    navigation.navigate('ProgressExerciseDetail', {
                      exerciseId: exercise.exerciseId,
                      exerciseName: exercise.exerciseName,
                    })
                  }
                  disabled={!isOwn}
                  accessibilityRole={isOwn ? 'button' : undefined}
                  accessibilityLabel={isOwn ? `${exercise.exerciseName}, open its page` : undefined}
                >
                  {/* Which machine it was, as the Exercise Library shows it: its photo (full size
                  on a tap -- the row's own tap still opens the exercise's page), then its muscle,
                  gym and handle. */}
                  <ExercisePhoto
                    testID={`exercise-photo-${exercise.id}`}
                    uri={exercise.photoUrl}
                    name={exercise.exerciseName}
                  />
                  <View style={styles.exerciseTitleBody}>
                    <Text style={styles.exerciseTitle}>{exercise.exerciseName}</Text>
                    <Text testID={`exercise-muscle-${exercise.id}`} style={styles.exerciseMuscle}>
                      {machineLine(exercise, MUSCLE_GROUP_LABELS[exercise.muscleGroup])}
                    </Text>
                  </View>
                  {type === 'weight_reps' && isOwn ? (
                    <Feather name="chevron-right" size={18} color={colors.textMuted} />
                  ) : null}
                </TouchableOpacity>
                {topSet ? (
                  <View style={styles.topSetBlock}>
                    <Text
                      testID={`top-set-${exercise.id}`}
                      style={[styles.topSet, { color: theme.accent }]}
                    >
                      {type === 'weight_reps' ? (
                        <>
                          Top set: {formatWeightKg(topSet.weightKg ?? 0, weightUnit)}
                          {weightUnit}
                          {'×'}
                          {topSet.reps}
                        </>
                      ) : (
                        `${type === 'timed' ? 'Longest' : 'Best set'}: ${formatSetValues(
                          setValuesOf(topSet, type),
                          weightUnit,
                        )}`
                      )}
                    </Text>
                  </View>
                ) : null}
                <View style={styles.sets}>
                  {/* A unilateral set's two sides, Left then Right (Harbir's ask, 2026-12-05):
                      the set's name on its left side, the right tucked in under it. */}
                  {[...exerciseSets].sort(bySetThenSide).map((set) => {
                    const record = recordOf(exercise.id, type, set);
                    const label = labelOf.get(set.setIndex);
                    const name = set.isWarmup
                      ? 'Warm-up'
                      : label?.drop
                        ? 'Drop'
                        : `Set ${label?.number}`;
                    const side = SIDE_NAMES[set.side ?? 'none'];
                    const secondSide = set.side === 'right';
                    const value =
                      type === 'weight_reps'
                        ? `${formatWeightKg(set.weightKg ?? 0, weightUnit)}${weightUnit} × ${set.reps}`
                        : formatSetValues(setValuesOf(set, type), weightUnit);
                    return (
                      <View
                        key={set.id}
                        style={[
                          styles.setRow,
                          set.isWarmup && styles.warmupRow,
                          label?.drop && styles.dropRow,
                          secondSide && styles.sideRow,
                        ]}
                        accessible
                        accessibilityLabel={`${name}, ${side ? `${side.toLowerCase()}, ` : ''}${value}${
                          record ? (record === '1RM' ? ', one rep max' : ', personal record') : ''
                        }`}
                      >
                        <Text testID={`set-label-${set.id}`} style={styles.setLabel}>
                          {secondSide ? '' : name}
                        </Text>
                        {side ? (
                          <Text testID={`set-side-${set.id}`} style={styles.setSide}>
                            {side}
                          </Text>
                        ) : null}
                        <Text style={styles.setValue}>{value}</Text>
                        {record ? (
                          <RecordMark
                            testID={`pr-tag-${set.id}`}
                            kind={record}
                            color={theme.accent}
                          />
                        ) : null}
                        {/* A warm-up counts toward nothing: no lights. */}
                        <View style={styles.setLights}>
                          {set.isWarmup ? null : <Lights done={lit} />}
                        </View>
                      </View>
                    );
                  })}
                </View>
              </View>
            );
          })}

          {cardio.length > 0 && (activeTab === 'all' || activeTab === 'cardio') ? (
            <WorkoutCardio
              testID="workout-detail-cardio"
              entries={cardio}
              times={times}
              keyOf={(entry) => entry.id}
              accentColor={theme.accent}
            />
          ) : null}

          {focusComments ? null : comments}

          {isOwn ? (
            <TextButton
              testID="workout-detail-delete"
              label="Delete Workout"
              destructive
              onPress={confirmDeleteWorkout}
            />
          ) : null}
        </>
      )}
      {WORKOUT_GYMS_OPEN && isOwn && !clientId ? (
        <GymPicker
          visible={gymPickerOpen}
          userId={userId}
          current={gym}
          onClose={() => setGymPickerOpen(false)}
          onConfirm={(picked) => {
            setGymPickerOpen(false);
            setGymError(null);
            setWorkoutGym(userId, workoutId, picked)
              .then(setGym)
              .catch(() => setGymError("Couldn't save the gym. Try again."));
          }}
          onRemove={() => {
            setGymPickerOpen(false);
            setGymError(null);
            removeWorkoutGym(workoutId)
              .then(() => setGym(null))
              .catch(() => setGymError("Couldn't remove the gym. Try again."));
          }}
          accentColor={theme.accent}
          onAccentColor={theme.onAccent}
        />
      ) : null}
      {friend && author ? (
        <PersonActionsSheet
          person={actionsOpen ? author : null}
          workoutId={workoutId}
          onClose={() => setActionsOpen(false)}
          onBlocked={(blockedId) => {
            // Off Feed at once; and their workout is no longer theirs to show you.
            announceBlocked(blockedId);
            navigation.goBack();
          }}
          accentColor={theme.accent}
          onAccentColor={theme.onAccent}
        />
      ) : null}
    </Screen>
  );
}
