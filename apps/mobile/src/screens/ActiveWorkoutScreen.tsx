import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Animated,
  ScrollView,
  useWindowDimensions,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollViewInstance,
} from 'react-native';
import { Card } from '../design/Card';
import { Text } from '../design/Text';
import { useAuth } from '../auth/AuthProvider';
import { AppHeader } from '../design/AppHeader';
import { rememberLiveWorkout } from '../feed/liveWorkoutMemory';
import { refreshNextWorkout } from '../widgets/nextWorkoutRefresh';
import { showNextWorkoutWidget } from '../widgets/widgetUpdates';
import { endWorkoutActivities, showWorkoutActivity } from '../widgets/workoutActivity';
import { PrimaryButton, TextButton } from '../design/Button';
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
import { LivePageTabs } from '../workouts/LivePageTabs';
import { measurementTypeOf } from '../exercises/movementTypes';
import type { RootStackScreenProps } from '../navigation/types';
import { useAllTimeStats } from '../progress/AllTimeStatsProvider';
import { useProgressTheme } from '../progress/useProgressTheme';
import { AddExerciseButton } from '../workouts/AddExerciseButton';
import { CreateCustomExerciseButton } from '../workouts/CreateCustomExerciseButton';
import { ExerciseCard } from '../workouts/ExerciseCard';
import { ExercisePickerModal } from '../workouts/ExercisePickerModal';
import { usePreviousExercises } from '../workouts/usePreviousExercises';
import { useWarmupHint } from '../workouts/WarmupHint';
import { FoldedExercises, PlanDone, UpNextCard } from '../workouts/GuidedWorkoutParts';
import { forgetGuided, isGuided, plannedSetsFor, remainingPlan } from '../workouts/guidedWorkout';
import { fetchDayPlan, type PlannedExercise } from '../workouts/splitPlanQueries';
import {
  LiveProgressionSheets,
  RepRangeRow,
  useLiveProgression,
} from '../workouts/useLiveProgression';
import {
  buildPreviousSessionDisplay,
  computeCardSets,
  computeUnilateralSets,
  draftFromSet,
  groupUnilateralSets,
  hasDraftInput,
  isValidDraft,
  type SetInputDraft,
} from '../workouts/setInputDrafts';
import { dropSetSlot, rowsRemovedWith, setLabels, type DropSetRow } from '../workouts/dropSets';
import { reassignOrder } from '../workouts/exerciseOrder';
import { dragHandle, useDragReorder } from '../workouts/useDragReorder';
import {
  addExerciseToWorkout,
  fetchNextExerciseOrderIndex,
  cancelWorkout,
  completeWorkout,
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
  clearLiveWorkoutDraft,
  loadLiveWorkoutDraft,
  mergeLiveWorkoutDrafts,
  pendingDraftsFor,
  saveLiveWorkoutDraft,
} from '../workouts/liveWorkoutDraft';
import { clearSetTimers, discardSetTimer, openSetTimers } from '../workouts/setTimers';
import { useSetAutosave, type LiveSet } from '../workouts/useSetAutosave';
import { useSetInputDrafts } from '../workouts/useSetInputDrafts';
import { computeTotalSets } from '../workouts/workoutSummary';
import { WorkoutStats } from '../workouts/WorkoutStats';
import { ExerciseFormScreen } from './ExerciseFormScreen';
import { useLiveFooterInset } from '../workouts/useLiveFooterInset';
import { liveWorkoutStyles as styles } from './liveWorkoutStyles';

type Props = RootStackScreenProps<'ActiveWorkout'>;

// The live workout's two pages, swiped between: the lifting, and the cardio.
const LIFTING_PAGE = 0;
const CARDIO_PAGE = 1;
// The first live workout on a phone nudges toward the Cardio page and back, once.
const SWIPE_HINT_KEY = '@progresso/liveCardioSwipeHint';
const SWIPE_HINT_DISTANCE = 72;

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
  const { workoutId, planned } = route.params;
  const footerInset = useLiveFooterInset();
  const { user } = useAuth();
  const userId = user?.id ?? '';
  const { theme, weightUnit, themeLoading, activeWorkoutSplitId } = useProgressTheme();
  const { refetch: refetchAllTimeStats } = useAllTimeStats();

  const [workout, setWorkout] = useState<WorkoutDetail | null>(null);
  // The muscle tab chosen along the top: every exercise, or one primary muscle group's.
  const [muscleTab, setMuscleTab] = useState<MuscleTab>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // Progressive overload: the person's rep range, each exercise's own, their records and the
  // suggestions (workouts/useLiveProgression.tsx, shared with a group session's own tab).
  const progression = useLiveProgression({ userId, weightUnit, onError: setError });
  // Starting a planned day says here if not all of its plan made it into the workout. Kept apart
  // from `error`, which loading clears.
  const planError = route.params.planError ?? null;
  const [completing, setCompleting] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  // The cardio sheet: open on an activity to change, or on none to add one -- from scratch, or
  // from a recent one's figures (the Cardio page's Do It Again).
  const [cardioSheet, setCardioSheet] = useState<{
    entry: CardioEntry | null;
    initial?: CardioValues | null;
  } | null>(null);
  // The last time each activity was done, offered first when cardio is added and shown on the
  // Cardio page as Last Time -- read once as it opens.
  const recentCardio = useRecentCardio(workoutId);
  // The page in view -- Lifting or Cardio -- and the pages' sideways scroll, which the tabs'
  // underline follows.
  const { width: pageWidth } = useWindowDimensions();
  const reduceMotion = useReduceMotionPreference();
  const [page, setPage] = useState(LIFTING_PAGE);
  const pagerRef = useRef<ScrollViewInstance>(null);
  const scrollX = useRef(new Animated.Value(0)).current;
  const onPagerScroll = useMemo(
    () =>
      Animated.event([{ nativeEvent: { contentOffset: { x: scrollX } } }], {
        useNativeDriver: true,
      }),
    [scrollX],
  );
  // Add Exercise's previous exercises: read as the workout opens, with its split day's muscles.
  const previousExercises = usePreviousExercises(
    userId,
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
    onSaved: (saved) =>
      setWorkout((prev) =>
        prev
          ? {
              ...prev,
              exercises: prev.exercises.map((exercise) =>
                exercise.sets.some((set) => set.id === saved.id)
                  ? {
                      ...exercise,
                      sets: exercise.sets.map((set) => (set.id === saved.id ? saved : set)),
                    }
                  : exercise,
              ),
            }
          : prev,
      ),
    remove: async (setIds) => {
      await Promise.all(setIds.map((setId) => deleteSet(setId)));
      const gone = new Set(setIds);
      setWorkout((prev) =>
        prev
          ? {
              ...prev,
              exercises: prev.exercises.map((exercise) => ({
                ...exercise,
                sets: exercise.sets.filter((set) => !gone.has(set.id)),
              })),
            }
          : prev,
      );
      dropSetInputs(...setIds);
      for (const setId of setIds) discardSetTimer(setId);
    },
    onTimersStopped: (drafts) => setSetInputs((prev) => ({ ...prev, ...drafts })),
    onError: setError,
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
  const [previousPerformance, setPreviousPerformance] = useState<
    Record<string, { performedAt: string; sets: SetRecord[] }>
  >({});

  async function loadPreviousPerformance(exerciseId: string) {
    if (!userId) return null;
    try {
      const previous = await fetchPreviousPerformance(userId, exerciseId, workoutId);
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
          navigation.replace('WorkoutDetail', { workoutId });
          return;
        }
        setWorkout(detail);
        // Feed shows this workout going the moment it's opened, not "start your next workout"
        // until its own check comes back (feed/liveWorkoutMemory.ts).
        rememberLiveWorkout(userId, {
          id: detail.id,
          name: detail.name,
          performedAt: detail.performedAt,
          completedAt: null,
          workoutSplitDayId: detail.workoutSplitDayId,
        });
        // On the Lock Screen and the Next Workout widget while it's going.
        const liveUrl = `progresso://workouts/${detail.id}/live`;
        void showWorkoutActivity(
          `workout:${detail.id}`,
          { title: detail.name, kind: 'Your workout', startedAt: Date.parse(detail.performedAt) },
          liveUrl,
        );
        void showNextWorkoutWidget(
          {
            title: detail.name,
            kind: 'Your workout',
            startedAt: detail.performedAt,
            url: liveUrl,
          },
          null,
        );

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
        const uniqueExerciseIds = Array.from(new Set(detail.exercises.map((ex) => ex.exerciseId)));
        const previousEntries = await Promise.all(
          uniqueExerciseIds.map(async (exerciseId) => {
            try {
              const previous = await fetchPreviousPerformance(userId, exerciseId, workoutId);
              return [exerciseId, previous] as const;
            } catch {
              return [exerciseId, null] as const;
            }
          }),
        );
        if (!cancelled) {
          const nextPreviousPerformance: Record<
            string,
            { performedAt: string; sets: SetRecord[] }
          > = {};
          for (const [exerciseId, previous] of previousEntries) {
            if (previous && previous.sets.length > 0)
              nextPreviousPerformance[exerciseId] = previous;
          }
          setPreviousPerformance(nextPreviousPerformance);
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
    // setSetInputs is useSetInputDrafts' own useState setter and navigation is the screen's own
    // (both stable for the life of the screen); listed for the linter, not because they change.
  }, [workoutId, planned, themeLoading, weightUnit, userId, setSetInputs, navigation]);

  function updateExerciseSets(
    exerciseId: string,
    updater: (exercise: WorkoutExerciseWithSets) => WorkoutExerciseWithSets,
  ) {
    setWorkout((prev) =>
      prev
        ? {
            ...prev,
            exercises: prev.exercises.map((ex) => (ex.id === exerciseId ? updater(ex) : ex)),
          }
        : prev,
    );
  }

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
        updateExerciseSets(exercise.id, (ex) => ({ ...ex, sets: [...ex.sets, left, right] }));
        return;
      }
      const created = await createSet(exercise.id, nextIndex);
      updateExerciseSets(exercise.id, (ex) => ({ ...ex, sets: [...ex.sets, created] }));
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
    const filled = (set: SetRecord) =>
      set.completedAt !== null || isValidDraft(setInputsRef.current[set.id], type);
    const rows: DropSetRow[] = unilateral
      ? groupUnilateralSets(exercise.sets).map(({ setIndex, left, right }) => ({
          setIndex,
          ids: [left.id, right.id],
          isWarmup: left.isWarmup,
          isDrop: left.isDrop,
          filled: filled(left) && filled(right),
        }))
      : [...exercise.sets]
          .sort((a, b) => a.setIndex - b.setIndex)
          .map((set) => ({
            setIndex: set.setIndex,
            ids: [set.id],
            isWarmup: set.isWarmup,
            isDrop: set.isDrop,
            filled: filled(set),
          }));
    const slot = dropSetSlot(rows);
    if (!slot) return;
    try {
      await moveSets(slot.moves);
      const created = unilateral
        ? await Promise.all([
            createSet(exercise.id, slot.setIndex, 'left', { isDrop: true }),
            createSet(exercise.id, slot.setIndex, 'right', { isDrop: true }),
          ])
        : [await createSet(exercise.id, slot.setIndex, undefined, { isDrop: true })];
      const moved = new Map(slot.moves.map((move) => [move.id, move.setIndex]));
      updateExerciseSets(exercise.id, (ex) => ({
        ...ex,
        sets: [
          ...ex.sets.map((set) =>
            moved.has(set.id) ? { ...set, setIndex: moved.get(set.id)! } : set,
          ),
          ...created,
        ].sort((a, b) => a.setIndex - b.setIndex),
      }));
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
      const gone = new Set(untouched.map((set) => set.id));
      updateExerciseSets(exercise.id, (ex) => ({
        ...ex,
        sets: ex.sets.filter((set) => !gone.has(set.id)),
      }));
      dropSetInputs(...gone);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to tidy the sets left blank');
    }
  }

  /** Opens another exercise in a guided workout, setting aside what was left untouched. */
  async function openExercise(exerciseId: string) {
    if (focused && focused.id !== exerciseId) await setAsideUntouched(focused);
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
      setWorkout((prev) =>
        prev ? { ...prev, exercises: prev.exercises.filter((ex) => ex.id !== exerciseId) } : prev,
      );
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
   * working set's drop sets with it.
   */
  async function handleRemoveSets(exerciseId: string, rows: SetRecord[]) {
    setError(null);
    try {
      await Promise.all(rows.map((row) => deleteSet(row.id)));
      const gone = new Set(rows.map((row) => row.id));
      updateExerciseSets(exerciseId, (ex) => ({
        ...ex,
        sets: ex.sets.filter((s) => !gone.has(s.id)),
      }));
      dropSetInputs(...gone);
      for (const id of gone) discardSetTimer(id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to remove set');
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
      setWorkout((prev) =>
        prev
          ? {
              ...prev,
              exercises: prev.exercises
                .map((exercise) =>
                  orderIndexes.has(exercise.id)
                    ? { ...exercise, orderIndex: orderIndexes.get(exercise.id)! }
                    : exercise,
                )
                .sort((a, b) => a.orderIndex - b.orderIndex),
            }
          : prev,
      );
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

  // Drag to reorder: the exercises shown, in order -- never a guided split day's, whose plan sets
  // the order. Held, every card shrinks to its row; the page stops scrolling while one's dragged.
  const dragKeys = useMemo(() => {
    if (!workout || guidedPlan) return [];
    const tabs = workoutMuscleTabs(workout.exercises);
    const tab = muscleTab !== 'all' && tabs.includes(muscleTab) ? muscleTab : 'all';
    return workout.exercises
      .filter((exercise) => tab === 'all' || exercise.muscleGroup === tab)
      .map((exercise) => exercise.id);
  }, [workout, guidedPlan, muscleTab]);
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
  const removeSet = useCallback((setId: string) => {
    const current = workoutRef.current;
    if (!current) return;
    for (const exercise of current.exercises) {
      const set = exercise.sets.find((candidate) => candidate.id === setId);
      if (set) {
        // The exercise's sets in order, a unilateral set's two sides together -- one unit, same
        // as completion above.
        const logical = Array.from(new Set(exercise.sets.map((row) => row.setIndex)))
          .sort((a, b) => a - b)
          .map((setIndex) => exercise.sets.filter((row) => row.setIndex === setIndex));
        const position = logical.findIndex((group) => group.some((row) => row.id === setId));
        // A working set goes with the drop sets under it: they're part of it.
        const groups = rowsRemovedWith(
          logical.map((group) => ({ rows: group, isDrop: group[0].isDrop })),
          position,
        );
        const rows = groups.flatMap((group) => group.rows);
        const remove = () => void removeSetsRef.current(exercise.id, rows);
        // A set with nothing in it goes straight away; one with numbers in it, or ticked, is
        // asked about first, so a stray tap never loses a logged set.
        const hasData = rows.some(
          (row) => row.completedAt !== null || hasDraftInput(setInputsRef.current[row.id]),
        );
        if (!hasData) {
          remove();
          return;
        }
        const label = setLabels(logical.map((group) => ({ isDrop: group[0].isDrop })))[position];
        const workingSets = logical.filter((group) => !group[0].isDrop).length;
        const lastOne = !label.drop && workingSets === 1;
        const withDrops = groups.length > 1;
        Alert.alert(
          label.drop
            ? `Remove this drop set?`
            : withDrops
              ? `Remove set ${label.number} and its drop sets?`
              : `Remove set ${label.number}?`,
          lastOne
            ? `It's the only set of ${exercise.exerciseName}. The exercise stays in your workout, so you can add a set again.`
            : `What you entered for ${withDrops ? 'them' : 'it'} is removed from this workout.`,
          [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Remove Set', style: 'destructive', onPress: remove },
          ],
        );
        return;
      }
    }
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
          setWorkout((prev) =>
            prev
              ? {
                  ...prev,
                  exercises: prev.exercises.map((ex) =>
                    ex.id === exercise.id
                      ? {
                          ...ex,
                          sets: ex.sets.map((s) => (ids.has(s.id) ? { ...s, isWarmup: value } : s)),
                        }
                      : ex,
                  ),
                }
              : prev,
          );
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
    [dismissWarmupHint],
  );

  async function handleSelectExercise(exercise: ExerciseRow) {
    if (!workout) return;
    setPickerOpen(false);
    setError(null);
    // Guided: moving on from the exercise being done, whatever's untouched is set aside.
    if (focused) await setAsideUntouched(focused);
    // Last Time loads while the exercise and its first set are created; the set starts empty.
    if (!(exercise.id in previousPerformance)) void loadPreviousPerformance(exercise.id);
    try {
      const nextOrderIndex = await fetchNextExerciseOrderIndex(workout.id);
      const workoutExerciseId = await addExerciseToWorkout(workout.id, exercise.id, nextOrderIndex);

      const isUnilateral = exercise.movementType === 'unilateral';
      const createdSets = isUnilateral
        ? await Promise.all([
            createSet(workoutExerciseId, 1, 'left'),
            createSet(workoutExerciseId, 1, 'right'),
          ])
        : [await createSet(workoutExerciseId, 1)];

      setWorkout((prev) =>
        prev
          ? {
              ...prev,
              exercises: [
                ...prev.exercises,
                {
                  id: workoutExerciseId,
                  exerciseId: exercise.id,
                  exerciseName: exercise.name,
                  photoUrl: exercise.photoUrl,
                  gym: exercise.gym ?? null,
                  grip: exercise.grip ?? null,
                  attachment: exercise.attachment ?? null,
                  muscleGroup: exercise.muscleGroup,
                  movementType: exercise.movementType,
                  loggingStyle: exercise.loggingStyle,
                  measurementType: exercise.measurementType,
                  orderIndex: nextOrderIndex,
                  sets: createdSets,
                },
              ],
            }
          : prev,
      );
      // On a muscle tab, the new exercise's own tab, so it's never added out of sight.
      setMuscleTab((tab) => (tab === 'all' ? tab : exercise.muscleGroup));
      // Guided: the new exercise is the one being done.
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
    setWorkout((prev) =>
      prev
        ? {
            ...prev,
            cardio: entry
              ? (prev.cardio ?? []).map((c) => (c.id === saved.id ? saved : c))
              : [...(prev.cardio ?? []), saved],
          }
        : prev,
    );
  }

  async function removeCardio(entry: CardioEntry) {
    await deleteCardio(entry.id);
    setWorkout((prev) =>
      prev ? { ...prev, cardio: (prev.cardio ?? []).filter((c) => c.id !== entry.id) } : prev,
    );
  }

  function goToPage(index: number) {
    setPage(index);
    pagerRef.current?.scrollTo({ x: index * pageWidth, animated: !reduceMotion });
  }

  function onPageSettled(event: NativeSyntheticEvent<NativeScrollEvent>) {
    if (pageWidth > 0) setPage(Math.round(event.nativeEvent.contentOffset.x / pageWidth));
  }

  // The first time a live workout is seen on this phone, the lifting slides toward the Cardio
  // page and back: a hint that it's a swipe away. Once only, and never under Reduce Motion.
  const loaded = workout !== null && !loading;
  useEffect(() => {
    if (!loaded || reduceMotion) return undefined;
    let cancelled = false;
    const timers: ReturnType<typeof setTimeout>[] = [];
    void (async () => {
      try {
        if (await AsyncStorage.getItem(SWIPE_HINT_KEY)) return;
        await AsyncStorage.setItem(SWIPE_HINT_KEY, '1');
      } catch {
        return;
      }
      if (cancelled) return;
      timers.push(
        setTimeout(() => {
          if (cancelled) return;
          pagerRef.current?.scrollTo({ x: SWIPE_HINT_DISTANCE, animated: true });
          timers.push(
            setTimeout(() => {
              if (!cancelled) pagerRef.current?.scrollTo({ x: 0, animated: true });
            }, 420),
          );
        }, 900),
      );
    })();
    return () => {
      cancelled = true;
      timers.forEach(clearTimeout);
    };
  }, [loaded, reduceMotion]);

  // Finish asks first, as a group's and a trainer's session do: a tap meant for something else
  // never ends the workout. Nothing about cardio -- it's added whenever the person likes.
  function confirmComplete() {
    if (!workout || completing) return;
    Alert.alert('Finish Workout?', 'Are you sure you want to finish this workout?', [
      { text: 'Keep Going', style: 'cancel' },
      { text: 'Finish Workout', onPress: () => void handleComplete() },
    ]);
  }

  async function handleComplete() {
    if (!workout || completing) return;
    setError(null);
    setCompleting(true);
    try {
      // Timers stopped, sets left empty asked about, and everything on the screen saved first.
      if (!(await autosave.readyToFinish())) {
        setCompleting(false);
        return;
      }
      // A workout with nothing finished in it is never saved -- it would only be an empty card in
      // history and in friends' feeds. Discarding it is offered instead.
      const saved = await fetchWorkoutDetail(workout.id);
      const finishedSets = saved.exercises.reduce(
        (count, exercise) => count + exercise.sets.filter((set) => set.completedAt).length,
        0,
      );
      const savedCardio = saved.cardio ?? [];
      // Cardio alone is a workout too.
      if (finishedSets === 0 && savedCardio.length === 0) {
        setCompleting(false);
        Alert.alert(
          'Nothing logged yet',
          "This workout has no finished sets or cardio, so there's nothing to save. Discard it?",
          [
            { text: 'Keep Going', style: 'cancel' },
            { text: 'Discard Workout', style: 'destructive', onPress: () => void performCancel() },
          ],
        );
        return;
      }
      await completeWorkout(workout.id);
      void forgetGuided(workout.id);
      void clearLiveWorkoutDraft(workout.id);
      void clearSetTimers(workout.id);
      rememberLiveWorkout(userId, null);
      void endWorkoutActivities();
      void refreshNextWorkout(userId, activeWorkoutSplitId);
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
          { name: 'ShareWorkout', params: { workoutId: workout.id, justFinished: true } },
        ],
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to complete workout');
      setCompleting(false);
    }
  }

  async function performCancel() {
    if (!workout || cancelling) return;
    setError(null);
    setCancelling(true);
    try {
      // Soft-delete only -- never sets completed_at, so this workout never
      // enters history, never advances split progression, and never
      // affects PR/1RM data. See cancelWorkout's own comment.
      await cancelWorkout(workout.id);
      void forgetGuided(workout.id);
      void clearLiveWorkoutDraft(workout.id);
      void clearSetTimers(workout.id);
      rememberLiveWorkout(userId, null);
      void endWorkoutActivities();
      void refreshNextWorkout(userId, activeWorkoutSplitId);
      navigation.reset({ index: 0, routes: [{ name: 'Feed' }] });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to cancel workout');
      setCancelling(false);
    }
  }

  function handleCancelWorkout() {
    if (!workout || cancelling) return;
    Alert.alert(
      'Cancel Workout',
      'This discards the current workout and everything logged in it. This cannot be undone.',
      [
        { text: 'Keep Going', style: 'cancel' },
        { text: 'Cancel Workout', style: 'destructive', onPress: performCancel },
      ],
    );
  }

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

  const muscleGroupsLabel = Array.from(
    new Set(workout.exercises.map((ex) => MUSCLE_GROUP_LABELS[ex.muscleGroup])),
  ).join(', ');
  // One tab per primary muscle group trained so far, in the order they were first added; a tab
  // whose last exercise is removed goes, and All shows again.
  const muscleTabs = workoutMuscleTabs(workout.exercises);
  const activeTab: MuscleTab =
    muscleTab !== 'all' && muscleTabs.includes(muscleTab) ? muscleTab : 'all';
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
  // One exercise's card -- every exercise in the usual live workout, each draggable to reorder; the
  // one being done in a guided one (no moving it there: the plan sets the order).
  const exerciseCard = (exercise: WorkoutExerciseWithSets) => {
    const dragItem = guidedPlan ? null : drag.item(exercise.id);
    return (
      <Animated.View
        key={exercise.id}
        ref={dragItem?.ref}
        onLayout={dragItem?.onLayout}
        style={dragItem?.style}
      >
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
          // Exercise progress charts weights; a bodyweight or timed exercise has none to show.
          onViewHistory={
            previousPerformance[exercise.exerciseId] &&
            measurementTypeOf(exercise) === 'weight_reps'
              ? () =>
                  navigation.navigate('ProgressExerciseDetail', {
                    exerciseId: exercise.exerciseId,
                    exerciseName: exercise.exerciseName,
                  })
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
      </Animated.View>
    );
  };
  // Guided: the exercises done before and after the one being done, and what's left of the plan
  // -- on a muscle tab, just that muscle's (the one being done shows only when it's that muscle's;
  // a tap on another opens it).
  const before = focused
    ? workout.exercises.filter((ex) => ex.orderIndex < focused.orderIndex && onTab(ex))
    : [];
  const after = focused
    ? workout.exercises.filter((ex) => ex.orderIndex > focused.orderIndex && onTab(ex))
    : [];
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
            <AppHeader
              testID="active-workout-header"
              title={workout.name}
              subtitle={muscleGroupsLabel || undefined}
            />
            <View style={styles.heroWrap}>
              <Card testID="active-workout-hero">
                <WorkoutStats
                  testID="active-workout-summary"
                  performedAt={workout.performedAt}
                  active={!workout.completedAt}
                  totalSets={totalSets}
                  totalExercises={workout.exercises.length}
                />
                {/* The person's one rep range, for every exercise without its own. */}
                <RepRangeRow
                  testID="active-workout-rep-range"
                  progression={progression}
                  exercises={workout.exercises}
                  accentColor={theme.accent}
                />
              </Card>
            </View>
            {/* The workout's two pages -- the tabs say it swipes, and go to either. */}
            <View style={styles.pageTabs}>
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
            </View>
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
            {muscleTabs.length > 0 ? (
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
              contentContainerStyle={styles.content}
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
                    <FoldedExercises
                      testID="active-workout-done"
                      exercises={before}
                      onOpen={(id) => void openExercise(id)}
                    />
                    {focused && onTab(focused) ? exerciseCard(focused) : null}
                    <FoldedExercises
                      testID="active-workout-later"
                      exercises={after}
                      onOpen={(id) => void openExercise(id)}
                    />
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
                  shownExercises.map(({ exercise }) => exerciseCard(exercise))
                )}

                <View style={styles.endActions}>
                  <AddExerciseButton
                    testID="active-workout-add-exercise"
                    onPress={() => setPickerOpen(true)}
                  />
                  <CreateCustomExerciseButton
                    testID="active-workout-create-custom"
                    onPress={() => setCustomExerciseOpen(true)}
                  />
                  <TextButton
                    testID="cancel-workout"
                    label={cancelling ? 'Cancelling…' : 'Cancel Workout'}
                    destructive
                    onPress={handleCancelWorkout}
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
          <PrimaryButton
            testID="complete-workout"
            label={completing ? 'Completing…' : 'Finish Workout'}
            onPress={confirmComplete}
            disabled={completing || cancelling}
            accentColor={theme.accent}
            onAccentColor={theme.onAccent}
          />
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
    </>
  );
}
