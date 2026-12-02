import { Feather } from '@expo/vector-icons';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Text } from '../design/Text';
import { useAuth } from '../auth/AuthProvider';
import { AppCard } from '../design/AppCard';
import { AppHeader } from '../design/AppHeader';
import { PrimaryButton } from '../design/Button';
import { Card } from '../design/Card';
import { FilterChips } from '../design/FilterChips';
import { ListRow } from '../design/ListRow';
import { LoadingState } from '../design/LoadingState';
import { Screen } from '../design/Screen';
import { Section } from '../design/Section';
import { SectionHeader } from '../design/SectionHeader';
import { TextInput } from '../design/TextInput';
import { recordQuietFailure } from '../lib/sentry';
import type { RootStackScreenProps } from '../navigation/types';
import { useProgressTheme } from '../progress/useProgressTheme';
import { computeNextWorkout, type NextWorkoutPlan } from '../workouts/nextWorkout';
import { SPLIT_MUSCLE_GROUP_LABELS } from '../workouts/splitMuscleGroups';
import { fetchDayPlan, type PlannedExercise } from '../workouts/splitPlanQueries';
import type { WorkoutSummary } from '../workouts/workoutQueries';
import { startPlannedWorkout } from '../workouts/startPlannedWorkout';
import { GymPicker } from '../gyms/GymPicker';
import type { GymPlace } from '../gyms/gymSearch';
import { setWorkoutGym } from '../gyms/workoutGyms';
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
/** How many of a day's planned exercises its card lists before "+2 more". */
const PLAN_SHOWN = 4;

function musclesLabel(day: WorkoutSplitDay): string {
  return day.muscleGroups.map((g) => SPLIT_MUSCLE_GROUP_LABELS[g]).join(' • ');
}

// Start Workout, the step before a live workout (Harbir's restructure, 2026-12-02 -- "Choose,
// then start"): where you're training first (saved to the workout as it starts), then the one
// card, Today's Workout -- the day chosen, the next one to start, with its planned exercises
// (nothing when it has none) -- then Custom Workout, a row of its own (Harbir's call: in view, not
// a chip after the days), then the split's days as chips, in order
// (named in the card), Train With Friends, and one Start button pinned below. Nothing starts until
// Start is tapped. Exercises are added in the live workout itself; Log a Past Workout lives in the
// side menu, not here. With no split, the card is a Custom Workout -- a split is never needed to
// train -- and Choose Your Workout Split is a row below it.
export function NewWorkoutScreen({ navigation }: Props) {
  const { user } = useAuth();
  const userId = user?.id ?? '';
  const { theme, activeWorkoutSplitId, themeLoading } = useProgressTheme();

  const [loading, setLoading] = useState(true);
  // Where they're training today, if they say: saved to the workout as it starts. Never chosen
  // for them -- it's picked in the gym picker and confirmed.
  const [gym, setGym] = useState<GymPlace | null>(null);
  const [gymPickerOpen, setGymPickerOpen] = useState(false);
  const [hasActiveSplitId, setHasActiveSplitId] = useState(false);
  const [activeSplit, setActiveSplit] = useState<WorkoutSplitDetail | null>(null);
  const [nextPlan, setNextPlan] = useState<NextWorkoutPlan | null>(null);
  const [splitError, setSplitError] = useState<string | null>(null);
  // Each day's plan, read when the day is chosen -- again after the page comes back into view,
  // since a plan can be edited elsewhere.
  const [plans, setPlans] = useState<Record<string, PlannedExercise[]>>({});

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
      setPlans({});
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
    const unsubscribe = navigation.addListener('focus', load);
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [userId, activeWorkoutSplitId, navigation]);

  const orderedDays = activeSplit
    ? [...activeSplit.days].sort((a, b) => a.orderIndex - b.orderIndex)
    : [];
  // The day chosen: the one tapped, else the next one up, else a Custom Workout.
  const chosenId = choice ?? nextPlan?.day.id ?? orderedDays[0]?.id ?? CUSTOM;
  const chosenDay = orderedDays.find((day) => day.id === chosenId) ?? null;
  const chosenDayId = chosenDay?.id ?? null;
  const plan = chosenDayId ? plans[chosenDayId] : undefined;

  // The chosen day's plan, for its card. A failed read shows nothing: starting reads it again.
  useEffect(() => {
    if (!chosenDayId || plan) return;
    let live = true;
    fetchDayPlan(chosenDayId)
      .then((read) => {
        if (live) setPlans((prev) => ({ ...prev, [chosenDayId]: read }));
      })
      .catch((err: unknown) => recordQuietFailure('startWorkout.dayPlan', err));
    return () => {
      live = false;
    };
  }, [chosenDayId, plan]);

  const startWorkout = useCallback(
    async (name: string, dayId: string | undefined) => {
      if (!userId || starting) return;
      setError(null);
      setConflict(null);
      setStarting(true);
      try {
        // A planned day's exercises go into the workout as it starts (startPlannedWorkout).
        const result = await startPlannedWorkout(userId, name, dayId);
        if (result.type === 'conflict') {
          setConflict(result.existingWorkout);
          return;
        }
        // The gym, on the workout just started. A failure never stops the workout: it can be
        // added from the workout's page.
        if (gym) await setWorkoutGym(userId, result.params.workoutId, gym).catch(() => undefined);
        navigation.replace('ActiveWorkout', result.params);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to start workout');
      } finally {
        setStarting(false);
      }
    },
    [userId, starting, navigation, gym],
  );

  const trimmedCustomName = customName.trim();

  // Until the profile is read, a missing split isn't "no split" -- it's not known yet.
  const waiting = loading || themeLoading;

  const header = (
    <AppHeader
      title="Start Workout"
      subtitle={waiting ? undefined : 'Choose your workout, then start.'}
      testID="start-workout-header"
    />
  );

  if (waiting) {
    return (
      <Screen header={header} scroll={false} padded={false}>
        <LoadingState testID="new-workout-loading" inline />
      </Screen>
    );
  }

  const dayNumber = (dayId: string) => orderedDays.findIndex((d) => d.id === dayId) + 1;
  const isNext = chosenDay !== null && chosenDay.id === nextPlan?.day.id;
  const shownPlan = plan?.slice(0, PLAN_SHOWN) ?? [];
  const morePlanned = (plan?.length ?? 0) - shownPlan.length;
  const startLabel = chosenDay ? `Start ${chosenDay.name}` : 'Start Workout';

  return (
    <>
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

          {/* Where they're training, first -- optional, theirs alone to see, and saved to the
              workout they start. */}
          <Section title="Where You're Training">
            <ListRow
              testID="start-workout-gym-row"
              icon="map-pin"
              title={gym ? gym.name : 'Add Your Gym'}
              subtitle={gym ? gym.address || 'Saved with the workout you start' : 'Optional'}
              onPress={() => setGymPickerOpen(true)}
              chevron
              accessibilityLabel={gym ? `Gym: ${gym.name}. Change it` : 'Add your gym, optional'}
            />
          </Section>

          {/* Today's Workout: the day chosen, with what's planned for it -- or a Custom Workout,
              named here. */}
          <AppCard hero topAccent={theme.accent} testID="start-workout-chosen">
            <View style={styles.heroTopRow}>
              <Text style={styles.heroEyebrow}>Today&apos;s Workout</Text>
              {chosenDay ? (
                <Text
                  testID="start-workout-day-count"
                  style={[styles.heroDayCount, { color: theme.accent }]}
                >
                  {`Day ${dayNumber(chosenDay.id)} of ${orderedDays.length}`}
                </Text>
              ) : null}
            </View>
            {chosenDay ? (
              <>
                <Text testID="start-workout-day-name" style={styles.heroDayName}>
                  {chosenDay.name}
                </Text>
                {chosenDay.muscleGroups.length > 0 ? (
                  <Text style={styles.heroMuscles}>{musclesLabel(chosenDay)}</Text>
                ) : null}
                {isNext ? (
                  <Text testID="start-workout-up-next" style={styles.heroMeta}>
                    {nextPlan?.previousDayName
                      ? `Up next after ${nextPlan.previousDayName}`
                      : "Let's get started"}
                  </Text>
                ) : null}
                {shownPlan.length > 0 ? (
                  <View testID="start-workout-plan" style={styles.planList}>
                    {shownPlan.map((planned) => (
                      <View key={planned.id} style={styles.planRow}>
                        <Text style={styles.planName} numberOfLines={1}>
                          {planned.exerciseName}
                        </Text>
                        <Text style={styles.planSets}>
                          {planned.targetSets} {planned.targetSets === 1 ? 'set' : 'sets'}
                        </Text>
                      </View>
                    ))}
                    {morePlanned > 0 ? (
                      <Text testID="start-workout-plan-more" style={styles.planMore}>
                        +{morePlanned} more
                      </Text>
                    ) : null}
                  </View>
                ) : null}
              </>
            ) : (
              <>
                <Text testID="start-workout-day-name" style={styles.heroDayName}>
                  Custom Workout
                </Text>
                <Text style={styles.heroMuscles}>
                  {hasActiveSplitId
                    ? 'Not part of your split. Name it and start.'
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
          </AppCard>

          {/* A Custom Workout, in view right under the card: one that isn't a split day. Without
              a split the card already is one. */}
          {orderedDays.length > 0 ? (
            <Card testID="start-workout-custom-card">
              <ListRow
                testID="start-workout-custom"
                icon="plus"
                title="Custom Workout"
                subtitle="Not part of your split. Name it and start."
                onPress={() => {
                  setError(null);
                  setConflict(null);
                  setChoice(CUSTOM);
                }}
                chevron={false}
                trailing={
                  chosenDay ? undefined : <Feather name="check" size={20} color={theme.accent} />
                }
                accessibilityLabel={`Custom Workout, not part of your split${
                  chosenDay ? '' : ', chosen'
                }`}
              />
            </Card>
          ) : null}

          {orderedDays.length > 0 ? (
            <View testID="start-workout-day-picker">
              <SectionHeader label="Workout Days" />
              <FilterChips<string>
                testID="start-workout-days"
                // Each day by its name alone, in the split's order (Harbir's call, 2026-12-02).
                options={orderedDays.map((day) => ({ value: day.id, label: day.name }))}
                value={chosenId}
                onChange={(value) => {
                  setError(null);
                  setConflict(null);
                  setChoice(value);
                }}
                accentColor={theme.accent}
                onAccentColor={theme.onAccent}
              />
            </View>
          ) : null}

          {!hasActiveSplitId ? (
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
        </ScrollView>

        {/* One way to start: the day chosen, or a Custom Workout once it's named. */}
        <View style={liveWorkoutStyles.footer}>
          <PrimaryButton
            testID="start-workout-start"
            label={startLabel}
            loading={starting}
            disabled={!chosenDay && trimmedCustomName.length === 0}
            onPress={() =>
              chosenDay
                ? void startWorkout(chosenDay.name, chosenDay.id)
                : void startWorkout(trimmedCustomName, undefined)
            }
            accentColor={theme.accent}
            onAccentColor={theme.onAccent}
          />
        </View>
      </Screen>
      <GymPicker
        visible={gymPickerOpen}
        userId={userId}
        current={gym}
        onClose={() => setGymPickerOpen(false)}
        onConfirm={(picked) => {
          setGym(picked);
          setGymPickerOpen(false);
        }}
        onRemove={() => {
          setGym(null);
          setGymPickerOpen(false);
        }}
        accentColor={theme.accent}
        onAccentColor={theme.onAccent}
      />
    </>
  );
}
