import { Feather } from '@expo/vector-icons';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { Text } from '../design/Text';
import { useAuth } from '../auth/AuthProvider';
import { AppHeader } from '../design/AppHeader';
import { SkeletonRows } from '../design/Skeleton';
import { PrimaryButton } from '../design/Button';
import { Card } from '../design/Card';
import { Glow } from '../design/Glow';
import { haptic } from '../design/haptics';
import { Lights } from '../design/Lights';
import { ListRow } from '../design/ListRow';
import { Screen } from '../design/Screen';
import { spacing } from '../design/theme';
import { Section } from '../design/Section';
import { SectionHeader } from '../design/SectionHeader';
import { foldSmoothly } from '../design/smoothLayout';
import { TextInput } from '../design/TextInput';
import { WorkoutPlanPreview } from '../feed/WorkoutPlanPreview';
import { useWorkoutPreview } from '../feed/useNextWorkoutPreview';
import { useReduceMotionPreference } from '../navigation/navigationTransitions';
import type { RootStackScreenProps } from '../navigation/types';
import { useProgressTheme } from '../progress/useProgressTheme';
import { computeNextWorkout, musclesLabel, type NextWorkoutPlan } from '../workouts/nextWorkout';
import type { WorkoutSummary } from '../workouts/workoutQueries';
import { startPlannedWorkout } from '../workouts/startPlannedWorkout';
import { startClientWorkout } from '../trainer/clientLiveWorkout';
import { fetchClientSplit } from '../trainer/clientSplit';
import { firstName } from '../workouts/groupWorkoutHistory';
import {
  fetchLastWorkoutSplitDayId,
  fetchWorkoutSplitDetail,
  type WorkoutSplitDay,
  type WorkoutSplitDetail,
} from '../workouts/workoutSplitQueries';
import { liveWorkoutStyles } from './liveWorkoutStyles';
import { startWorkoutStyles as styles } from './startWorkoutStyles';

type Props = RootStackScreenProps<'NewWorkout'>;

/** The choice of a Custom Workout: one that isn't one of the split's days. */
const CUSTOM = 'custom';

/** One of the split's days, by its name (never a number): its muscles, Up Next, and a tick once chosen. */
function DayRow({
  day,
  chosen,
  next,
  divider,
  accentColor,
  onPress,
  testID,
}: {
  day: WorkoutSplitDay;
  chosen: boolean;
  next: boolean;
  divider: boolean;
  accentColor: string;
  onPress: () => void;
  testID: string;
}) {
  const muscles = day.muscleGroups.length > 0 ? musclesLabel(day) : null;
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      style={({ pressed }) => [
        styles.dayRow,
        divider && styles.dayDivider,
        pressed && styles.dayPressed,
      ]}
      accessibilityRole="button"
      accessibilityState={{ selected: chosen }}
      accessibilityLabel={[day.name, muscles, next ? 'up next' : null].filter(Boolean).join(', ')}
    >
      <View style={styles.dayText}>
        <Text style={[styles.dayName, chosen && { color: accentColor }]} numberOfLines={1}>
          {day.name}
        </Text>
        {muscles ? (
          <Text style={styles.dayMuscles} numberOfLines={1}>
            {muscles}
          </Text>
        ) : null}
      </View>
      {next ? <Text style={styles.dayNext}>Up next</Text> : null}
      <View style={styles.dayCheck}>
        {chosen ? <Feather name="check" size={20} color={accentColor} /> : null}
      </View>
    </Pressable>
  );
}

// Start Workout, the step before a live workout (Harbir's restructure, 2026-12-02 -- "Choose,
// then start"). Meet Day: the one card, Today's Workout, is an attempt card as on Feed -- the day
// chosen (the next one to start until another is tapped), "Up next" with its lights not yet lit,
// its muscles and what came before, then its plan with last time's sets in a box per planned set.
// Under it, Custom Workout (Harbir's call: in view, not after the days), then the split's days as
// named rows on hairlines -- never numbered -- with Up Next and a tick on the one chosen; choosing
// one folds the card smoothly to it with a tick. Then Train With Friends, and one Start button
// pinned below, breathing Feed's faint glow. Nothing starts until Start is tapped. With no split,
// the card is a Custom Workout -- a split is never needed to train -- and Choose Your Workout
// Split is a row below it. Where they trained isn't asked here (Harbir's call, 2026-12-02).
//
// A trainer starting a live workout for a client (`client`) gets the same page for that client:
// their split's days, the next one up, and a Custom Workout, each with the client's last time --
// then Start opens the live workout on the client's data (TrainerLiveWorkout). The client isn't
// asked: an active trainer link is their say-so (Harbir's call, 2026-12-04). Their split is set on
// their own page, and Train With Friends is for the trainer's own workouts, so neither is offered.
export function NewWorkoutScreen({ navigation, route }: Props) {
  const { user, session } = useAuth();
  const userId = user?.id ?? '';
  const accessToken = session?.access_token;
  const client = route.params?.client ?? null;
  const clientId = client?.id ?? null;
  // Whose workout it is: yours, or the client's.
  const personId = clientId ?? userId;
  const { theme, activeWorkoutSplitId, themeLoading, weightUnit } = useProgressTheme();
  const reduceMotion = useReduceMotionPreference();

  const [loading, setLoading] = useState(true);
  const [hasActiveSplitId, setHasActiveSplitId] = useState(false);
  const [activeSplit, setActiveSplit] = useState<WorkoutSplitDetail | null>(null);
  const [nextPlan, setNextPlan] = useState<NextWorkoutPlan | null>(null);
  const [splitError, setSplitError] = useState<string | null>(null);
  // Counts the page coming into view: the chosen day's plan is read again each time, since a
  // plan can be edited elsewhere.
  const [shown, setShown] = useState(0);

  // The day chosen (its id, or a Custom Workout); null until one is tapped -- the next day.
  const [choice, setChoice] = useState<string | null>(null);
  const [customName, setCustomName] = useState('');
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [conflict, setConflict] = useState<WorkoutSummary | null>(null);
  // Only the very first load should replace the whole screen with a
  // spinner -- every later call (the focus listener below, e.g. returning
  // here after picking a split in ChooseWorkoutSplitScreen) is a background
  // refresh, same pattern as DashboardScreen/ProfileScreen.
  const hasLoadedOnce = useRef(false);

  // The split-detail fetch itself is re-checked on every focus (not just
  // mount/on activeWorkoutSplitId change) since the active split's own DAYS
  // can change (e.g. edited via WorkoutSplitsScreen) without its id
  // changing -- activeWorkoutSplitId itself comes from the shared profile
  // cache (useProgressTheme) below, reactively, so a split picked in
  // ChooseWorkoutSplitScreen (which writes through that same shared cache)
  // unblocks this screen immediately, with no extra profile fetch here.
  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    async function load() {
      if (!hasLoadedOnce.current) setLoading(true);
      setSplitError(null);
      setShown((count) => count + 1);
      if (clientId) {
        await loadClientSplit(clientId);
        return;
      }
      if (!activeWorkoutSplitId) {
        setHasActiveSplitId(false);
        setLoading(false);
        hasLoadedOnce.current = true;
        return;
      }
      setHasActiveSplitId(true);
      try {
        const [detail, lastDayId] = await Promise.all([
          fetchWorkoutSplitDetail(activeWorkoutSplitId),
          fetchLastWorkoutSplitDayId(userId),
        ]);
        if (cancelled) return;
        setActiveSplit(detail);
        setNextPlan(computeNextWorkout(detail, lastDayId));
      } catch (err) {
        // Non-critical: the user does have an active split, a failed
        // detail fetch just means we can't show it right now -- Something
        // Else still lets them start something.
        if (!cancelled) {
          setSplitError(err instanceof Error ? err.message : 'Failed to load your split');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
          hasLoadedOnce.current = true;
        }
      }
    }
    // A client's active split, read fresh (they or their trainer can change it): its days and
    // their next one.
    async function loadClientSplit(id: string) {
      try {
        const split = await fetchClientSplit(id);
        if (cancelled) return;
        setHasActiveSplitId(split !== null);
        setActiveSplit(split?.detail ?? null);
        setNextPlan(split?.next ?? null);
      } catch (err) {
        if (!cancelled) {
          setSplitError(err instanceof Error ? err.message : 'Failed to load their split');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
          hasLoadedOnce.current = true;
        }
      }
    }
    const unsubscribe = navigation.addListener('focus', load);
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [userId, clientId, activeWorkoutSplitId, navigation]);

  const orderedDays = activeSplit
    ? [...activeSplit.days].sort((a, b) => a.orderIndex - b.orderIndex)
    : [];
  // The day chosen: the one tapped, else the next one up, else a Custom Workout.
  const chosenId = choice ?? nextPlan?.day.id ?? orderedDays[0]?.id ?? CUSTOM;
  const chosenDay = orderedDays.find((day) => day.id === chosenId) ?? null;
  // The chosen day's plan, with last time's sets. A failed read shows nothing: starting reads it again.
  const preview = useWorkoutPreview(personId || null, chosenDay?.id ?? null, shown, weightUnit);

  function choose(value: string) {
    if (value === chosenId) return;
    setError(null);
    setConflict(null);
    haptic('selection');
    foldSmoothly(reduceMotion);
    setChoice(value);
  }

  const startWorkout = useCallback(
    async (name: string, dayId: string | undefined) => {
      if (!userId || starting) return;
      setError(null);
      setConflict(null);
      setStarting(true);
      try {
        if (client) {
          if (!accessToken) throw new Error('You are signed out');
          // The client's live workout, run on your phone (trainer/clientLiveWorkout.ts).
          const params = await startClientWorkout(accessToken, client, name, dayId);
          navigation.replace('TrainerLiveWorkout', params);
          return;
        }
        // A planned day's exercises go into the workout as it starts (startPlannedWorkout).
        const result = await startPlannedWorkout(userId, name, dayId);
        if (result.type === 'conflict') {
          setConflict(result.existingWorkout);
          return;
        }
        navigation.replace('ActiveWorkout', result.params);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to start workout');
      } finally {
        setStarting(false);
      }
    },
    [userId, starting, navigation, client, accessToken],
  );

  const trimmedCustomName = customName.trim();

  // Until the profile is read, a missing split isn't "no split" -- it's not known yet.
  const waiting = loading || themeLoading;

  const header = (
    <AppHeader
      title="Start Workout"
      subtitle={
        waiting
          ? undefined
          : client
            ? `Choose ${firstName(client.name)}’s workout, then start.`
            : 'Choose your workout, then start.'
      }
      testID="start-workout-header"
    />
  );

  if (waiting) {
    return (
      <Screen header={header} scroll={false} padded={false}>
        <View style={{ paddingHorizontal: spacing.lg }}>
          <SkeletonRows testID="new-workout-loading" count={4} />
        </View>
      </Screen>
    );
  }

  const isNext = chosenDay !== null && chosenDay.id === nextPlan?.day.id;
  const detail = chosenDay
    ? [
        chosenDay.muscleGroups.length > 0 ? musclesLabel(chosenDay) : null,
        isNext && nextPlan?.previousDayName ? `after ${nextPlan.previousDayName}` : null,
      ]
        .filter(Boolean)
        .join(' · ')
    : null;
  const startLabel = chosenDay ? `Start ${chosenDay.name}` : 'Start Workout';
  const canStart = chosenDay !== null || trimmedCustomName.length > 0;

  return (
    <Screen header={header} scroll={false} padded={false} keyboardAvoiding>
      <ScrollView
        testID="new-workout-scroll"
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {error || splitError || conflict ? (
          <View style={styles.conflictBlock}>
            {error ? (
              <Text testID="start-workout-error" style={styles.errorText}>
                {error}
              </Text>
            ) : null}
            {splitError ? (
              <Text testID="start-workout-split-error" style={styles.errorText}>
                {splitError}
              </Text>
            ) : null}
            {conflict ? (
              <>
                <Text style={styles.errorText}>
                  You already have an active workout: &quot;{conflict.name}&quot;
                </Text>
                <PrimaryButton
                  testID="resume-instead"
                  label="Resume It Instead"
                  onPress={() => navigation.replace('ActiveWorkout', { workoutId: conflict.id })}
                  accentColor={theme.accent}
                  onAccentColor={theme.onAccent}
                />
              </>
            ) : null}
          </View>
        ) : null}

        {/* Today's Workout, as an attempt card: the day chosen and its plan with last time's sets
              -- or a Custom Workout, named here. */}
        <Card hero testID="start-workout-chosen">
          <Text style={styles.heroEyebrow}>Today&apos;s Workout</Text>
          <View style={styles.heroHead}>
            <Text testID="start-workout-day-name" style={styles.heroDayName} numberOfLines={2}>
              {chosenDay ? chosenDay.name : 'Custom Workout'}
            </Text>
            {isNext ? (
              <View testID="start-workout-up-next" style={styles.heroStatus}>
                <Text style={styles.heroStatusText}>Up next</Text>
                <Lights done={false} accessibilityLabel="Not started" />
              </View>
            ) : null}
          </View>
          {chosenDay ? (
            <>
              {detail ? (
                <Text testID="start-workout-detail" style={styles.heroDetail}>
                  {detail}
                </Text>
              ) : null}
              {preview ? (
                <WorkoutPlanPreview
                  testID="start-workout-plan"
                  preview={preview}
                  unit={weightUnit}
                />
              ) : null}
            </>
          ) : (
            <>
              <Text style={styles.heroDetail}>
                {hasActiveSplitId
                  ? `Not part of ${client ? 'their' : 'your'} split. Name it and start.`
                  : 'Name it and start.'}
              </Text>
              <View style={styles.customName}>
                <TextInput
                  testID="start-workout-custom-name"
                  label="Workout name"
                  placeholder="e.g. Arms + Abs"
                  value={customName}
                  onChangeText={setCustomName}
                  autoCapitalize="words"
                  returnKeyType="done"
                />
              </View>
            </>
          )}
        </Card>

        {/* A Custom Workout, in view right under the card: one that isn't a split day. Without
              a split the card already is one. */}
        {orderedDays.length > 0 ? (
          <ListRow
            testID="start-workout-custom"
            icon="plus"
            title="Custom Workout"
            subtitle={`Not part of ${client ? 'their' : 'your'} split. Name it and start.`}
            onPress={() => choose(CUSTOM)}
            chevron={false}
            trailing={
              chosenDay ? undefined : <Feather name="check" size={20} color={theme.accent} />
            }
            accessibilityLabel={`Custom Workout, not part of ${client ? 'their' : 'your'} split${
              chosenDay ? '' : ', chosen'
            }`}
          />
        ) : null}

        {orderedDays.length > 0 ? (
          <View testID="start-workout-day-picker">
            <SectionHeader label="Workout Days" />
            {/* Each day by its name alone, in the split's order (Harbir's call, 2026-12-02). */}
            <View testID="start-workout-days">
              {orderedDays.map((day, index) => (
                <DayRow
                  key={day.id}
                  testID={`start-workout-days-${day.id}`}
                  day={day}
                  chosen={day.id === chosenId}
                  next={day.id === nextPlan?.day.id}
                  divider={index > 0}
                  accentColor={theme.accent}
                  onPress={() => choose(day.id)}
                />
              ))}
            </View>
          </View>
        ) : null}

        {!hasActiveSplitId && !client ? (
          <Section title="Your Split" testID="new-workout-no-split">
            <ListRow
              testID="new-workout-choose-split"
              icon="calendar"
              title="Choose Your Workout Split"
              subtitle="Plan your days, and start the next one here"
              onPress={() => navigation.navigate('ChooseWorkoutSplit')}
              chevron
            />
          </Section>
        ) : null}

        {client ? null : (
          <Section title="Other Ways to Train">
            <ListRow
              testID="start-workout-group"
              icon="users"
              title="Train With Friends"
              subtitle="Pick who's training, then your workout"
              chevron
              onPress={() => navigation.navigate('GroupStart')}
              accessibilityLabel="Train With Friends, pick who's training, then your workout"
            />
          </Section>
        )}
      </ScrollView>

      {/* One way to start: the day chosen, or a Custom Workout once it's named -- breathing
            Feed's faint glow while it can be tapped (none under Reduce Motion). */}
      <View style={liveWorkoutStyles.footer}>
        {canStart ? (
          <Glow testID="start-workout-glow" color={theme.accent}>
            <PrimaryButton
              testID="start-workout-start"
              label={startLabel}
              loading={starting}
              onPress={() =>
                chosenDay
                  ? void startWorkout(chosenDay.name, chosenDay.id)
                  : void startWorkout(trimmedCustomName, undefined)
              }
              accentColor={theme.accent}
              onAccentColor={theme.onAccent}
            />
          </Glow>
        ) : (
          <PrimaryButton
            testID="start-workout-start"
            label={startLabel}
            disabled
            onPress={() => undefined}
            accentColor={theme.accent}
            onAccentColor={theme.onAccent}
          />
        )}
      </View>
    </Screen>
  );
}
