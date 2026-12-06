import type { RepRange } from './progression';
import { workingSets } from './exerciseHistoryGrouping';
import { reachesRange } from './topSetRule';
import type { HistoricalSet } from './exerciseHistoryQueries';

// Pure, deterministic derivations over raw historical sets -- no estimation,
// no interpolation, no invented data points. Every function here only ever
// reads what was actually logged.

export interface ChartPoint {
  performedAt: string;
  weightKg: number;
}

/**
 * Each workout's top set of the exercise, chronologically ascending -- never a drop set: the
 * heaviest reaching `range` (the person's for it -- past its top included, topSetRule's
 * reachesRange), and where none does, the heaviest; as heavy, more reps. No range: the heaviest.
 */
function bestSetPerOccurrence(sets: HistoricalSet[], range: RepRange | null): HistoricalSet[] {
  const bestByOccurrence = new Map<string, HistoricalSet>();
  const inRangeByOccurrence = new Map<string, HistoricalSet>();
  for (const s of workingSets(sets)) {
    // Heavier, or as heavy for more reps (topLoggedSet's order).
    const beats = (held: HistoricalSet | undefined) =>
      !held || s.weightKg > held.weightKg || (s.weightKg === held.weightKg && s.reps > held.reps);
    if (beats(bestByOccurrence.get(s.workoutExerciseId))) {
      bestByOccurrence.set(s.workoutExerciseId, s);
    }
    if (range && reachesRange(s.reps, range)) {
      if (beats(inRangeByOccurrence.get(s.workoutExerciseId))) {
        inRangeByOccurrence.set(s.workoutExerciseId, s);
      }
    }
  }
  for (const [occurrence, set] of inRangeByOccurrence) bestByOccurrence.set(occurrence, set);
  return Array.from(bestByOccurrence.values()).sort(
    (a, b) => new Date(a.performedAt).getTime() - new Date(b.performedAt).getTime(),
  );
}

/**
 * One point per workout occurrence of this exercise -- that session's top set -- with its reps,
 * workout exercise and set, for an exercise's page ("225 lb x 5", and the set an edit changes).
 * Input does not need to be pre-sorted; output is chronological ascending.
 */
export interface DetailedChartPoint extends ChartPoint {
  reps: number;
  workoutExerciseId: string;
  /** The set it is -- what editing that workout's top set changes. */
  setId: string;
}

export function topSetProgressionDetailed(
  sets: HistoricalSet[],
  range: RepRange | null = null,
): DetailedChartPoint[] {
  return bestSetPerOccurrence(sets, range).map((s) => ({
    performedAt: s.performedAt,
    weightKg: s.weightKg,
    reps: s.reps,
    workoutExerciseId: s.workoutExerciseId,
    setId: s.setId,
  }));
}

/**
 * Total change from the first recorded point to the last -- the
 * "progressive overload story" (starting point / current point / total
 * improvement / percentage improvement), computed only from real logged
 * points. Returns null when there's fewer than 2 points (nothing to compare).
 */
export interface ProgressSummary {
  startKg: number;
  currentKg: number;
  deltaKg: number;
  percent: number;
}

export function summarizeProgress(points: { weightKg: number }[]): ProgressSummary | null {
  if (points.length < 2) return null;
  const startKg = points[0].weightKg;
  const currentKg = points[points.length - 1].weightKg;
  const deltaKg = currentKg - startKg;
  const percent = startKg > 0 ? (deltaKg / startKg) * 100 : 0;
  return { startKg, currentKg, deltaKg, percent };
}
