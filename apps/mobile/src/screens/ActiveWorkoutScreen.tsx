import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Animated, ScrollView, View } from 'react-native';
import { Text } from '../design/Text';
import { useAuth } from '../auth/AuthProvider';
import { AppHeader } from '../design/AppHeader';
import { PrimaryButton, TextButton } from '../design/Button';
import { TutorialTarget, useOfferTutorial } from '../tutorials/TutorialProvider';
import { EmptyState } from '../design/EmptyState';
import { LoadingState } from '../design/LoadingState';
import { RiseInStack } from '../design/RiseIn';
import { Screen } from '../design/Screen';
import { fetchAllExercises, type ExerciseRow } from '../exercises/exerciseQueries';
import { MUSCLE_GROUP_LABELS, type MuscleGroup } from '../exercises/muscleGroups';
import { FilterChips } from '../design/FilterChips';
import { workoutMuscleTabs, type MuscleTab } from '../workouts/workoutMuscleTabs';
import { type CardioValues } from '../cardio/cardioActivities';
import { addCardio, deleteCardio, updateCardio, type CardioEntry } from '../cardio/cardioQueries';
import { CardioSheet } from '../cardio/CardioSheet';
import { LiveCardioPage } from '../cardio/LiveCardioPage';
import { useRecentCardio } from '../cardio/useRecentCardio';
import { useReduceMotionPreference } from '../navigation/navigationTransitions';
import { foldSmoothly } from '../design/smoothLayout';
import { LivePageTabs } from '../workouts/LivePageTabs';
import { ExerciseRecordsSheets } from '../exercises/guide/ExerciseRecordsSheets';
import { measurementTypeOf, type MeasurementType } from '../exercises/movementTypes';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList, RootStackScreenProps } from '../navigation/types';
import { cancelLiveWorkout, finishLiveWorkout, resolveClientExercise } from '../lib/api';
import type { LiveClient } from '../trainer/clientLiveWorkout';
import { firstName } from '../workouts/groupWorkoutHistory';
import { useAllTimeStats } from '../progress/AllTimeStatsProvider';
import { useProgressTheme } from '../progress/useProgressTheme';
import { AddExerciseButton } from '../workouts/AddExerciseButton';
import { CreateCustomExerciseButton } from '../workouts/CreateCustomExerciseButton';
import { ExerciseCard } from '../workouts/ExerciseCard';
import { ExercisePickerModal } from '../workouts/ExercisePickerModal';
import { usePreviousExercises } from '../workouts/usePreviousExercises';
import { useWarmupHint } from '../workouts/WarmupHint';
import { FoldedExerciseRow, PlanDone, UpNextCard } from '../workouts/GuidedWorkoutParts';
import { isGuided, plannedSetsFor, remainingPlan } from '../workouts/guidedWorkout';
import { fetchDayPlan, type PlannedExercise } from '../workouts/splitPlanQueries';
import { LiveProgressionSheets, useLiveProgression } from '../workouts/useLiveProgression';
import {
  buildPreviousSessionDisplay,
  computeCardSets,
  computeUnilateralSets,
  draftFromSet,
  hasDraftInput,
  isValidDraft,
  type SetInputDraft,
} from '../workouts/setInputDrafts';
import { dropSetRowsFor, dropSetSlot, setsRemovedWith } from '../workouts/dropSets';
import { reassignOrder } from '../workouts/exerciseOrder';
import { DragRow } from '../workouts/DragRow';
import { dragHandle, useDragReorder } from '../workouts/useDragReorder';
import {
  addExerciseToWorkout,
  fetchNextExerciseOrderIndex,
  createSet,
  deleteSet,
  fetchPreviousPerformance,
  fetchWorkoutDetail,
  moveSets,
  removeExerciseFromWorkout,
  reorderExercises,
  updateSet,
  type SetRecord,
  type WorkoutDetail,
  type WorkoutExerciseWithSets,
} from '../workouts/workoutQueries';
import {
  loadLiveWorkoutDraft,
  mergeLiveWorkoutDrafts,
  pendingDraftsFor,
  saveLiveWorkoutDraft,
} from '../workouts/liveWorkoutDraft';
import {
  announceLiveWorkout,
  fetchPreviousPerformances,
  type PreviousPerformance,
} from '../workouts/liveWorkoutSession';
import {
  withAddedExercise,
  withCardio,
  withDropSet,
  withoutCardio,
  withoutExercise,
  withoutExerciseSets,
  withoutSets,
  withOrder,
  withSavedSet,
  withSetsAdded,
  withWarmup,
} from '../workouts/liveWorkoutState';
import { useEndLiveWorkout } from '../workouts/useEndLiveWorkout';
import { CARDIO_PAGE, LIFTING_PAGE, useLivePager } from '../workouts/useLivePager';
import { discardSetTimer, openSetTimers } from '../workouts/setTimers';
import { useSetAutosave, type LiveSet } from '../workouts/useSetAutosave';
import { useSetInputDrafts } from '../workouts/useSetInputDrafts';
import { computeTotalSets } from '../workouts/workoutSummary';
import { LiveWorkoutBar } from '../workouts/LiveWorkoutBar';
import { ExerciseFormScreen } from './ExerciseFormScreen';
import { useLiveFooterInset } from '../workouts/useLiveFooterInset';
import { liveWorkoutStyles as styles } from './liveWorkoutStyles';

type Props = RootStackScreenProps<'ActiveWorkout'>;

// The live-tracking half of the Start Workout experience (see
// NewWorkoutScreen.tsx for the pre-start planning half), sharing the same
// "exactly one set per new exercise" rule. A new set's fields start empty --
// never filled in from the set before it or from last session, which shows
// above the sets to log instead. There's no check to tap: a set saves as it's typed (useSetAutosave), and
// Finish saves what's left on the screen, asking first about any set with an
// empty field -- fill it in, or remove it.
//
// Layout, built for one-handed use between sets: the header carries the
// workout's name and muscles; under it a pinned strip keeps duration, total
// sets and volume in view, and under that the workout's two pages as tabs --
// Lifting and Cardio -- swiped between (the first time, the lifting nudges
// toward the cardio and back, once). On Lifting the exercises scroll as plain
// blocks (each with the last session's numbers right above the sets to log);
// on Cardio, each activity with what it was last time (LiveCardioPage). The
// one filled button, Finish Workout, is pinned at the bottom of both. Add
// Exercise / Create Custom / Cancel Workout come after the last exercise --
// Cancel is deliberately out of thumb range of Finish, and still asks for
// confirmation.
// Every set write (create/update/reorder/remove) reuses the existing
// direct-to-Supabase workoutQueries functions; nothing here talks to a new
// endpoint.
export function ActiveWorkoutScreen({ route, navigation }: Props) {
  return <LiveWorkoutView {...route.params} navigation={navigation} />;
}

interface LiveWorkoutViewProps {
  workoutId: string;
  planned?: boolean;
  planError?: string;
  /**
   * A trainer running their client's live workout (TrainerLiveWorkoutScreen): the same page, on the
   * client's data. Null for the person's own.
   */
  client?: LiveClient | null;
  navigation: Pick<
    NativeStackNavigationProp<RootStackParamList>,
    'navigate' | 'replace' | 'reset' | 'goBack'
  >;
}

/**
 * The live workout itself -- the person's own (ActiveWorkoutScreen), or, with `client`, the one a
 * trainer runs for their client (Harbir's call, 2026-12-04: "the same as what it would be like for
 * the user themselves"). For a client everything about the workout is theirs -- Last Time, their
 * previous exercises and cardio, their rep range, exceptions and records (changed on their own
 * settings) -- and only what's the phone's stays the trainer's: the exercise library (a pick is the
 * client's own copy -- resolveClientExercise -- so the client can read it), tips on or off, the
 * tutorials. The differences: the bar names the client and has Back (the session stays open);
 * Finish and Cancel go through the trainer API (recorded), then back to where it was started --
 * no Share page; nothing is announced as the trainer's own (Feed, Lock Screen, widgets -- Feed
 * lists the session as their client's).
 */
export function LiveWorkoutView({
  workoutId,
  planned,
  planError: planErrorParam,
  client = null,
  navigation,
}: LiveWorkoutViewProps) {
  const footerInset = useLiveFooterInset();
  const { user, session } = useAuth();
  const userId = user?.id ?? '';
  const accessToken = session?.access_token;
  const clientId = client?.id ?? null;
  // Whose workout it is: their history, records and settings are the ones read.
  const personId = clientId ?? userId;
  const { theme, weightUnit, themeLoading, activeWorkoutSplitId } = useProgressTheme();
  const { refetch: refetchAllTimeStats } = useAllTimeStats();

  const [workout, setWorkout] = useState<WorkoutDetail | null>(null);
  // Every change to the workout on the screen, once it's loaded (liveWorkoutState.ts).
  const updateWorkout = useCallback(
    (change: (current: WorkoutDetail) => WorkoutDetail) =>
      setWorkout((prev) => (prev ? change(prev) : prev)),
    [],
  );
  // The muscle tab chosen along the top: every exercise, or one primary muscle group's.
  const [muscleTab, setMuscleTab] = useState<MuscleTab>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // Progressive overload: the person's rep range, each exercise's own, their records and the
  // suggestions (workouts/useLiveProgression.tsx, shared with a group session's own tab).
  const progression = useLiveProgression({
    userId,
    clientId,
    accessToken,
    weightUnit,
    onError: setError,
  });
  // Starting a planned day says here if not all of its plan made it into the workout. Kept apart
  // from `error`, which loading clears.
  const planError = planErrorParam ?? null;
  const [pickerOpen, setPickerOpen] = useState(false);
  // View History's sheet (Harbir's ask, 2026-12-05 -- over the workout, never leaving it): the
  // exercise it's for, kept while the sheet slides away, and whether it's open.
  const [historyFor, setHistoryFor] = useState<{
    exerciseId: string;
    exerciseName: string;
    measurementType: MeasurementType;
  } | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  // The cardio sheet: open on an activity to change, or on none to add one -- from scratch, or
  // from a recent one's figures (the Cardio page's Do It Again).
  const [cardioSheet, setCardioSheet] = useState<{
    entry: CardioEntry | null;
    initial?: CardioValues | null;
  } | null>(null);
  // The last time each activity was done, offered first when cardio is added and shown on the
  // Cardio page as Last Time -- read once as it opens.
  const recentCardio = useRecentCardio(workoutId, clientId ?? undefined);
  // The page in view -- Lifting or Cardio -- with the first live workout's swipe hint.
  const reduceMotion = useReduceMotionPreference();
  const loaded = workout !== null && !loading;
  const { pageWidth, page, pagerRef, scrollX, onPagerScroll, goToPage, onPageSettled } =
    useLivePager({ ready: loaded, reduceMotion });
  // Add Exercise's previous exercises: read as the workout opens, with its split day's muscles.
  const previousExercises = usePreviousExercises(
    personId,
    workout ? (workout.workoutSplitDayId ?? null) : undefined,
  );
  const [customExerciseOpen, setCustomExerciseOpen] = useState(false);
  // A guided workout (a planned day's -- guidedWorkout.ts): its plan, the exercise being done
  // (null: the last one), and the next exercise starting. Null plan: the usual live workout.
  const [guidedPlan, setGuidedPlan] = useState<PlannedExercise[] | null>(null);
  const [focusId, setFocusId] = useState<string | null>(null);
  const [startingNext, setStartingNext] = useState(false);
  // The sets added by themselves, by exercise and count, so one is never added twice.
  const autoAddedSets = useRef(new Set<string>());

  const {
    setInputs,
    setSetInputs,
    changeWeight: changeSetWeight,
    changeReps: changeSetReps,
    changeDuration: changeSetDuration,
  } = useSetInputDrafts();
  // Every set on the screen saves as it's typed -- see useSetAutosave.
  const liveSets: LiveSet[] = useMemo(
    () =>
      (workout?.exercises ?? []).flatMap((exercise) =>
        exercise.sets.map((set) => ({
          set,
          type: measurementTypeOf(exercise),
          exerciseId: exercise.id,
          unilateral: exercise.movementType === 'unilateral',
        })),
      ),
    [workout],
  );
  const autosave = useSetAutosave({
    sets: liveSets,
    setInputs,
    weightUnit,
    save: (setId, update) => updateSet(setId, update),
    onSaved: (saved) => updateWorkout((current) => withSavedSet(current, saved)),
    remove: async (setIds) => {
      await Promise.all(setIds.map((setId) => deleteSet(setId)));
      updateWorkout((current) => withoutSets(current, setIds));
      dropSetInputs(...setIds);
      for (const setId of setIds) discardSetTimer(setId);
    },
    onTimersStopped: (drafts) => setSetInputs((prev) => ({ ...prev, ...drafts })),
    onError: setError,
  });
  // Finish and Cancel Workout, each asked first (useEndLiveWorkout).
  const { completing, cancelling, confirmComplete, confirmCancel } = useEndLiveWorkout({
    workout,
    userId,
    activeWorkoutSplitId,
    // A client's: through the trainer API, which checks the link and records it.
    endVia:
      clientId && accessToken
        ? {
            complete: (id) => finishLiveWorkout(accessToken, clientId, id),
            cancel: (id) => cancelLiveWorkout(accessToken, clientId, id),
          }
        : undefined,
    readyToFinish: () => autosave.readyToFinish(),
    setError,
    onFinished: (finishedId) => {
      // A client's workout: back to where it was started (their page, Sessions or Feed), where
      // it's now one of their workouts.
      if (clientId) {
        navigation.goBack();
        return;
      }
      // The only thing that changes what AllTimeStatsProvider's cache holds
      // -- refreshes it now so Profile/Progress already have this workout's
      // stats and PRs the moment they're next visited, instead of a stale
      // cache from before it was completed. Not awaited: the provider
      // outlives this screen, so the fetch keeps going after the reset below.
      void refetchAllTimeStats();
      // Land on the Share screen -- the natural moment to share -- with Workout
      // History underneath, so Back (or finishing there) still ends in History.
      navigation.reset({
        index: 1,
        routes: [
          { name: 'WorkoutHistory' },
          { name: 'ShareWorkout', params: { workoutId: finishedId, justFinished: true } },
        ],
      });
    },
    onCancelled: () =>
      clientId ? navigation.goBack() : navigation.reset({ index: 0, routes: [{ name: 'Feed' }] }),
  });
  // A timed set's timer carries on across a remount or an app close (workouts/setTimers.ts).
  const timersWorkoutId = workout?.id;
  useEffect(() => {
    if (timersWorkoutId) void openSetTimers(timersWorkoutId);
  }, [timersWorkoutId]);
  // Mirrors what is typed into open sets to the device, so an app close or reset mid-set doesn't
  // lose it. Debounced so typing never waits on storage. Completed sets are saved on the server
  // instead, so only open sets are kept here.
  useEffect(() => {
    if (!workout || loading) return;
    const timer = setTimeout(() => {
      const openSetIds = new Set(
        workout.exercises.flatMap((exercise) =>
          exercise.sets.filter((set) => set.completedAt === null).map((set) => set.id),
        ),
      );
      void saveLiveWorkoutDraft(workout.id, pendingDraftsFor(setInputs, openSetIds));
    }, 400);
    return () => clearTimeout(timer);
  }, [setInputs, workout, loading]);
  // Every set from the user's last completed session with each exercise
  // already in THIS workout -- keyed by exerciseId, not workoutExerciseId,
  // so it reflects real history across past workouts. fetchPreviousPerformance
  // already excludes the in-progress workout itself (excludeWorkoutId), so
  // this never includes today's own not-yet-completed sets. Purely
  // informational context; failing to load it never blocks or errors the
  // workout itself.
  const [previousPerformance, setPreviousPerformance] = useState<PreviousPerformance>({});

  async function loadPreviousPerformance(exerciseId: string) {
    if (!personId) return null;
    try {
      const previous = await fetchPreviousPerformance(personId, exerciseId, workoutId);
      if (previous && previous.sets.length > 0) {
        setPreviousPerformance((prev) => ({ ...prev, [exerciseId]: previous }));
        return previous;
      }
    } catch {
      // Non-critical context -- leave this exercise's entry absent rather
      // than surfacing a workout-level error banner for it.
    }
    return null;
  }

  useEffect(() => {
    // Wait for weightUnit to actually be known before seeding the display
    // inputs from already-logged sets -- otherwise a 'lb' user would
    // momentarily (and incorrectly) see their kg values seeded as-is.
    if (themeLoading) return;
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);
      try {
        const detail = await fetchWorkoutDetail(workoutId);
        if (cancelled) return;
        // Only an open workout is tracked live. A link to one that has since been finished
        // opens its detail instead, where it can't be cancelled or changed by accident.
        if (detail.completedAt) {
          // A client's finished workout is on their page, which is where Back goes.
          if (clientId) navigation.goBack();
          else navigation.replace('WorkoutDetail', { workoutId });
          return;
        }
        setWorkout(detail);
        // On Feed, the Lock Screen and the Next Workout widget while it's going -- your own only.
        if (!clientId) announceLiveWorkout(userId, detail);

        // A planned day started guided: one exercise at a time, the rest of its plan in Up Next.
        if (detail.workoutSplitDayId && (await isGuided(workoutId))) {
          try {
            const plan = await fetchDayPlan(detail.workoutSplitDayId);
            if (!cancelled && plan.length > 0) setGuidedPlan(plan);
          } catch {
            // Without its plan it's the usual live workout -- every exercise open.
          }
        }

        const savedInputs: Record<string, SetInputDraft> = {};
        const openSetIds = new Set<string>();
        for (const exercise of detail.exercises) {
          for (const set of exercise.sets) {
            savedInputs[set.id] = draftFromSet(set, measurementTypeOf(exercise), weightUnit);
            if (set.completedAt === null) openSetIds.add(set.id);
          }
        }
        // Values typed into open sets before the app was closed or reset come back here.
        const drafts = await loadLiveWorkoutDraft(workoutId);
        const nextInputs = mergeLiveWorkoutDrafts(savedInputs, drafts, openSetIds);
        setSetInputs(nextInputs);

        // Last completed session per exercise already in this workout --
        // see previousPerformance's own comment. A failure for one
        // exercise's history never blocks the others or the workout load.
        const previous = await fetchPreviousPerformances(
          personId,
          detail.exercises.map((ex) => ex.exerciseId),
          workoutId,
        );
        if (!cancelled) setPreviousPerformance(previous);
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
    // setSetInputs is useSetInputDrafts' own useState setter and navigation is the screen's own
    // (both stable for the life of the screen); listed for the linter, not because they change.
  }, [
    workoutId,
    planned,
    themeLoading,
    weightUnit,
    userId,
    personId,
    clientId,
    setSetInputs,
    navigation,
  ]);

  async function handleAddSet(exercise: WorkoutExerciseWithSets) {
    setError(null);
    try {
      const nextIndex = exercise.sets.reduce((max, s) => Math.max(max, s.setIndex), 0) + 1;
      if (exercise.movementType === 'unilateral') {
        // One logical set = two rows sharing this set_index, one per side --
        // never a single combined-weight row. Both sides are created
        // together so the UI always has a matching pair to render.
        const [left, right] = await Promise.all([
          createSet(exercise.id, nextIndex, 'left'),
          createSet(exercise.id, nextIndex, 'right'),
        ]);
        updateWorkout((current) => withSetsAdded(current, exercise.id, [left, right]));
        return;
      }
      const created = await createSet(exercise.id, nextIndex);
      updateWorkout((current) => withSetsAdded(current, exercise.id, [created]));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add set');
    }
  }

  /**
   * Drop Set: a drop set under the last set filled in (and any drops already under it) -- for a
   * unilateral exercise both sides together. A set waiting below moves down one to make room,
   * on the server first (moveSets, all at once), then here.
   */
  async function handleAddDropSet(exercise: WorkoutExerciseWithSets) {
    setError(null);
    const type = measurementTypeOf(exercise);
    const unilateral = exercise.movementType === 'unilateral';
    const slot = dropSetSlot(
      dropSetRowsFor(
        exercise,
        (set) => set.completedAt !== null || isValidDraft(setInputsRef.current[set.id], type),
      ),
    );
    if (!slot) return;
    try {
      await moveSets(slot.moves);
      const created = unilateral
        ? await Promise.all([
            createSet(exercise.id, slot.setIndex, 'left', { isDrop: true }),
            createSet(exercise.id, slot.setIndex, 'right', { isDrop: true }),
          ])
        : [await createSet(exercise.id, slot.setIndex, undefined, { isDrop: true })];
      updateWorkout((current) => withDropSet(current, exercise.id, slot.moves, created));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add the drop set');
    }
  }

  // A guided workout: the exercise being done -- the one chosen, else the last one started.
  const focused = guidedPlan
    ? (workout?.exercises.find((ex) => ex.id === focusId) ??
      workout?.exercises[workout.exercises.length - 1] ??
      null)
    : null;

  // Each set of a planned exercise adds the next by itself once it's filled in (saved complete),
  // up to the sets planned; past that, Add Set as usual.
  const handleAddSetRef = useRef(handleAddSet);
  handleAddSetRef.current = handleAddSet;
  useEffect(() => {
    if (!guidedPlan || !focused || focused.sets.length === 0) return;
    const planned = plannedSetsFor(guidedPlan, focused.exerciseId);
    if (planned === null) return;
    // A drop set is part of the set before it, never one of the sets planned.
    const count = new Set(focused.sets.filter((set) => !set.isDrop).map((set) => set.setIndex))
      .size;
    if (count >= planned || !focused.sets.every((set) => set.completedAt !== null)) return;
    const key = `${focused.id}:${count}`;
    if (autoAddedSets.current.has(key)) return;
    autoAddedSets.current.add(key);
    void handleAddSetRef.current(focused);
  }, [guidedPlan, focused]);

  /**
   * Moving on from an exercise in a guided workout: a set left untouched goes (a planned set
   * not done); an exercise with nothing done at all goes back to Up Next.
   */
  async function setAsideUntouched(exercise: WorkoutExerciseWithSets) {
    const untouched = exercise.sets.filter(
      (set) => set.completedAt === null && !hasDraftInput(setInputsRef.current[set.id]),
    );
    if (untouched.length === 0) return;
    if (untouched.length === exercise.sets.length) {
      await handleRemoveExercise(exercise.id);
      return;
    }
    try {
      await Promise.all(untouched.map((set) => deleteSet(set.id)));
      const gone = untouched.map((set) => set.id);
      updateWorkout((current) => withoutExerciseSets(current, exercise.id, gone));
      dropSetInputs(...gone);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to tidy the sets left blank');
    }
  }

  /** Opens another exercise in a guided workout, setting aside what was left untouched. */
  async function openExercise(exerciseId: string) {
    if (focused && focused.id !== exerciseId) await setAsideUntouched(focused);
    // The one being done folds to its row as the next opens (Harbir's pick: a smooth fold).
    foldSmoothly(reduceMotion);
    setFocusId(exerciseId);
  }

  /** Starts the next exercise from the plan (Up Next), as Add Exercise would. */
  async function startPlanned(planned: PlannedExercise) {
    if (startingNext) return;
    setStartingNext(true);
    try {
      // From the library already read this session: its photo, gym and handle come with it.
      const rows = await fetchAllExercises({
        userId,
        search: '',
        muscleGroup: null,
        source: 'all',
      }).catch(() => [] as ExerciseRow[]);
      const row: ExerciseRow = rows.find((candidate) => candidate.id === planned.exerciseId) ?? {
        id: planned.exerciseId,
        name: planned.exerciseName,
        muscleGroup: planned.muscleGroup,
        movementType: planned.movementType,
        loggingStyle: null,
        measurementType: planned.measurementType,
        photoUrl: null,
        isActive: true,
        createdBy: null,
      };
      await handleSelectExercise(row);
    } finally {
      setStartingNext(false);
    }
  }

  async function handleRemoveExercise(exerciseId: string) {
    setError(null);
    try {
      await removeExerciseFromWorkout(exerciseId);
      updateWorkout((current) => withoutExercise(current, exerciseId));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to remove exercise');
    }
  }

  // Removing an exercise takes its sets with it, so one with anything logged or typed in is asked
  // about first -- a stray tap in its menu never loses a workout's sets. An exercise with nothing
  // in it goes straight away, as an empty set does.
  function confirmRemoveExercise(exercise: WorkoutExerciseWithSets) {
    const hasData = exercise.sets.some(
      (set) => set.completedAt !== null || hasDraftInput(setInputsRef.current[set.id]),
    );
    if (!hasData) {
      void handleRemoveExercise(exercise.id);
      return;
    }
    Alert.alert(`Remove ${exercise.exerciseName}?`, 'Its sets are removed from this workout too.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove Exercise',
        style: 'destructive',
        onPress: () => void handleRemoveExercise(exercise.id),
      },
    ]);
  }

  function dropSetInputs(...setIds: string[]) {
    setSetInputs((prev) => {
      const next = { ...prev };
      for (const id of setIds) delete next[id];
      return next;
    });
  }

  /**
   * Removes sets together: a unilateral set's two sides (one unit, same as completion), and a
   * working set's drop sets with it. Resolves whether they went.
   */
  async function handleRemoveSets(exerciseId: string, rows: SetRecord[]): Promise<boolean> {
    setError(null);
    try {
      await Promise.all(rows.map((row) => deleteSet(row.id)));
      const gone = rows.map((row) => row.id);
      updateWorkout((current) => withoutExerciseSets(current, exerciseId, gone));
      dropSetInputs(...gone);
      for (const id of gone) discardSetTimer(id);
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to remove set');
      return false;
    }
  }

  /**
   * The exercises shown (a muscle tab's, or all) in a new order -- a drag let go somewhere new, or
   * VoiceOver's Move Up / Move Down: shown at once, saved in one write (the order indices they
   * already hold, handed out again -- exerciseOrder.ts), and put back if it doesn't save.
   */
  async function handleReorder(orderedIds: string[]) {
    if (!workout) return;
    const byId = new Map(workout.exercises.map((exercise) => [exercise.id, exercise]));
    const changes = reassignOrder(orderedIds.flatMap((id) => byId.get(id) ?? []));
    if (changes.length === 0) return;
    setError(null);
    const placeAt = (orderIndexes: Map<string, number>) =>
      updateWorkout((current) => withOrder(current, orderIndexes));
    placeAt(new Map(changes.map(({ item, orderIndex }) => [item.id, orderIndex])));
    try {
      await reorderExercises(
        changes.map(({ item, orderIndex }) => ({
          id: item.id,
          workoutId: workout.id,
          exerciseId: item.exerciseId,
          orderIndex,
        })),
      );
    } catch (err) {
      placeAt(new Map(changes.map(({ item }) => [item.id, item.orderIndex])));
      setError(err instanceof Error ? err.message : 'Failed to reorder exercises');
    }
  }
  const handleReorderRef = useRef(handleReorder);
  handleReorderRef.current = handleReorder;

  // Drag to reorder: the exercises shown, in order -- a guided split day's too (Harbir's call,
  // 2026-12-03), its folded ones with the one being done. Held, every card shrinks to its row; the
  // page stops scrolling while one's dragged.
  const dragKeys = useMemo(() => {
    if (!workout) return [];
    const tabs = workoutMuscleTabs(workout.exercises);
    const tab = muscleTab !== 'all' && tabs.includes(muscleTab) ? muscleTab : 'all';
    return workout.exercises
      .filter((exercise) => tab === 'all' || exercise.muscleGroup === tab)
      .map((exercise) => exercise.id);
  }, [workout, muscleTab]);
  const drag = useDragReorder(dragKeys, (ordered) => void handleReorderRef.current(ordered));

  // Weight/reps change handlers come from useSetInputDrafts, already stable (functional
  // updates only, so they never need fresh state). Completion/removal read the latest
  // workout and handler through refs below, so they can stay stable too. A stable
  // reference is what lets SetRow's memo skip the other rows while the user types into one.
  const workoutRef = useRef(workout);
  workoutRef.current = workout;
  const removeSetsRef = useRef(handleRemoveSets);
  removeSetsRef.current = handleRemoveSets;
  const setInputsRef = useRef(setInputs);
  setInputsRef.current = setInputs;
  // A set swiped away has already waited with Undo (the card's, setRemovals.ts) -- Undo is how a
  // slip is taken back, so nothing asks first. Resolves the ids removed.
  const removeSet = useCallback(async (setId: string): Promise<string[]> => {
    const current = workoutRef.current;
    if (!current) return [];
    for (const exercise of current.exercises) {
      if (!exercise.sets.some((candidate) => candidate.id === setId)) continue;
      // A unilateral set's two sides together, and a working set with the drop sets under it.
      const rows = setsRemovedWith(exercise.sets, setId);
      return (await removeSetsRef.current(exercise.id, rows)) ? rows.map((row) => row.id) : [];
    }
    return [];
  }, []);

  // The one-time tip on how to mark a warm-up, on the first exercise shown (WarmupHint.tsx).
  const { show: showWarmupHint, dismiss: dismissWarmupHint } = useWarmupHint();
  const warmupHint = useMemo(() => ({ onDismiss: dismissWarmupHint }), [dismissWarmupHint]);

  // Tapping a set's number marks it a warm-up (or a working set again): shown at once, saved
  // straight away, put back if the save fails. A unilateral set's two sides go together.
  const toggleWarmup = useCallback(
    (setId: string) => {
      const current = workoutRef.current;
      if (!current) return;
      // Marked once, the tip on how has done its job.
      dismissWarmupHint();
      for (const exercise of current.exercises) {
        const set = exercise.sets.find((candidate) => candidate.id === setId);
        if (!set) continue;
        const rows =
          exercise.movementType === 'unilateral'
            ? exercise.sets.filter((candidate) => candidate.setIndex === set.setIndex)
            : [set];
        const ids = new Set(rows.map((row) => row.id));
        const next = !set.isWarmup;
        const mark = (value: boolean) =>
          updateWorkout((current) => withWarmup(current, exercise.id, ids, value));
        mark(next);
        void Promise.all(rows.map((row) => updateSet(row.id, { isWarmup: next }))).catch(
          (err: unknown) => {
            mark(!next);
            setError(err instanceof Error ? err.message : 'Failed to mark the warm-up');
          },
        );
        return;
      }
    },
    [dismissWarmupHint, updateWorkout],
  );

  async function handleSelectExercise(picked: ExerciseRow) {
    if (!workout) return;
    setPickerOpen(false);
    setError(null);
    // Guided: moving on from the exercise being done, whatever's untouched is set aside.
    if (focused) await setAsideUntouched(focused);
    try {
      // A client's workout uses the client's own copy of an exercise of yours (made if needed), so
      // they can read it; theirs and built-ins are used as they are.
      let exercise = picked;
      if (clientId) {
        if (!accessToken) throw new Error('You are signed out');
        const resolved = await resolveClientExercise(accessToken, clientId, picked.id);
        exercise = { ...picked, id: resolved.exerciseId };
      }
      // Last Time loads while the exercise and its first set are created; the set starts empty.
      if (!(exercise.id in previousPerformance)) void loadPreviousPerformance(exercise.id);
      const nextOrderIndex = await fetchNextExerciseOrderIndex(workout.id);
      const workoutExerciseId = await addExerciseToWorkout(workout.id, exercise.id, nextOrderIndex);

      const isUnilateral = exercise.movementType === 'unilateral';
      const createdSets = isUnilateral
        ? await Promise.all([
            createSet(workoutExerciseId, 1, 'left'),
            createSet(workoutExerciseId, 1, 'right'),
          ])
        : [await createSet(workoutExerciseId, 1)];

      updateWorkout((current) =>
        withAddedExercise(current, exercise, {
          id: workoutExerciseId,
          orderIndex: nextOrderIndex,
          sets: createdSets,
        }),
      );
      // On a muscle tab, the new exercise's own tab, so it's never added out of sight.
      setMuscleTab((tab) => (tab === 'all' ? tab : exercise.muscleGroup));
      // Guided: the new exercise is the one being done -- the last one folding as it opens.
      if (guidedPlan) foldSmoothly(reduceMotion);
      setFocusId(workoutExerciseId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add exercise');
    }
  }

  // Cardio: added, changed and removed straight away, like sets, whenever the person likes --
  // which side of the lifting each was on is worked out at Finish.
  async function saveCardio(entry: CardioEntry | null, values: CardioValues) {
    if (!workout) return;
    const saved = entry
      ? await updateCardio(entry.id, values)
      : await addCardio(workout.id, values);
    updateWorkout((current) => withCardio(current, saved, entry !== null));
  }

  async function removeCardio(entry: CardioEntry) {
    await deleteCardio(entry.id);
    updateWorkout((current) => withoutCardio(current, entry.id));
  }

  // The live workout's first-time tutorial: once it's in, after the swipe hint above has been.
  useOfferTutorial('liveWorkout', loaded, 2400);

  if (!loading && error && !workout) {
    return (
      <Screen scroll={false} header={<AppHeader title="Workout" />}>
        <Text testID="active-workout-error" style={styles.errorText}>
          {error}
        </Text>
      </Screen>
    );
  }

  if (loading || themeLoading || !workout) {
    return <LoadingState testID="active-workout-loading" />;
  }

  // Creating a custom exercise mid-workout goes to the same full New
  // Exercise screen as the Exercise Library (machine/equipment/photo
  // included) rather than a lightweight sheet -- a full in-place swap of
  // this screen's own render, same pattern ExerciseLibraryScreen already
  // uses for its own create/edit modes.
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

  // One tab per primary muscle group trained so far, in the order they were first added; a tab
  // whose last exercise is removed goes, and All shows again.
  const muscleTabs = workoutMuscleTabs(workout.exercises);
  // With one muscle group there's nothing to filter: no tabs at all (Harbir, 2026-12-05 -- "All |
  // Shoulders" over a page of shoulders said nothing).
  const showsMuscleTabs = muscleTabs.length > 1;
  const activeTab: MuscleTab =
    showsMuscleTabs && muscleTab !== 'all' && muscleTabs.includes(muscleTab) ? muscleTab : 'all';
  const onTab = (exercise: { muscleGroup: MuscleGroup }) =>
    activeTab === 'all' || exercise.muscleGroup === activeTab;
  const shownExercises = workout.exercises
    .map((exercise, index) => ({ exercise, index }))
    .filter(({ exercise }) => onTab(exercise));
  // The warm-up tip sits on the first exercise on show (the one being done, in a guided workout).
  const hintedExerciseId = guidedPlan
    ? (focused?.id ?? null)
    : (shownExercises[0]?.exercise.id ?? null);
  const totalSets = computeTotalSets(workout.exercises);
  // One exercise's card, draggable to reorder -- every exercise in the usual live workout; the one
  // being done in a guided one.
  const exerciseCard = (exercise: WorkoutExerciseWithSets) => {
    const dragItem = drag.item(exercise.id);
    return (
      <DragRow key={exercise.id} item={dragItem}>
        <ExerciseCard
          {...progression.cardPropsFor(exercise, previousPerformance[exercise.exerciseId]?.sets)}
          exerciseId={exercise.exerciseId}
          testID={`exercise-card-${exercise.id}`}
          exerciseName={exercise.exerciseName}
          muscleGroup={exercise.muscleGroup}
          movementType={exercise.movementType}
          measurementType={measurementTypeOf(exercise)}
          photoUrl={exercise.photoUrl}
          gym={exercise.gym}
          grip={exercise.grip}
          attachment={exercise.attachment}
          loadType={exercise.loadType}
          pulleyPosition={exercise.pulleyPosition}
          pulley={exercise.pulley}
          weightUnit={weightUnit}
          previousSession={buildPreviousSessionDisplay(
            previousPerformance[exercise.exerciseId],
            weightUnit,
            measurementTypeOf(exercise),
          )}
          // Last time's sets, each beside today's matching set.
          lastTime={previousPerformance[exercise.exerciseId] ?? null}
          // Every time it was done, in a sheet over the workout -- any kind of exercise. It's your
          // own history, so a client's workout has none.
          onViewHistory={
            !clientId && previousPerformance[exercise.exerciseId]
              ? () => {
                  setHistoryFor({
                    exerciseId: exercise.exerciseId,
                    exerciseName: exercise.exerciseName,
                    measurementType: measurementTypeOf(exercise),
                  });
                  setHistoryOpen(true);
                }
              : undefined
          }
          sets={
            exercise.movementType === 'unilateral'
              ? []
              : computeCardSets(exercise.sets, setInputs, measurementTypeOf(exercise))
          }
          unilateralSets={
            exercise.movementType === 'unilateral'
              ? computeUnilateralSets(exercise.sets, setInputs, measurementTypeOf(exercise))
              : []
          }
          onChangeWeight={changeSetWeight}
          onChangeReps={changeSetReps}
          onChangeDuration={changeSetDuration}
          setTimers
          onAddSet={() => handleAddSet(exercise)}
          onAddDropSet={() => handleAddDropSet(exercise)}
          onRemoveSet={removeSet}
          onToggleWarmup={toggleWarmup}
          warmupHint={showWarmupHint && exercise.id === hintedExerciseId ? warmupHint : null}
          onRemoveExercise={() => confirmRemoveExercise(exercise)}
          reorder={dragItem ? dragHandle(dragItem) : undefined}
          accentColor={theme.accent}
          onAccentColor={theme.onAccent}
        />
      </DragRow>
    );
  };
  // Guided: the exercises before and after the one being done, folded to a row each, and what's
  // left of the plan -- on a muscle tab, just that muscle's (the one being done shows only when
  // it's that muscle's; a tap on another opens it). One list, so any of them drags.
  const folded = (exercise: WorkoutExerciseWithSets) => {
    const dragItem = drag.item(exercise.id);
    const done = focused ? exercise.orderIndex < focused.orderIndex : true;
    return (
      <DragRow key={exercise.id} item={dragItem}>
        <FoldedExerciseRow
          testID={`active-workout-${done ? 'done' : 'later'}-${exercise.id}`}
          exercise={exercise}
          onOpen={(id) => void openExercise(id)}
          reorder={dragHandle(dragItem)}
          accentColor={theme.accent}
        />
      </DragRow>
    );
  };
  const remaining = guidedPlan ? remainingPlan(guidedPlan, workout.exercises) : [];
  const remainingOnTab = remaining.filter(onTab);
  return (
    <>
      <Screen
        scroll={false}
        padded={false}
        keyboardAvoiding
        // Its widgets roll out from inside the list (below), so the list doesn't also rise.
        rollout={false}
        header={
          <View>
            {/* The slim bar (Harbir's pick): the name, the clock and the sets done -- no stats
                card, so the exercises get the room. The rep range is in each exercise's menu. */}
            <TutorialTarget id="live.bar">
              <LiveWorkoutBar
                testID="active-workout-header"
                // A client's says whose it is, with Back: the session stays open to come back to.
                name={client ? `${firstName(client.name)} · ${workout.name}` : workout.name}
                performedAt={workout.performedAt}
                active={!workout.completedAt}
                totalSets={totalSets}
                onBack={client ? () => navigation.goBack() : undefined}
              />
            </TutorialTarget>
            {/* The workout's two pages -- the tabs say it swipes, and go to either. */}
            <TutorialTarget id="live.pages" style={styles.pageTabs}>
              <LivePageTabs
                testID="active-workout-pages"
                pages={[
                  { key: 'lifting', label: 'Lifting', icon: 'list' },
                  {
                    key: 'cardio',
                    label: 'Cardio',
                    icon: 'activity',
                    count: (workout.cardio ?? []).length,
                  },
                ]}
                page={page}
                scrollX={scrollX}
                pageWidth={pageWidth}
                onSelect={goToPage}
                accentColor={theme.accent}
              />
            </TutorialTarget>
          </View>
        }
      >
        <Animated.ScrollView
          keyboardDismissMode="on-drag"
          ref={pagerRef}
          testID="active-workout-pager"
          horizontal
          pagingEnabled
          scrollEnabled={!drag.dragging}
          bounces={false}
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          scrollEventThrottle={16}
          onScroll={onPagerScroll}
          onMomentumScrollEnd={onPageSettled}
          style={styles.flex}
        >
          {/* Lifting: the muscle tabs pinned over the exercises. */}
          <View
            testID="active-workout-lifting-page"
            style={{ width: pageWidth }}
            accessibilityElementsHidden={page !== LIFTING_PAGE}
            importantForAccessibility={page === LIFTING_PAGE ? 'auto' : 'no-hide-descendants'}
          >
            {showsMuscleTabs ? (
              <View style={styles.muscleTabs}>
                <FilterChips<MuscleTab>
                  testID="active-workout-muscle-tabs"
                  options={[
                    { value: 'all', label: 'All' },
                    ...muscleTabs.map((muscle) => ({
                      value: muscle,
                      label: MUSCLE_GROUP_LABELS[muscle],
                    })),
                  ]}
                  value={activeTab}
                  onChange={setMuscleTab}
                  accentColor={theme.accent}
                  onAccentColor={theme.onAccent}
                />
              </View>
            ) : null}
            <ScrollView
              keyboardDismissMode="on-drag"
              style={styles.flex}
              contentContainerStyle={styles.liveContent}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
              scrollEnabled={!drag.dragging}
            >
              <RiseInStack>
                {(error ?? planError) ? (
                  <Text testID="active-workout-error" style={styles.errorText}>
                    {error ?? planError}
                  </Text>
                ) : null}

                {workout.exercises.length === 0 && !guidedPlan ? (
                  <View style={styles.emptyWrap}>
                    <EmptyState
                      testID="active-workout-empty"
                      title="Add your first exercise to get started."
                      description="Doing cardio? Swipe left, or tap Cardio above."
                    />
                  </View>
                ) : null}

                {guidedPlan ? (
                  <>
                    {shownExercises.map(({ exercise }) =>
                      exercise.id === focused?.id ? (
                        <TutorialTarget key={exercise.id} id="live.exercise">
                          {exerciseCard(exercise)}
                        </TutorialTarget>
                      ) : (
                        folded(exercise)
                      ),
                    )}
                    {remainingOnTab.length > 0 ? (
                      <UpNextCard
                        testID="active-workout-up-next"
                        remaining={remainingOnTab}
                        onStart={(planned) => void startPlanned(planned)}
                        busy={startingNext}
                        accentColor={theme.accent}
                      />
                    ) : remaining.length === 0 ? (
                      <PlanDone testID="active-workout-plan-done" />
                    ) : null}
                  </>
                ) : (
                  // The first exercise is what the tutorial's logging steps point at.
                  shownExercises.map(({ exercise }, index) =>
                    index === 0 ? (
                      <TutorialTarget key={exercise.id} id="live.exercise">
                        {exerciseCard(exercise)}
                      </TutorialTarget>
                    ) : (
                      exerciseCard(exercise)
                    ),
                  )
                )}

                <View style={styles.endActions}>
                  <TutorialTarget id="live.add">
                    <AddExerciseButton
                      testID="active-workout-add-exercise"
                      onPress={() => setPickerOpen(true)}
                    />
                  </TutorialTarget>
                  <CreateCustomExerciseButton
                    testID="active-workout-create-custom"
                    onPress={() => setCustomExerciseOpen(true)}
                  />
                  <TextButton
                    testID="cancel-workout"
                    label={cancelling ? 'Cancelling…' : 'Cancel Workout'}
                    destructive
                    onPress={confirmCancel}
                    disabled={cancelling || completing}
                  />
                </View>
              </RiseInStack>
            </ScrollView>
          </View>

          {/* Cardio: each activity with its last time, and + Add Cardio. */}
          <View
            testID="active-workout-cardio-page"
            style={{ width: pageWidth }}
            accessibilityElementsHidden={page !== CARDIO_PAGE}
            importantForAccessibility={page === CARDIO_PAGE ? 'auto' : 'no-hide-descendants'}
          >
            <ScrollView
              keyboardDismissMode="on-drag"
              style={styles.flex}
              contentContainerStyle={styles.content}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              <LiveCardioPage
                testID="active-workout-cardio"
                entries={workout.cardio ?? []}
                recent={recentCardio}
                onAdd={() => setCardioSheet({ entry: null })}
                onEdit={(entry) => setCardioSheet({ entry })}
                onRepeat={(done) => setCardioSheet({ entry: null, initial: done })}
                accentColor={theme.accent}
              />
            </ScrollView>
          </View>
        </Animated.ScrollView>

        {/* A group is only started before a workout begins (New Workout > Start a Group), never
            from one already going. */}
        <View style={[styles.footer, footerInset]}>
          <TutorialTarget id="live.finish">
            <PrimaryButton
              testID="complete-workout"
              label={completing ? 'Completing…' : 'Finish Workout'}
              onPress={confirmComplete}
              disabled={completing || cancelling}
              accentColor={theme.accent}
              onAccentColor={theme.onAccent}
            />
          </TutorialTarget>
        </View>
      </Screen>

      <ExercisePickerModal
        previous={{
          state: previousExercises,
          addedGroups: workout.exercises.map((ex) => ex.muscleGroup),
          weightUnit,
          sessionName: workout.name,
        }}
        visible={pickerOpen}
        onClose={() => setPickerOpen(false)}
        onSelect={handleSelectExercise}
        userId={userId}
        alreadyAddedIds={workout.exercises.map((ex) => ex.exerciseId)}
        onCreateCustom={() => {
          setPickerOpen(false);
          setCustomExerciseOpen(true);
        }}
        accentColor={theme.accent}
        onAccentColor={theme.onAccent}
      />

      <LiveProgressionSheets
        progression={progression}
        accentColor={theme.accent}
        onAccentColor={theme.onAccent}
      />

      <CardioSheet
        testID="active-workout-cardio-sheet"
        visible={cardioSheet !== null}
        entry={cardioSheet?.entry ?? null}
        initial={cardioSheet?.initial ?? null}
        recent={recentCardio}
        accentColor={theme.accent}
        onAccentColor={theme.onAccent}
        onSave={(values) => saveCardio(cardioSheet?.entry ?? null, values)}
        onRemove={
          cardioSheet?.entry ? () => removeCardio(cardioSheet.entry as CardioEntry) : undefined
        }
        onClose={() => setCardioSheet(null)}
      />

      {historyFor ? (
        <ExerciseRecordsSheets
          testID="active-workout-history"
          exerciseId={historyFor.exerciseId}
          exerciseName={historyFor.exerciseName}
          measurementType={historyFor.measurementType}
          open={historyOpen ? 'history' : null}
          onClose={() => setHistoryOpen(false)}
        />
      ) : null}
    </>
  );
}
