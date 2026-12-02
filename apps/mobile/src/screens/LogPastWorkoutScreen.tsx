import { useContext, useRef, useState } from 'react';
import { Animated, ScrollView, View } from 'react-native';
import { Text } from '../design/Text';
import { useAuth } from '../auth/AuthProvider';
import { AppHeader } from '../design/AppHeader';
import { PrimaryButton } from '../design/Button';
import { RiseInStack } from '../design/RiseIn';
import { Screen } from '../design/Screen';
import type { ExerciseRow } from '../exercises/exerciseQueries';
import { logWorkoutForClient } from '../lib/api';
import { draftValues } from '../workouts/setInputDrafts';
import { AppMenuContext } from '../navigation/AppMenuContext';
import type { RootStackScreenProps } from '../navigation/types';
import { addCardio } from '../cardio/cardioQueries';
import { useAllTimeStats } from '../progress/AllTimeStatsProvider';
import { useProgressTheme } from '../progress/useProgressTheme';
import { ExercisePickerModal } from '../workouts/ExercisePickerModal';
import { refreshNextWorkout } from '../widgets/nextWorkoutRefresh';
import { startOfDayIso, usePastLastTimes } from '../workouts/pastLastTime';
import {
  PastExerciseCard,
  PastWorkoutAddCard,
  PastWorkoutCardio,
  PastWorkoutDateSheet,
  PastWorkoutSetupCard,
} from '../workouts/PastWorkoutForm';
import {
  completedAtFor,
  detailsProblem,
  setsToSave,
  usePastWorkoutDate,
  usePastWorkoutDraft,
} from '../workouts/pastWorkoutDraft';
import { fetchDayPlan } from '../workouts/splitPlanQueries';
import { useDiscardDraftGuard } from '../workouts/useDiscardDraftGuard';
import { dragHandle, useDragReorder } from '../workouts/useDragReorder';
import { useLogSplitDays } from '../workouts/useLogSplitDays';
import {
  addExerciseToWorkout,
  createLoggedWorkout,
  createCompletedSets,
} from '../workouts/workoutQueries';
import type { WorkoutSplitDay } from '../workouts/workoutSplitQueries';
import { ExerciseFormScreen } from './ExerciseFormScreen';
import { liveWorkoutStyles } from './liveWorkoutStyles';
import { logPastWorkoutStyles as styles } from './logPastWorkoutStyles';

type Props = RootStackScreenProps<'LogPastWorkout' | 'TrainerLogWorkout'>;

/**
 * A workout that already happened, logged after the fact: when (Today, Yesterday or a date), which
 * of the split's days it was -- its plan filled in, and saved as that day -- or Something Else,
 * its name, then each exercise's sets beside what they were last time (Harbir's redesign,
 * 2026-12-02) -- no live timer, no in-progress
 * state, nothing persisted until "Save Workout". This is deliberately a
 * different data model from ActiveWorkoutScreen's live tracking (which
 * persists every add/complete immediately against a real in-progress
 * workout row): here nothing touches the database until the very end, so
 * backing out of this screen at any point leaves no trace. Reuses
 * ExercisePickerModal/ExerciseFormScreen for exercise selection (identical
 * to the live flow) but not ExerciseCard/SetRow -- those are built around a
 * completed/incomplete distinction that doesn't apply when every row typed
 * in already represents something done; see PastSetRow's own comment.
 */
export function LogPastWorkoutScreen({ navigation, route }: Props) {
  const { user, session } = useAuth();
  const userId = user?.id ?? '';
  // Set when a trainer logs the workout for a client (see TrainerClientDetail).
  // The save then goes through the trainer API, never the trainer's own data.
  // Only TrainerLogWorkout carries these; the route type is shared with the plain
  // LogPastWorkout entry, which has no params, so they are read through a cast.
  // The side menu, for the menu button (absent outside the app shell, e.g. in a test).
  const menu = useContext(AppMenuContext);
  const trainerParams = route?.params as { clientId: string; clientName?: string } | undefined;
  const clientId = trainerParams?.clientId;
  const clientName = trainerParams?.clientName;
  const { theme, weightUnit, activeWorkoutSplitId } = useProgressTheme();
  const { refetch: refetchAllTimeStats } = useAllTimeStats();

  const when = usePastWorkoutDate();
  const { date } = when;
  const [name, setName] = useState('');
  const [durationHours, setDurationHours] = useState('');
  const [durationMinutes, setDurationMinutes] = useState('');
  const draft = usePastWorkoutDraft();
  const { exercises } = draft;
  const [pickerOpen, setPickerOpen] = useState(false);
  const [customExerciseOpen, setCustomExerciseOpen] = useState(false);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Which Workout?: the active split's days (a trainer's log for a client has none to offer), the
  // day picked -- its id, 'none' for Something Else, or null before either -- and the name a day
  // gave the workout, so picking another day renames it only while the name is still that.
  const split = useLogSplitDays(clientId ? null : userId, clientId ? null : activeWorkoutSplitId);
  const [dayChoice, setDayChoice] = useState<string | null>(null);
  const [dayName, setDayName] = useState('');
  const [loadingDayId, setLoadingDayId] = useState<string | null>(null);
  const dayRequest = useRef(0);

  // Something typed in and not yet saved -- what leaving would lose, so leaving asks first. A name
  // a picked day gave the workout isn't something typed.
  const unsaved =
    !saving &&
    (exercises.length > 0 ||
      draft.cardio.length > 0 ||
      (name.trim() !== '' && name !== dayName) ||
      durationHours !== '' ||
      durationMinutes !== '');
  useDiscardDraftGuard(navigation, unsaved, {
    title: 'Discard this workout?',
    message: "What you've entered here hasn't been saved.",
  });

  // Last Time: the session before the day picked, the person's own (or the client's).
  const lastTimeFor = usePastLastTimes({
    ownerId: clientId ?? (userId || null),
    exerciseIds: exercises.map((exercise) => exercise.exerciseId),
    before: startOfDayIso(date),
  });

  // Drag to reorder the exercises: the order they're saved in.
  const drag = useDragReorder(
    exercises.map((exercise) => exercise.localId),
    draft.reorderExercises,
  );

  /** A split day picked (or Something Else): its name, and its plan in place of the last day's. */
  async function pickDay(day: WorkoutSplitDay | null) {
    setError(null);
    setDayChoice(day ? day.id : 'none');
    if (!name.trim() || name === dayName) {
      setName(day?.name ?? '');
      setDayName(day?.name ?? '');
    }
    const request = ++dayRequest.current;
    if (!day) {
      setLoadingDayId(null);
      draft.applyDayPlan(null, []);
      return;
    }
    setLoadingDayId(day.id);
    try {
      const plan = await fetchDayPlan(day.id);
      if (request === dayRequest.current) draft.applyDayPlan(day.id, plan);
    } catch (err) {
      if (request !== dayRequest.current) return;
      draft.applyDayPlan(day.id, []);
      setError(
        `Couldn't load ${day.name}'s exercises (${
          err instanceof Error ? err.message : 'unknown error'
        }). Add them with Add Exercise.`,
      );
    } finally {
      if (request === dayRequest.current) setLoadingDayId(null);
    }
  }

  function handleSelectExercise(exercise: ExerciseRow) {
    setPickerOpen(false);
    setError(null);
    draft.addExercise(exercise);
  }

  async function handleSave() {
    if (!userId || saving) return;
    setError(null);

    const trimmedName = name.trim();
    const problem = detailsProblem(name, date);
    if (problem) {
      setError(problem);
      return;
    }
    // Only the sets filled in, and only the exercises left with any. Cardio alone is a workout
    // too (not for a client: a trainer's log has no cardio yet).
    const toSave = exercises
      .map((ex) => ({ ...ex, sets: setsToSave(ex) }))
      .filter((ex) => ex.sets.length > 0);
    const cardio = clientId ? [] : draft.cardio;
    if (toSave.length === 0 && cardio.length === 0) {
      setError(
        clientId
          ? 'Add at least one exercise with a weight and rep count'
          : 'Add at least one exercise with a weight and rep count, or some cardio',
      );
      return;
    }

    setSaving(true);
    try {
      const performedAtIso = date.toISOString();
      // None when no duration was entered (rather than 0) -- see completedAtFor.
      const completedAtIso = completedAtFor(date, durationHours, durationMinutes);
      if (clientId) {
        if (!session?.access_token) throw new Error('You are signed out');
        await logWorkoutForClient(session.access_token, clientId, {
          name: trimmedName,
          performedAt: performedAtIso,
          completedAt: completedAtIso,
          exercises: toSave.map((ex) => ({
            exerciseId: ex.exerciseId,
            sets: ex.sets.map((set) => ({
              setIndex: set.setIndex,
              side: set.side ?? 'none',
              ...draftValues(set, ex.measurementType, weightUnit),
              isWarmup: set.isWarmup === true,
              isDrop: set.isDrop === true,
            })),
          })),
        });
        navigation.replace('TrainerClientDetail', { clientId, clientName });
        return;
      }

      // Saved as the split day picked, it counts as doing that day (createLoggedWorkout).
      const dayId = dayChoice && split?.days.some((day) => day.id === dayChoice) ? dayChoice : null;
      const workout = await createLoggedWorkout(
        userId,
        trimmedName,
        performedAtIso,
        completedAtIso,
        dayId,
      );

      let orderIndex = 1;
      for (const ex of toSave) {
        const workoutExerciseId = await addExerciseToWorkout(workout.id, ex.exerciseId, orderIndex);
        orderIndex += 1;
        await createCompletedSets(
          workoutExerciseId,
          ex.sets.map((set) => ({
            setIndex: set.setIndex,
            side: set.side,
            ...draftValues(set, ex.measurementType, weightUnit),
            isWarmup: set.isWarmup === true,
            isDrop: set.isDrop === true,
          })),
          performedAtIso,
        );
      }
      for (const entry of cardio) await addCardio(workout.id, entry);

      // As finishing a live workout does: the split's next day may have moved on.
      if (dayId) void refreshNextWorkout(userId, activeWorkoutSplitId);
      void refetchAllTimeStats();
      navigation.replace('WorkoutDetail', { workoutId: workout.id });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save workout');
      setSaving(false);
    }
  }

  if (customExerciseOpen) {
    return (
      <ExerciseFormScreen
        mode="create"
        accentColor={theme.accent}
        onAccentColor={theme.onAccent}
        onDone={() => {
          setCustomExerciseOpen(false);
          setPickerOpen(true);
        }}
        onCancel={() => setCustomExerciseOpen(false)}
      />
    );
  }

  return (
    <>
      <Screen
        scroll={false}
        padded={false}
        keyboardAvoiding
        // Its widgets roll out from inside the list (RiseInStack), so the list doesn't also rise.
        rollout={false}
        header={
          <AppHeader
            testID="log-past-workout-header"
            title={clientName ? `Log for ${clientName}` : 'Log a Past Workout'}
            {...(menu && !clientId
              ? {
                  leftAction: {
                    icon: 'menu' as const,
                    onPress: () => menu.openMenu(),
                    accessibilityLabel: 'Open menu',
                    testID: 'log-past-workout-open-menu',
                  },
                }
              : { onBack: () => navigation.goBack() })}
          />
        }
      >
        <ScrollView
          keyboardDismissMode="on-drag"
          style={liveWorkoutStyles.flex}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          // No scrolling while a card is dragged.
          scrollEnabled={!drag.dragging}
        >
          <RiseInStack>
            {error ? (
              <Text testID="log-past-workout-error" style={liveWorkoutStyles.errorText}>
                {error}
              </Text>
            ) : null}

            <PastWorkoutSetupCard
              testID="log-past-workout"
              when={when}
              name={name}
              onChangeName={setName}
              duration={{
                hours: durationHours,
                minutes: durationMinutes,
                onChangeHours: setDurationHours,
                onChangeMinutes: setDurationMinutes,
              }}
              split={split}
              dayChoice={dayChoice}
              loadingDayId={loadingDayId}
              onPickDay={(day) => void pickDay(day)}
              accentColor={theme.accent}
              onAccentColor={theme.onAccent}
            />

            {exercises.map((exercise) => {
              // Each card draggable to reorder (useDragReorder).
              const dragItem = drag.item(exercise.localId);
              return (
                <Animated.View
                  key={exercise.localId}
                  ref={dragItem.ref}
                  onLayout={dragItem.onLayout}
                  style={dragItem.style}
                >
                  <PastExerciseCard
                    testID="log-past-workout"
                    exercise={exercise}
                    draft={draft}
                    accentColor={theme.accent}
                    lastTime={lastTimeFor(exercise.exerciseId)}
                    weightUnit={weightUnit}
                    reorder={dragHandle(dragItem)}
                  />
                </Animated.View>
              );
            })}

            {/* A trainer's log for a client has no cardio yet. */}
            {clientId ? null : (
              <PastWorkoutCardio
                testID="log-past-workout"
                draft={draft}
                accentColor={theme.accent}
                onAccentColor={theme.onAccent}
              />
            )}

            <PastWorkoutAddCard
              testID="log-past-workout"
              onAddExercise={() => setPickerOpen(true)}
              onCreateCustom={() => setCustomExerciseOpen(true)}
              emptyHint={
                exercises.length === 0
                  ? split && split.days.length > 0
                    ? 'Pick the workout above, or add the exercises you did.'
                    : 'Add the exercises you did, then fill in their sets.'
                  : undefined
              }
            />
          </RiseInStack>
        </ScrollView>

        <View style={liveWorkoutStyles.footer}>
          <PrimaryButton
            testID="log-past-workout-save"
            label={saving ? 'Saving…' : 'Save Workout'}
            onPress={handleSave}
            disabled={saving}
            accentColor={theme.accent}
            onAccentColor={theme.onAccent}
          />
        </View>
      </Screen>

      <ExercisePickerModal
        visible={pickerOpen}
        onClose={() => setPickerOpen(false)}
        onSelect={handleSelectExercise}
        userId={userId}
        alreadyAddedIds={exercises.map((ex) => ex.exerciseId)}
        onCreateCustom={() => {
          setPickerOpen(false);
          setCustomExerciseOpen(true);
        }}
        accentColor={theme.accent}
        onAccentColor={theme.onAccent}
      />

      <PastWorkoutDateSheet
        testID="log-past-workout"
        when={when}
        accentColor={theme.accent}
        onAccentColor={theme.onAccent}
      />
    </>
  );
}
