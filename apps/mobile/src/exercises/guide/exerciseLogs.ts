import type { RepRange } from '../../workouts/progression';
import { loggedSets } from '../../workouts/setValues';
import { NO_BEST_TOP_SET, topSetPRFlags, withSets } from '../../workouts/topSetPRs';
import { topLoggedSet } from '../../workouts/topSetRule';
import type { ExerciseLog, SetRecord } from '../../workouts/workoutQueries';
import type { MeasurementType } from '../movementTypes';

/** One time the exercise was done, as Logs lists it. */
export interface LogEntry {
  workoutId: string;
  performedAt: string;
  measurementType: MeasurementType;
  /** Its top set, by the one top-set rule (topLoggedSet); null with nothing logged that counts. */
  topSet: SetRecord | null;
  /** Its working sets (a unilateral set's two sides one set; warm-ups and drops never). */
  sets: number;
  /** Those working sets in order, each its one set -- or a unilateral set's two sides. */
  setGroups: SetRecord[][];
  /** Whether its top set was a PR when it was set (topSetPRs.ts). */
  pr: boolean;
}

/** Working sets grouped by their set, in order: a unilateral set's two sides together. */
function groupBySet(sets: readonly SetRecord[]): SetRecord[][] {
  const groups = new Map<number, SetRecord[]>();
  for (const set of [...sets].sort((a, b) => a.setIndex - b.setIndex)) {
    const group = groups.get(set.setIndex);
    if (group) group.push(set);
    else groups.set(set.setIndex, [set]);
  }
  return [...groups.values()];
}

/**
 * Logs (the Exercise Guide's): every time it was done, newest first, each with its top set and
 * how many working sets -- marked PR where its top set beat every one before it, by the same rules
 * as everywhere a PR shows. Only times recorded as it's recorded now can be PRs.
 */
export function logEntries(
  logs: readonly ExerciseLog[],
  type: MeasurementType,
  range: RepRange | null,
): LogEntry[] {
  const working = logs.map((log) => loggedSets(log.sets, log.measurementType));
  const topSets = logs.map((log) => topLoggedSet(log.sets, log.measurementType, range));
  const sameType = logs
    .map((log, i) => ({ log, i }))
    .filter(({ log }) => log.measurementType === type);
  const flags = topSetPRFlags(
    sameType.map(({ i }) => ({ topSet: topSets[i] ?? null, sets: working[i] ?? [] })),
    type,
    range,
  );
  const prAt = new Set(sameType.filter((_, k) => flags[k]).map(({ i }) => i));
  return logs
    .map((log, i) => ({
      workoutId: log.workoutId,
      performedAt: log.performedAt,
      measurementType: log.measurementType,
      topSet: topSets[i] ?? null,
      sets: new Set((working[i] ?? []).map((set) => set.setIndex)).size,
      setGroups: groupBySet(working[i] ?? []),
      pr: prAt.has(i),
    }))
    .filter((entry) => entry.sets > 0)
    .reverse();
}

/** A record and the day it was set. */
export interface DatedSet {
  set: SetRecord;
  performedAt: string;
}

/**
 * PRs (the Exercise Guide's): its PR as it stands -- the best top set ever, by the top-set rule's
 * order (in the rep range first) -- and, for weight and reps, its 1 Rep Max: the heaviest set of
 * exactly one rep, never estimated. Nulls with nothing logged.
 */
export function exerciseRecords(
  logs: readonly ExerciseLog[],
  type: MeasurementType,
  range: RepRange | null,
): { pr: DatedSet | null; oneRepMax: DatedSet | null } {
  const when = new Map<string, string>();
  const sets: SetRecord[] = [];
  for (const log of logs) {
    if (log.measurementType !== type) continue;
    for (const set of loggedSets(log.sets, type)) {
      when.set(set.id, log.performedAt);
      sets.push(set);
    }
  }
  const best = withSets(NO_BEST_TOP_SET, sets, type, range);
  const prSet = best.inRange ?? best.any;
  let single: SetRecord | null = null;
  if (type === 'weight_reps') {
    for (const set of sets) {
      if (set.reps === 1 && (!single || (set.weightKg ?? 0) > (single.weightKg ?? 0))) {
        single = set;
      }
    }
  }
  const dated = (set: SetRecord | null): DatedSet | null =>
    set ? { set, performedAt: when.get(set.id)! } : null;
  return { pr: dated(prSet), oneRepMax: dated(single) };
}
