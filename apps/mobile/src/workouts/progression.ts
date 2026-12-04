import type { MeasurementType, MovementType } from '../exercises/movementTypes';
import type { TrainingComfort } from '../lib/api';
import { bestLoggedSet, loggedSets } from './setValues';
import { beatsBestTopSet, NO_BEST_TOP_SET, withSets, type PRFigures } from './topSetPRs';
import { topLoggedSet } from './topSetRule';
import type { SetRecord } from './workoutQueries';

// Progressive overload, worked out from sets already logged. Nothing here stores anything or
// changes a weight: it only says what to aim for.
//
// Everyone has their own rep range (Settings > Workout Preferences), and any exercise can have
// its own instead (exerciseSettingsQueries.ts): an exercise's own range wins over theirs.
// **Only ever go up once the top set goes past the range** (Harbir's rule, 2026-12-04): the
// session's heaviest working set (at that weight, the most reps; for a unilateral exercise both
// sides') with more reps than the top of the range. Reaching the top isn't past it, and no other
// set counts: not a lighter one, a warm-up or a drop. Here the top set is the heaviest, not the
// top-set rule's (topLoggedSet, the heaviest within the range first) -- his call, the same day:
// 110 x 13 after 100 x 10 says to go up.
// - Next time an exercise is done, last session's top set, once past the range, says to go up
//   (never by how much) -- or, for a bodyweight exercise, to make it harder (more reps, the
//   weighted version). Otherwise nothing is said. A timed exercise has no range, so it's never
//   told.
// - In the workout itself, once today's top set goes past the range, it says so.
// Falling short is never called a bad set, and the app never suggests going lighter.
//
// Not a PR, a Top Set or a 1RM: those keep their own definitions and records.

export interface RepRange {
  min: number;
  max: number;
}

/** The range onboarding starts someone on: 8-12 while still learning, 5-10 once experienced. */
export function defaultRepRange(comfort: TrainingComfort | null): RepRange {
  return comfort === 'plans_and_progresses' || comfort === 'follows_method'
    ? { min: 5, max: 10 }
    : { min: 8, max: 12 };
}

/** "8–12", or "5" for a range of one number. */
export function formatRepRange(range: RepRange): string {
  return range.min === range.max ? String(range.min) : `${range.min}–${range.max}`;
}

/** The range an exercise is judged against: its own when it has one, otherwise the person's. */
export function effectiveRepRange(personal: RepRange, exerciseRange: RepRange | null): RepRange {
  return exerciseRange ?? personal;
}

/** A session's top set for what the exercise measures: the heaviest, the most reps, the longest. */
interface TopSet {
  weightKg: number | null;
  reps: number | null;
  durationSeconds: number | null;
}

/**
 * The set progression judges: the heaviest working set, and at that weight the most reps (the
 * first logged on a tie); the most reps at bodyweight, the longest when timed. Warm-ups, drops
 * and sets not done never count. Null when nothing was logged.
 */
function heaviestSet(sets: SetRecord[], type: MeasurementType): SetRecord | null {
  if (type !== 'weight_reps') return bestLoggedSet(sets, type);
  let best: SetRecord | null = null;
  for (const set of loggedSets(sets, type)) {
    const weight = set.weightKg ?? 0;
    const bestWeight = best?.weightKg ?? 0;
    if (
      !best ||
      weight > bestWeight ||
      (weight === bestWeight && (set.reps ?? 0) > (best.reps ?? 0))
    ) {
      best = set;
    }
  }
  return best;
}

/**
 * The session's top set (heaviestSet), or for a unilateral exercise each side's. Null when
 * nothing was logged (or only one side was).
 */
function topSetsOf(
  sets: SetRecord[],
  type: MeasurementType,
  movementType: MovementType,
): SetRecord[] | null {
  if (movementType !== 'unilateral') {
    const top = heaviestSet(sets, type);
    return top ? [top] : null;
  }
  const left = heaviestSet(
    sets.filter((set) => set.side === 'left'),
    type,
  );
  const right = heaviestSet(
    sets.filter((set) => set.side === 'right'),
    type,
  );
  return left && right ? [left, right] : null;
}

/**
 * The top set, or for a unilateral exercise each side's top set taken together: the heavier of
 * the two weights, and the lower of the two reps or times, so the range is only passed once both
 * sides pass it. Null when nothing was logged (or only one side was).
 */
export function topSetOf(
  sets: SetRecord[],
  type: MeasurementType,
  movementType: MovementType,
): TopSet | null {
  const tops = topSetsOf(sets, type, movementType);
  return tops ? bothSides(tops) : null;
}

function bothSides(tops: SetRecord[]): TopSet {
  const lowest = (values: (number | null | undefined)[]) =>
    values.some((value) => value == null) ? null : Math.min(...(values as number[]));
  return {
    weightKg: tops.some((set) => set.weightKg == null)
      ? null
      : Math.max(...tops.map((set) => set.weightKg as number)),
    reps: lowest(tops.map((set) => set.reps)),
    durationSeconds: lowest(tops.map((set) => set.durationSeconds)),
  };
}

/** Whether a top set went past the range -- more reps than its top: the one time to go up. */
function pastTheRange(top: TopSet, range: RepRange): boolean {
  return top.reps != null && top.reps > range.max;
}

interface CueInput {
  measurementType: MeasurementType;
  movementType: MovementType;
  range: RepRange;
  unit: 'kg' | 'lb';
  /** The weighted version of this exercise in the person's library ("Weighted Pull-Up"), if any. */
  weightedVariant?: string | null;
}

/**
 * Next time, on last session's top set, once it went past the range: one short line to go up --
 * "Hit 13! Go up in weight today." (never a weight to go to: how much heavier is the person's to
 * choose) -- or, for a bodyweight exercise, to make it harder. Keyed by the top set's place in
 * that session (1 for its first set; a unilateral exercise's first side), as Last Time's Sets
 * numbers them. Nothing otherwise -- a top set within the range, or at its top, any other set,
 * and a timed exercise, which has no range.
 */
export function lastTimeFlags(
  input: CueInput & { lastSessionSets: SetRecord[] },
): Record<number, string> {
  const { measurementType, movementType, range, weightedVariant, lastSessionSets } = input;
  if (measurementType === 'timed') return {};
  const tops = topSetsOf(lastSessionSets, measurementType, movementType);
  if (!tops) return {};
  const top = bothSides(tops);
  if (!pastTheRange(top, range) || top.reps == null) return {};
  if (measurementType === 'weight_reps' && top.weightKg == null) return {};
  const place = Math.min(...tops.map((set) => lastSessionSets.indexOf(set))) + 1;
  if (measurementType === 'bodyweight') {
    return {
      [place]: weightedVariant
        ? `Hit ${top.reps}! Try ${weightedVariant} today.`
        : `Hit ${top.reps}! Go for ${top.reps + 1} today.`,
    };
  }
  return { [place]: `Hit ${top.reps}! Go up in weight today.` };
}

/** Said in the workout itself once today's top set goes past the range (or beats last time's time). */
export function thisSessionCue(
  input: Omit<CueInput, 'unit'> & {
    sets: SetRecord[];
    lastSessionSets?: SetRecord[];
  },
): string | null {
  const { measurementType, movementType, range, weightedVariant } = input;
  const top = topSetOf(input.sets, measurementType, movementType);
  if (!top) return null;

  if (measurementType === 'timed') {
    const last = input.lastSessionSets
      ? topSetOf(input.lastSessionSets, measurementType, movementType)
      : null;
    if (top.durationSeconds == null || last?.durationSeconds == null) return null;
    return top.durationSeconds > last.durationSeconds ? 'A new time: longer than last time.' : null;
  }

  if (!pastTheRange(top, range)) return null;
  if (measurementType === 'bodyweight') {
    return weightedVariant
      ? `Past your rep range. Next time, add reps or try ${weightedVariant}.`
      : 'Past your rep range. Next time, go for more reps.';
  }
  return 'Past your rep range. Go up in weight next time.';
}

/** An exercise's all-time best set, as the live workout shows it. */
export interface AllTimeBest {
  measurementType: MeasurementType;
  weightKg: number | null;
  reps: number | null;
  durationSeconds: number | null;
  /** When it was set; null when it's one of today's own sets. */
  achievedAt: string | null;
}

/**
 * The best this person has ever done at an exercise, from the records the database keeps and
 * today's own completed sets (which the records the app loaded don't include yet):
 * - weight and reps: the heaviest set within their rep range (more reps breaking a tie) -- the
 *   rep range is the default, so it isn't named. With nothing in the range yet, the heaviest
 *   set at any rep count;
 * - bodyweight: the most reps; timed: the longest time.
 * A set of today's beats the record only by being better, never by tying it. Null when there's
 * nothing logged yet.
 */
export function allTimeBest(input: {
  measurementType: MeasurementType;
  range: RepRange;
  /** This exercise's rep-count PRs. */
  repPRs: { reps: number; bestWeightKg: number; achievedAt: string; sourceSetId: string }[];
  /** This exercise's most-reps or longest-time record, when it has one. */
  record: { value: number; achievedAt: string; sourceSetId: string } | null;
  /** This workout's own sets of the exercise; only completed ones count. */
  todaySets: SetRecord[];
}): AllTimeBest | null {
  const { measurementType, range } = input;
  const today = loggedSets(input.todaySets, measurementType);
  const todayIds = new Set(today.map((set) => set.id));
  const when = (achievedAt: string, setId: string) => (todayIds.has(setId) ? null : achievedAt);

  if (measurementType !== 'weight_reps') {
    const value = (set: SetRecord) =>
      (measurementType === 'bodyweight' ? set.reps : set.durationSeconds) ?? 0;
    let best: { value: number; achievedAt: string | null } | null = input.record
      ? {
          value: input.record.value,
          achievedAt: when(input.record.achievedAt, input.record.sourceSetId),
        }
      : null;
    for (const set of today) {
      if (!best || value(set) > best.value) best = { value: value(set), achievedAt: null };
    }
    if (!best) return null;
    return {
      measurementType,
      weightKg: null,
      reps: measurementType === 'bodyweight' ? best.value : null,
      durationSeconds: measurementType === 'timed' ? best.value : null,
      achievedAt: best.achievedAt,
    };
  }

  // The records first, so one of today's sets only wins by being better.
  const candidates = [
    ...input.repPRs.map((pr) => ({
      weightKg: pr.bestWeightKg,
      reps: pr.reps,
      achievedAt: when(pr.achievedAt, pr.sourceSetId),
    })),
    ...today.map((set) => ({
      weightKg: set.weightKg ?? 0,
      reps: set.reps ?? 0,
      achievedAt: null,
    })),
  ];
  const inRange = candidates.filter((c) => c.reps >= range.min && c.reps <= range.max);
  let best: (typeof candidates)[number] | null = null;
  for (const candidate of inRange.length > 0 ? inRange : candidates) {
    if (
      !best ||
      candidate.weightKg > best.weightKg ||
      (candidate.weightKg === best.weightKg && candidate.reps > best.reps)
    ) {
      best = candidate;
    }
  }
  return best
    ? {
        measurementType,
        weightKg: best.weightKg,
        reps: best.reps,
        durationSeconds: null,
        achievedAt: best.achievedAt,
      }
    : null;
}

/** A record mark on a set: a PR (a top set beating every one before it), or a true 1 Rep Max. */
export type RecordMark = 'PR' | '1RM';

/**
 * Which of today's sets are records as they're logged -- what Workout Detail marks once the
 * workout is saved (the database keeps the records; this reads the ones kept before today
 * against today's own completed working sets, the same way):
 * - "PR" (Harbir's call, 2026-12-03 -- topSetPRs.ts): today's top set (topLoggedSet, in the rep
 *   range for it) when it beats the best top set from before today -- for weight and reps worked
 *   out from the heaviest kept at each rep count (rep_prs), for bodyweight and timed the most reps
 *   or longest kept. Never a first time, never a tie.
 * - "1RM" (weight and reps -- a true 1 Rep Max): today's heaviest single (the first, on a tie)
 *   when it beats the heaviest single kept before today, or there's none. A set both is "1RM".
 * Warm-ups and drops are never records. A record kept from one of today's own sets (read back
 * after it saved) doesn't count as before today.
 */
export function liveRecordMarks(input: {
  measurementType: MeasurementType;
  /** The rep range this exercise's top set is judged in. */
  range: RepRange;
  /** This exercise's rep-count PRs. */
  repPRs: { reps: number; bestWeightKg: number; sourceSetId: string }[];
  /** This exercise's most-reps or longest-time record, when it has one. */
  record: { value: number; sourceSetId: string } | null;
  /** This workout's own sets of the exercise; only completed working ones count. */
  todaySets: SetRecord[];
}): Record<string, RecordMark> {
  const type = input.measurementType;
  const today = loggedSets(input.todaySets, type);
  const todayIds = new Set(input.todaySets.map((set) => set.id));
  const marks: Record<string, RecordMark> = {};

  // The best top set kept from before today, and today's.
  const kept = input.record && !todayIds.has(input.record.sourceSetId) ? input.record : null;
  const before: PRFigures[] =
    type === 'weight_reps'
      ? input.repPRs
          .filter((pr) => !todayIds.has(pr.sourceSetId))
          .map((pr) => ({ weightKg: pr.bestWeightKg, reps: pr.reps }))
      : kept
        ? [
            type === 'bodyweight'
              ? { weightKg: null, reps: kept.value }
              : { weightKg: null, reps: null, durationSeconds: kept.value },
          ]
        : [];
  const best = withSets(NO_BEST_TOP_SET, before, type, input.range);
  const top = topLoggedSet(today, type, input.range);
  if (top && beatsBestTopSet(type, top, best, input.range)) marks[top.id] = 'PR';
  if (type !== 'weight_reps') return marks;

  let heaviestSingle: SetRecord | null = null;
  for (const set of today) {
    if (set.reps !== 1) continue;
    if (!heaviestSingle || (set.weightKg ?? 0) > (heaviestSingle.weightKg ?? 0)) {
      heaviestSingle = set;
    }
  }
  if (heaviestSingle) {
    const singleBefore = input.repPRs
      .filter((pr) => pr.reps === 1 && !todayIds.has(pr.sourceSetId))
      .reduce((most, pr) => Math.max(most, pr.bestWeightKg), -Infinity);
    if ((heaviestSingle.weightKg ?? 0) > singleBefore) marks[heaviestSingle.id] = '1RM';
  }
  return marks;
}

/**
 * The weighted version of an exercise in the person's library: an active weight-and-reps
 * exercise named "Weighted <name>" (Pull-Up → Weighted Pull-Up). Null when there isn't one.
 */
export function findWeightedVariant(
  exerciseName: string,
  library: { name: string; measurementType: MeasurementType; isActive: boolean }[],
): string | null {
  const wanted = `weighted ${exerciseName}`.trim().toLowerCase();
  const match = library.find(
    (exercise) =>
      exercise.isActive &&
      exercise.measurementType === 'weight_reps' &&
      exercise.name.trim().toLowerCase() === wanted,
  );
  return match?.name ?? null;
}

/** An exercise's own range and step, when the person set them. */
export interface ExerciseOverride {
  range: RepRange | null;
  incrementKg: number | null;
}

/** The person's progression settings, from their profile. */
export interface ProgressionSettings {
  range: RepRange;
  /** Whether to say anything at all (Settings > Workout Preferences > Progression Tips). */
  enabled: boolean;
  unit: 'kg' | 'lb';
}

/**
 * Everything the live workout's exercise card shows about progression: the all-time best (shown
 * even with suggestions off: it's a record, not a suggestion), the message on last session's top
 * set once it went past the range, and what today's own sets already show.
 */
export function progressionForExercise(input: {
  exercise: {
    exerciseId: string;
    exerciseName: string;
    movementType: MovementType;
    measurementType?: MeasurementType | null;
    sets: SetRecord[];
  };
  lastSessionSets: SetRecord[] | undefined;
  settings: ProgressionSettings;
  /** Every rep-count PR the person holds (filtered to this exercise here). */
  repPRs: {
    exerciseId: string;
    reps: number;
    bestWeightKg: number;
    achievedAt: string;
    sourceSetId: string;
  }[];
  /** Every most-reps or longest-time record the person holds. */
  records: {
    exerciseId: string;
    measurementType: MeasurementType;
    value: number;
    achievedAt: string;
    sourceSetId: string;
  }[];
  /** The person's exercise library, to find a weighted version. */
  library: { name: string; measurementType: MeasurementType; isActive: boolean }[];
  /** This exercise's own range and step, when it has them. */
  override?: ExerciseOverride | null;
}): {
  allTimeBest: AllTimeBest | null;
  lastTimeFlags: Record<number, string>;
  sessionCue: string | null;
  /** Today's sets that are records as they're logged (liveRecordMarks), by set id. */
  recordMarks: Record<string, RecordMark>;
} {
  const { exercise, settings, lastSessionSets } = input;
  const measurementType = exercise.measurementType ?? 'weight_reps';
  const weightedVariant =
    measurementType === 'weight_reps'
      ? null
      : findWeightedVariant(exercise.exerciseName, input.library);
  const range = effectiveRepRange(settings.range, input.override?.range ?? null);
  const shared = {
    measurementType,
    movementType: exercise.movementType,
    range,
    weightedVariant,
  };
  const repPRs = input.repPRs.filter((pr) => pr.exerciseId === exercise.exerciseId);
  const record =
    input.records.find(
      (kept) => kept.exerciseId === exercise.exerciseId && kept.measurementType === measurementType,
    ) ?? null;
  return {
    allTimeBest: allTimeBest({
      measurementType,
      range,
      repPRs,
      record,
      todaySets: exercise.sets,
    }),
    // Records are records, shown whether or not suggestions are on.
    recordMarks: liveRecordMarks({
      measurementType,
      range,
      repPRs,
      record,
      todaySets: exercise.sets,
    }),
    lastTimeFlags:
      settings.enabled && lastSessionSets
        ? lastTimeFlags({
            measurementType,
            movementType: exercise.movementType,
            range,
            weightedVariant,
            unit: settings.unit,
            lastSessionSets,
          })
        : {},
    sessionCue: settings.enabled
      ? thisSessionCue({ ...shared, sets: exercise.sets, lastSessionSets })
      : null,
  };
}
