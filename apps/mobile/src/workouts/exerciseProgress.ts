import type { RepRange } from './progression';
import { workingSets } from './exerciseHistoryGrouping';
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
 * heaviest with its reps in `range` (the person's for it), and where none is, the heaviest
 * (Harbir's call, 2026-12-03). No range: the heaviest.
 */
function bestSetPerOccurrence(sets: HistoricalSet[], range: RepRange | null): HistoricalSet[] {
  const bestByOccurrence = new Map<string, HistoricalSet>();
  const inRangeByOccurrence = new Map<string, HistoricalSet>();
  for (const s of workingSets(sets)) {
    const current = bestByOccurrence.get(s.workoutExerciseId);
    if (!current || s.weightKg > current.weightKg) {
      bestByOccurrence.set(s.workoutExerciseId, s);
    }
    if (range && s.reps >= range.min && s.reps <= range.max) {
      const held = inRangeByOccurrence.get(s.workoutExerciseId);
      if (!held || s.weightKg > held.weightKg) inRangeByOccurrence.set(s.workoutExerciseId, s);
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
