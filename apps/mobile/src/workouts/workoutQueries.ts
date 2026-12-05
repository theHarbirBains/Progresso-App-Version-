import { fetchCardioFor, type CardioEntry } from '../cardio/cardioQueries';
import { fetchAllRows, fetchAllRowsForIds } from '../lib/fetchAllRows';
import { alreadySaved } from '../lib/idempotency';
import { supabase } from '../lib/supabase';
import { MACHINE_COLUMNS, machineDetailsOf } from '../exercises/machineDetails';
import type { LoadType, Pulley, PulleyPosition } from '../exercises/machineLoad';
import type { LoggingStyle, MeasurementType, MovementType } from '../exercises/movementTypes';
import type { MuscleGroup } from '../exercises/muscleGroups';

/** Mirrors the database's public.set_side enum ('none' | 'left' | 'right') -- see setCompletion.ts / the unilateral-exercises migrations for why 'none' rather than a nullable column. Exposed to the app as `null` for a bilateral set, matching every other "not applicable" field in this file. */
export type SetSide = 'left' | 'right' | null;

function fromDbSide(dbSide: 'none' | 'left' | 'right'): SetSide {
  return dbSide === 'none' ? null : dbSide;
}

/** A set row's columns, as every read here selects them. */
const SET_COLUMNS =
  'id, set_index, side, weight_kg, reps, duration_seconds, completed_at, is_warmup, is_drop';

function toSetRecord(row: {
  id: string;
  set_index: number;
  side: 'none' | 'left' | 'right';
  weight_kg: string | number | null;
  reps: number | null;
  duration_seconds?: number | null;
  completed_at: string | null;
  is_warmup?: boolean | null;
  is_drop?: boolean | null;
}): SetRecord {
  return {
    id: row.id,
    setIndex: row.set_index,
    side: fromDbSide(row.side),
    weightKg: row.weight_kg === null ? null : Number(row.weight_kg),
    reps: row.reps,
    durationSeconds: row.duration_seconds ?? null,
    completedAt: row.completed_at,
    // Only a warm-up says so; a working set (nearly all of them) leaves it out.
    ...(row.is_warmup === true ? { isWarmup: true } : {}),
    // Likewise a drop set.
    ...(row.is_drop === true ? { isDrop: true } : {}),
  };
}

// Direct-to-Supabase reads and writes for workout logging, per the approved
// Phase 3 architecture: ownership is fully enforced by existing RLS policies
// and the existing BEFORE INSERT/UPDATE triggers that re-derive user_id from
// the real parent row, so there's no business logic left for a backend layer
// to usefully centralize here (unlike usernames/exercise names, which needed
// friendly duplicate-name translation).

export interface WorkoutSummary {
  id: string;
  name: string;
  performedAt: string;
  completedAt: string | null;
  workoutSplitDayId: string | null;
  /**
   * With cardio, its total time in minutes -- the strength training and the cardio together
   * (cardio/workoutTime.ts), where it's been read; absent otherwise, when its time is start to
   * finish.
   */
  totalMinutes?: number | null;
}

export interface SetRecord {
  id: string;
  setIndex: number;
  /** Null until the set is actually logged -- a set is created blank
   * (weight/reps unknown) the moment "Add Set" is tapped, and filled in
   * afterward. */
  weightKg: number | null;
  reps: number | null;
  /** A timed exercise's set: how long it lasted, in seconds. Null (or absent) for every other set. */
  durationSeconds?: number | null;
  /** Null means "planned but not yet performed" -- the same nullable-
   * timestamp convention workouts.completed_at already uses. */
  completedAt: string | null;
  /**
   * A warm-up set (`sets.is_warmup`): shown with its workout, marked W, but counted toward
   * nothing -- no record, top set, volume, set count or progression cue (loggedSets and
   * completedSetsOnly leave it out). Absent means a working set.
   */
  isWarmup?: boolean;
  /**
   * A drop set (`sets.is_drop`): part of the working set before it in the exercise's order --
   * the weight dropped and the set carried on. Its volume counts (completedSetsOnly keeps it),
   * but it's never a set of its own in a count, a record, a top set or a progression cue
   * (loggedSets leaves it out). Absent means it isn't one.
   */
  isDrop?: boolean;
  /** null for a bilateral exercise's set (the overwhelming majority). For a
   * unilateral exercise, a logical set is two SetRecords sharing the same
   * setIndex -- one 'left', one 'right' -- each with its own independent
   * weightKg/reps/completedAt. Weight is always per side; never summed. */
  side: SetSide;
}

// Defined in setCompletion.ts (no supabase import) rather than here, so
// purely client-side consumers can use it without pulling in
// supabase/AsyncStorage under Jest. Re-exported for every other existing
// import site.
export { completedSetsOnly, type CompletedSetRecord } from './setCompletion';

export interface WorkoutExerciseWithSets {
  id: string;
  exerciseId: string;
  exerciseName: string;
  /** The exercise's machine photo (exercises.photo_url), or null when it has none. */
  photoUrl: string | null;
  /** Its gym, handle, loading and pulley, when it has them: with the photo, which machine it is. */
  gym?: string | null;
  grip?: string | null;
  attachment?: string | null;
  loadType?: LoadType | null;
  pulleyPosition?: PulleyPosition | null;
  pulley?: Pulley | null;
  muscleGroup: MuscleGroup;
  movementType: MovementType;
  loggingStyle: LoggingStyle | null;
  /** What this exercise was logged as -- its snapshot, fixed when it was added to the
   * workout. Absent means weight and reps (see measurementTypeOf). */
  measurementType?: MeasurementType;
  orderIndex: number;
  sets: SetRecord[];
}

export interface WorkoutDetail extends WorkoutSummary {
  exercises: WorkoutExerciseWithSets[];
  /** Its cardio, in the order added (absent: none). Never sets or exercises of its own. */
  cardio?: CardioEntry[];
  /** When its strength part ended, for cardio after it (cardio/workoutTime.ts). */
  strengthEndedAt?: string | null;
  /** The group workout it was part of, if any -- everyone's workouts in it can be read. */
  groupId?: string | null;
}

const ACTIVE_WORKOUT_CONFLICT_CONSTRAINT = 'workouts_one_live_per_user';

// Exported so other modules deriving from the same row shape (e.g. the
// Workouts tab's month-range fetch/enrichment) share one mapping instead of
// a second copy.
export function toWorkoutSummary(row: {
  id: string;
  name: string;
  performed_at: string;
  completed_at: string | null;
  workout_split_day_id: string | null;
}): WorkoutSummary {
  return {
    id: row.id,
    name: row.name,
    performedAt: row.performed_at,
    completedAt: row.completed_at,
    workoutSplitDayId: row.workout_split_day_id,
  };
}

export async function fetchActiveWorkout(userId: string): Promise<WorkoutSummary | null> {
  const { data, error } = await supabase
    .from('workouts')
    .select('id, name, performed_at, completed_at, workout_split_day_id')
    .eq('user_id', userId)
    .is('completed_at', null)
    .is('deleted_at', null)
    .is('group_id', null)
    .is('logged_by', null)
    .maybeSingle();

  if (error) throw new Error(error.message);
  return data ? toWorkoutSummary(data) : null;
}

export interface FetchWorkoutHistoryResult {
  rows: WorkoutSummary[];
  hasMore: boolean;
}

export async function fetchWorkoutHistory(
  userId: string,
  page: number,
  pageSize: number,
  /**
   * Only workouts with at least one exercise (not removed) whose own muscle group this is --
   * Workout History's muscle filter (Harbir's call, 2026-12-03). An exercise's own group only,
   * never one it also works, as every muscle filter in the app.
   */
  muscleGroup: MuscleGroup | null = null,
): Promise<FetchWorkoutHistoryResult> {
  const from = page * pageSize;
  const to = from + pageSize - 1;

  let query = supabase
    .from('workouts')
    .select(
      muscleGroup
        ? 'id, name, performed_at, completed_at, workout_split_day_id, workout_exercises!inner(id, exercises!inner(muscle_group))'
        : 'id, name, performed_at, completed_at, workout_split_day_id',
    )
    .eq('user_id', userId)
    .not('completed_at', 'is', null)
    .is('deleted_at', null);
  if (muscleGroup) {
    // The inner joins keep only the workouts that have such an exercise -- each workout once.
    query = query
      .is('workout_exercises.deleted_at', null)
      .eq('workout_exercises.exercises.muscle_group', muscleGroup);
  }
  const { data, error } = await query.order('performed_at', { ascending: false }).range(from, to);

  if (error) throw new Error(error.message);
  // The select differs with the filter, which the typed parser can't follow: either way each row
  // has the workout's own columns (the filter's embedded exercises are only there to filter).
  const rows = ((data ?? []) as unknown as Parameters<typeof toWorkoutSummary>[0][]).map(
    toWorkoutSummary,
  );
  return { rows, hasMore: rows.length === pageSize };
}

/**
 * Every completed workout performed within the given local calendar month --
 * for the Workouts tab's calendar + monthly summary, which need the whole
 * month at once rather than a page at a time. `month` is 1-indexed (matching
 * calendar convention, not Date's own 0-indexed month).
 */
export async function fetchWorkoutsForMonth(
  userId: string,
  year: number,
  month: number,
): Promise<WorkoutSummary[]> {
  // Local-time month boundaries (not Date.UTC) so a workout logged late at
  // night still lands in the calendar cell the user actually sees it under.
  const startOfMonth = new Date(year, month - 1, 1).toISOString();
  const startOfNextMonth = new Date(year, month, 1).toISOString();

  const { data, error } = await supabase
    .from('workouts')
    .select('id, name, performed_at, completed_at, workout_split_day_id')
    .eq('user_id', userId)
    .not('completed_at', 'is', null)
    .is('deleted_at', null)
    .gte('performed_at', startOfMonth)
    .lt('performed_at', startOfNextMonth)
    .order('performed_at', { ascending: false });

  if (error) throw new Error(error.message);
  return (data ?? []).map(toWorkoutSummary);
}

export async function fetchWorkoutDetail(workoutId: string): Promise<WorkoutDetail> {
  const { data: workout, error: workoutError } = await supabase
    .from('workouts')
    .select(
      'id, name, performed_at, completed_at, workout_split_day_id, group_id, strength_ended_at',
    )
    .eq('id', workoutId)
    .is('deleted_at', null)
    .single();
  if (workoutError) throw new Error(workoutError.message);
  // Its cardio is read alongside its exercises (a failure surfaces where it's awaited, below).
  const cardio = fetchCardioFor([workoutId]);
  cardio.catch(() => undefined);

  const { data: workoutExercises, error: weError } = await supabase
    .from('workout_exercises')
    .select(
      `id, exercise_id, order_index, measurement_type, exercises(name, muscle_group, movement_type, logging_style, ${MACHINE_COLUMNS})`,
    )
    .eq('workout_id', workoutId)
    .is('deleted_at', null)
    .order('order_index', { ascending: true });
  if (weError) throw new Error(weError.message);

  const workoutExerciseIds = (workoutExercises ?? []).map((we) => we.id);
  let setsByWorkoutExercise = new Map<string, SetRecord[]>();
  if (workoutExerciseIds.length > 0) {
    const { data: sets, error: setsError } = await supabase
      .from('sets')
      .select(
        'id, workout_exercise_id, set_index, side, weight_kg, reps, duration_seconds, completed_at, is_warmup, is_drop',
      )
      .in('workout_exercise_id', workoutExerciseIds)
      .is('deleted_at', null)
      .order('set_index', { ascending: true });
    if (setsError) throw new Error(setsError.message);

    setsByWorkoutExercise = new Map();
    for (const s of sets ?? []) {
      const list = setsByWorkoutExercise.get(s.workout_exercise_id) ?? [];
      list.push(toSetRecord(s));
      setsByWorkoutExercise.set(s.workout_exercise_id, list);
    }
  }

  const exercises: WorkoutExerciseWithSets[] = (workoutExercises ?? []).map((we) => {
    // Supabase's generated types aren't wired up in this project, so the
    // embedded relation comes back loosely typed; narrow it defensively.
    const embedded = we.exercises as unknown as {
      name: string;
      muscle_group: MuscleGroup;
      movement_type: MovementType;
      logging_style: LoggingStyle | null;
      photo_url: string | null;
      gym: string | null;
      grip: string | null;
      attachment: string | null;
      load_type: LoadType | null;
      pulley: Pulley | null;
    } | null;
    return {
      id: we.id,
      exerciseId: we.exercise_id,
      exerciseName: embedded?.name ?? '',
      ...machineDetailsOf(embedded),
      muscleGroup: embedded?.muscle_group ?? 'other',
      movementType: embedded?.movement_type ?? 'bilateral',
      loggingStyle: embedded?.logging_style ?? null,
      measurementType: (we.measurement_type as MeasurementType | null) ?? 'weight_reps',
      orderIndex: we.order_index,
      sets: setsByWorkoutExercise.get(we.id) ?? [],
    };
  });

  return {
    ...toWorkoutSummary(workout),
    exercises,
    groupId: workout.group_id ?? null,
    cardio: (await cardio).get(workoutId) ?? [],
    strengthEndedAt: workout.strength_ended_at ?? null,
  };
}

export type CreateWorkoutResult =
  | { type: 'created'; workout: WorkoutSummary }
  | { type: 'conflict'; existingWorkout: WorkoutSummary };

/**
 * Attempts to start a new workout. If the user already has an active one
 * (the one-active-workout-per-user constraint), this resolves to a
 * `'conflict'` result carrying that existing workout rather than throwing --
 * the caller is expected to offer to resume it instead of surfacing a raw
 * database error.
 */
export async function createWorkout(
  userId: string,
  name: string,
  workoutSplitDayId?: string,
): Promise<CreateWorkoutResult> {
  const insertPayload: Record<string, unknown> = { user_id: userId, name };
  if (workoutSplitDayId !== undefined) {
    insertPayload.workout_split_day_id = workoutSplitDayId;
  }

  const { data, error } = await supabase
    .from('workouts')
    .insert(insertPayload)
    .select('id, name, performed_at, completed_at, workout_split_day_id')
    .single();

  if (!error) {
    return { type: 'created', workout: toWorkoutSummary(data) };
  }

  if (error.code === '23505' && error.message.includes(ACTIVE_WORKOUT_CONFLICT_CONSTRAINT)) {
    const existing = await fetchActiveWorkout(userId);
    if (existing) {
      return { type: 'conflict', existingWorkout: existing };
    }
  }

  throw new Error(error.message);
}

/**
 * Logs a workout that already happened -- created and completed in the same
 * insert, with an explicit past `performedAt`, for LogPastWorkoutScreen's
 * "no live tracking, no in-progress state" flow. Since completed_at is
 * already set, this can never collide with the one-active-workout-per-user
 * constraint (a partial index that only applies while completed_at is
 * null -- see workouts_one_active_per_session) -- unlike createWorkout, there's
 * no conflict case to handle here. The PR/1RM trigger chain reads whatever
 * performed_at ends up in this row, so a backdated set still recomputes
 * correctly against the real historical order of things.
 *
 * Logged as one of the split's days (`workoutSplitDayId`, Harbir's call, 2026-12-02), it counts
 * as doing that day exactly as a started one does: the next day is worked out from the latest
 * workout by date (fetchLastWorkoutSplitDayId), so it moves the split on only when it's the
 * newest.
 *
 * `completedAt` defaults to `performedAt` (the same instant) when omitted,
 * which is how every existing duration readout (`computeDurationMinutes`,
 * `computeCompletedDurationMinutes`) already shows "--" for a manually
 * logged workout rather than a fabricated duration -- see
 * LogPastWorkoutScreen's own optional Duration field, which computes a real
 * `completedAt` (`performedAt` + the entered duration) only when the user
 * actually enters one.
 */
export async function createLoggedWorkout(
  userId: string,
  name: string,
  performedAt: string,
  completedAt: string = performedAt,
  workoutSplitDayId: string | null = null,
  /** Its idempotency key (lib/idempotency.ts): the workout's id, the same on a retry. */
  id?: string,
): Promise<WorkoutSummary> {
  const { data, error } = await supabase
    .from('workouts')
    .insert({
      ...(id ? { id } : {}),
      user_id: userId,
      name,
      performed_at: performedAt,
      completed_at: completedAt,
      ...(workoutSplitDayId ? { workout_split_day_id: workoutSplitDayId } : {}),
    })
    .select('id, name, performed_at, completed_at, workout_split_day_id')
    .single();

  // Sent before and landed: that workout, never a second.
  if (error && id && alreadySaved(error)) {
    const saved = await supabase
      .from('workouts')
      .select('id, name, performed_at, completed_at, workout_split_day_id')
      .eq('id', id)
      .single();
    if (saved.error) throw new Error(saved.error.message);
    return toWorkoutSummary(saved.data);
  }
  if (error) throw new Error(error.message);
  return toWorkoutSummary(data);
}

/**
 * Renames a workout, moves it to a different date, and/or changes its
 * duration -- see EditWorkoutScreen, which always recomputes `completedAt`
 * fresh from the (possibly edited) date plus the (possibly edited) duration
 * together, so moving the date alone never silently skews a duration that
 * was set independently. Safe to call on a completed workout: the
 * workouts_recompute_prs trigger (supabase/migrations/20260823100008_pr_infrastructure.sql)
 * fires on performed_at changing and re-derives every PR/1RM touched by this
 * workout's sets, so correctness here is entirely the database's job, not
 * this function's.
 */
/**
 * Cancels a workout by soft-deleting it. It is never logged afterwards, and the PR
 * triggers re-derive any records its sets held.
 */
export async function deleteWorkout(workoutId: string): Promise<void> {
  const { error } = await supabase
    .from('workouts')
    .update({ deleted_at: new Date().toISOString() })
    .eq('id', workoutId)
    .is('deleted_at', null);
  if (error) throw new Error(error.message);
}

export async function updateWorkout(
  workoutId: string,
  updates: { name?: string; performedAt?: string; completedAt?: string },
): Promise<void> {
  const payload: Record<string, unknown> = {};
  if (updates.name !== undefined) payload.name = updates.name;
  if (updates.performedAt !== undefined) payload.performed_at = updates.performedAt;
  if (updates.completedAt !== undefined) payload.completed_at = updates.completedAt;
  const { error } = await supabase
    .from('workouts')
    .update(payload)
    .eq('id', workoutId)
    .is('deleted_at', null);
  if (error) throw new Error(error.message);
}

/**
 * Tags an open workout with a day of a split, resolving the day as saved: the database keeps only
 * a day of the workout's owner's own splits (trg_check_workout_split_day_owner), so anything else
 * comes back null. A trainer starting a client's split day uses it, under their RLS.
 */
export async function setWorkoutSplitDay(workoutId: string, dayId: string): Promise<string | null> {
  const { data, error } = await supabase
    .from('workouts')
    .update({ workout_split_day_id: dayId })
    .eq('id', workoutId)
    .is('deleted_at', null)
    .select('workout_split_day_id')
    .maybeSingle();
  if (error) throw new Error(error.message);
  return (data as { workout_split_day_id: string | null } | null)?.workout_split_day_id ?? null;
}

/**
 * Finishes an open workout. Idempotent: the update only applies while the
 * workout is still open and not cancelled, so a second Finish (a double tap,
 * or the same workout finished on another device) never re-stamps the
 * timestamp. Resolves to whether this call was the one that finished it.
 *
 * `completedAt` defaults to now (the live Finish button). Recovery passes the
 * last completed set's time instead, so a forgotten workout's duration reflects
 * when it actually ended rather than when the user finally got back to the app.
 */
export async function completeWorkout(workoutId: string, completedAt?: string): Promise<boolean> {
  const { data, error } = await supabase
    .from('workouts')
    .update({ completed_at: completedAt ?? new Date().toISOString() })
    .eq('id', workoutId)
    .is('completed_at', null)
    .is('deleted_at', null)
    .select('id');
  if (error) throw new Error(error.message);
  return (data ?? []).length > 0;
}

/**
 * Cancels an in-progress workout -- the same soft-delete convention already
 * used for sets/exercises (deleted_at, never a hard delete). Since this
 * never sets completed_at, a cancelled workout is automatically invisible
 * to every existing history/PR/next-workout query (all of which already
 * filter on deleted_at is null, and next-workout progression additionally
 * requires completed_at is not null) -- cancelling never advances split
 * progression or leaves stray data behind.
 */
export async function cancelWorkout(workoutId: string): Promise<void> {
  const { error } = await supabase
    .from('workouts')
    .update({ deleted_at: new Date().toISOString() })
    .eq('id', workoutId);
  if (error) throw new Error(error.message);
}

/**
 * The order index for the next exercise added to this workout. Looks at every
 * workout_exercises row this workout has ever had -- including removed ones, which stay
 * as soft-deleted rows -- never just the currently visible exercises. workout_exercises'
 * (workout_id, order_index) unique constraint applies to those rows too, so computing
 * this from only the visible exercises can try to reuse a slot a removed exercise still
 * holds, and the add would fail with no visible cause. This never reuses a slot.
 */
export async function fetchNextExerciseOrderIndex(workoutId: string): Promise<number> {
  const { data, error } = await supabase
    .from('workout_exercises')
    .select('order_index')
    .eq('workout_id', workoutId)
    .order('order_index', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return ((data as { order_index: number } | null)?.order_index ?? 0) + 1;
}

export async function addExerciseToWorkout(
  workoutId: string,
  exerciseId: string,
  orderIndex: number,
  /** Its idempotency key (lib/idempotency.ts): the same on a retry. */
  id?: string,
): Promise<string> {
  const { data, error } = await supabase
    .from('workout_exercises')
    .insert({
      ...(id ? { id } : {}),
      workout_id: workoutId,
      exercise_id: exerciseId,
      order_index: orderIndex,
    })
    .select('id')
    .single();
  // Sent before and landed: it's there already.
  if (error && id && alreadySaved(error)) return id;
  if (error) throw new Error(error.message);
  return data.id;
}

export async function removeExerciseFromWorkout(workoutExerciseId: string): Promise<void> {
  const { error } = await supabase
    .from('workout_exercises')
    .update({ deleted_at: new Date().toISOString() })
    .eq('id', workoutExerciseId);
  if (error) throw new Error(error.message);
}

export interface ReorderItem {
  id: string;
  workoutId: string;
  exerciseId: string;
  orderIndex: number;
}

/**
 * Reorders exercises within a workout via a single bulk upsert -- one
 * PostgREST request, one transaction -- so the deferred
 * (workout_id, order_index) uniqueness constraint is only checked at commit,
 * after every row's new position has been applied. Verified against a real
 * database in supabase/tests/run.mjs before this was written.
 */
export async function reorderExercises(items: ReorderItem[]): Promise<void> {
  const { error } = await supabase.from('workout_exercises').upsert(
    items.map((item) => ({
      id: item.id,
      workout_id: item.workoutId,
      exercise_id: item.exerciseId,
      order_index: item.orderIndex,
    })),
  );
  if (error) throw new Error(error.message);
}

/**
 * Creates a blank, incomplete set -- weight/reps/completed_at all start
 * null. This is the only way sets are created now: "Add Set" always adds
 * exactly one blank row immediately, which the user then fills in and
 * marks complete via updateSet.
 *
 * `side` is omitted (defaults to 'none' in the database) for a bilateral
 * exercise. For a unilateral exercise, the caller (ActiveWorkoutScreen)
 * creates one logical set by calling this twice with the same setIndex --
 * once with side 'left', once 'right' -- rather than combining both sides
 * into a single row.
 */
export async function createSet(
  workoutExerciseId: string,
  setIndex: number,
  side?: 'left' | 'right',
  options: { isDrop?: boolean } = {},
): Promise<SetRecord> {
  const { data, error } = await supabase
    .from('sets')
    .insert({
      workout_exercise_id: workoutExerciseId,
      set_index: setIndex,
      ...(side ? { side } : {}),
      ...(options.isDrop ? { is_drop: true } : {}),
    })
    .select(SET_COLUMNS)
    .single();
  if (error) throw new Error(error.message);
  return toSetRecord(data);
}

/**
 * Saves sets that already happened -- a past workout's, typed in -- in one write, each with its
 * figures and completed at `completedAt`. The same rows a blank createSet and then an updateSet
 * would leave: the PR and record triggers fire on the insert as they do on an update, as they do
 * for a trainer's logged workout (trainer_log_workout).
 */
export async function createCompletedSets(
  workoutExerciseId: string,
  sets: {
    setIndex: number;
    side: 'left' | 'right' | null;
    weightKg: number | null;
    reps: number | null;
    durationSeconds: number | null;
    isWarmup?: boolean;
    isDrop?: boolean;
  }[],
  completedAt: string,
  /** Each set's idempotency key, in order: the same on a retry. */
  ids?: string[],
): Promise<void> {
  if (sets.length === 0) return;
  const { error } = await supabase.from('sets').insert(
    sets.map((set, index) => ({
      ...(ids?.[index] ? { id: ids[index] } : {}),
      workout_exercise_id: workoutExerciseId,
      set_index: set.setIndex,
      side: set.side ?? 'none',
      weight_kg: set.weightKg,
      reps: set.reps,
      duration_seconds: set.durationSeconds,
      completed_at: completedAt,
      is_warmup: set.isWarmup === true,
      is_drop: set.isDrop === true,
    })),
  );
  // Sent before and landed -- one statement, so all of them: they're there already.
  if (error && ids && alreadySaved(error)) return;
  if (error) throw new Error(error.message);
}

/**
 * Puts sets at new places in their exercise's order (`setIndex`), all in one go -- a drop set
 * slotted in under the set it drops from moves the sets after it down one. Through move_sets
 * (20261207100000_drop_sets.sql), which moves every set out of the way first so no two ever share
 * a slot on the way, and moves nothing if any can't be.
 */
export async function moveSets(moves: { id: string; setIndex: number }[]): Promise<void> {
  if (moves.length === 0) return;
  const { error } = await supabase.rpc('move_sets', { p_moves: moves });
  if (error) throw new Error(error.message);
}

/**
 * What a set holds, by what its exercise measures: weight and reps, reps only (weight
 * null), or a duration (weight and reps null). Omitted fields are left as they are.
 */
export async function updateSet(
  setId: string,
  updates: {
    weightKg?: number | null;
    reps?: number | null;
    durationSeconds?: number | null;
    completedAt?: string | null;
    isWarmup?: boolean;
    isDrop?: boolean;
  },
): Promise<SetRecord> {
  const payload: Record<string, unknown> = {};
  if (updates.isWarmup !== undefined) payload.is_warmup = updates.isWarmup;
  if (updates.isDrop !== undefined) payload.is_drop = updates.isDrop;
  if (updates.weightKg !== undefined) payload.weight_kg = updates.weightKg;
  if (updates.reps !== undefined) payload.reps = updates.reps;
  if (updates.durationSeconds !== undefined) payload.duration_seconds = updates.durationSeconds;
  if (updates.completedAt !== undefined) payload.completed_at = updates.completedAt;

  const { data, error } = await supabase
    .from('sets')
    .update(payload)
    .eq('id', setId)
    .select(SET_COLUMNS)
    .single();
  if (error) throw new Error(error.message);
  return toSetRecord(data);
}

export async function deleteSet(setId: string): Promise<void> {
  const { error } = await supabase
    .from('sets')
    .update({ deleted_at: new Date().toISOString() })
    .eq('id', setId);
  if (error) throw new Error(error.message);
}

/** One time an exercise was done: its workout, when, what its sets recorded and the sets. */
export interface ExerciseLog {
  workoutId: string;
  workoutExerciseId: string;
  performedAt: string;
  /** What its sets recorded then (snapshotted with the exercise, so it never changes). */
  measurementType: MeasurementType;
  /** Its completed sets in order -- warm-ups and drops marked, for the rules to leave out. */
  sets: SetRecord[];
}

/**
 * Every time the person did this exercise in a finished workout, oldest first, with its completed
 * sets -- of every kind (weight and reps, reps alone, or a time), unlike fetchExerciseSetHistory's
 * weighted sets. The Exercise Guide's PRs and Logs (their own rows under RLS). Paged, so years of
 * it are read whole.
 */
export async function fetchExerciseLogs(
  userId: string,
  exerciseId: string,
): Promise<ExerciseLog[]> {
  type Candidate = {
    id: string;
    workout_id: string;
    measurement_type: MeasurementType;
    workouts: {
      performed_at: string;
      completed_at: string | null;
      deleted_at: string | null;
    } | null;
  };
  const candidates = await fetchAllRows<Candidate>((from, to) =>
    supabase
      .from('workout_exercises')
      .select(
        'id, workout_id, measurement_type, workouts(performed_at, completed_at, deleted_at)',
        {
          count: 'exact',
        },
      )
      .eq('exercise_id', exerciseId)
      .eq('user_id', userId)
      .is('deleted_at', null)
      .order('id')
      .range(from, to),
  );
  const done = candidates.filter(
    (c) => c.workouts && c.workouts.deleted_at === null && c.workouts.completed_at !== null,
  );
  if (done.length === 0) return [];
  type SetRow = Parameters<typeof toSetRecord>[0] & { workout_exercise_id: string };
  const rows = await fetchAllRowsForIds<SetRow>(
    done.map((c) => c.id),
    (ids, from, to) =>
      supabase
        .from('sets')
        .select(`${SET_COLUMNS}, workout_exercise_id`, { count: 'exact' })
        .in('workout_exercise_id', ids)
        .is('deleted_at', null)
        .not('completed_at', 'is', null)
        .order('id')
        .range(from, to),
  );
  const setsOf = new Map<string, SetRecord[]>();
  for (const row of rows) {
    setsOf.set(row.workout_exercise_id, [
      ...(setsOf.get(row.workout_exercise_id) ?? []),
      toSetRecord(row),
    ]);
  }
  return done
    .map((c) => ({
      workoutId: c.workout_id,
      workoutExerciseId: c.id,
      performedAt: c.workouts!.performed_at,
      measurementType: c.measurement_type,
      sets: (setsOf.get(c.id) ?? []).sort((a, b) => a.setIndex - b.setIndex),
    }))
    .filter((log) => log.sets.length > 0)
    .sort((a, b) => new Date(a.performedAt).getTime() - new Date(b.performedAt).getTime());
}

/**
 * The most recent past occurrence of this exercise that has any completed sets
 * (excluding the workout currently being logged, where there is one -- Log a Past Workout's has
 * no row yet), with those sets -- the Phase 3 foundation for
 * "previous performance". Deliberately raw sets only, never rep_prs/
 * one_rep_maxes: those tables already exist and are already correctly
 * maintained, but surfacing them is explicitly deferred to the Phase 4 PR
 * engine work.
 */
export async function fetchPreviousPerformance(
  userId: string,
  exerciseId: string,
  excludeWorkoutId: string | null,
  /** Only sessions before this instant -- a past workout's Last Time is the one before it. */
  options: { before?: string } = {},
): Promise<{ performedAt: string; sets: SetRecord[] } | null> {
  let query = supabase
    .from('workout_exercises')
    .select(
      options.before
        ? 'id, workout_id, workouts!inner(performed_at, deleted_at)'
        : 'id, workout_id, workouts(performed_at, deleted_at)',
    )
    .eq('exercise_id', exerciseId)
    .eq('user_id', userId)
    .is('deleted_at', null);
  if (excludeWorkoutId) query = query.neq('workout_id', excludeWorkoutId);
  if (options.before) query = query.lt('workouts.performed_at', options.before);
  const { data: candidates, error: candidatesError } = await query
    .order('created_at', { ascending: false })
    .limit(50);
  if (candidatesError) throw new Error(candidatesError.message);

  type Candidate = {
    id: string;
    workout_id: string;
    workouts: { performed_at: string; deleted_at: string | null } | null;
  };
  const qualifying = ((candidates ?? []) as unknown as Candidate[]).filter(
    (c) => c.workouts && c.workouts.deleted_at === null,
  );
  if (qualifying.length === 0) return null;

  qualifying.sort(
    (a, b) =>
      new Date(b.workouts!.performed_at).getTime() - new Date(a.workouts!.performed_at).getTime(),
  );

  // The candidates' sets in one read (at most 50 ids, so one short request).
  const { data: sets, error: setsError } = await supabase
    .from('sets')
    .select(`workout_exercise_id, ${SET_COLUMNS}`)
    .in(
      'workout_exercise_id',
      qualifying.map((c) => c.id),
    )
    .is('deleted_at', null)
    // "Previous performance" only ever means real, logged history -- never
    // a set that was left blank/incomplete in that past workout, nor a warm-up or a drop set.
    .not('completed_at', 'is', null)
    .eq('is_warmup', false)
    .eq('is_drop', false)
    .order('set_index', { ascending: true });
  if (setsError) throw new Error(setsError.message);

  // The newest session that has a completed set. One where the exercise was added
  // but skipped is passed over, so "last time" reaches back to when it was done.
  const setsByWorkoutExercise = new Map<string, NonNullable<typeof sets>>();
  for (const set of sets ?? []) {
    const list = setsByWorkoutExercise.get(set.workout_exercise_id) ?? [];
    list.push(set);
    setsByWorkoutExercise.set(set.workout_exercise_id, list);
  }
  const mostRecent = qualifying.find((c) => setsByWorkoutExercise.has(c.id));
  if (!mostRecent) return null;

  return {
    performedAt: mostRecent.workouts!.performed_at,
    sets: setsByWorkoutExercise.get(mostRecent.id)!.map(toSetRecord),
  };
}
