// How long a workout took -- the one definition shared by the workout pages, history and the
// share card. (A set's records are worked out elsewhere: a PR by workouts/topSetPRs.ts, a true
// 1RM by its source set, prQueries.ts.)

/** Minutes between performed_at and completed_at, or null while still in progress (or if the timestamps are somehow non-positive/invalid). */
export function computeDurationMinutes(
  performedAt: string,
  completedAt: string | null,
): number | null {
  if (!completedAt) return null;
  const ms = new Date(completedAt).getTime() - new Date(performedAt).getTime();
  if (!Number.isFinite(ms) || ms <= 0) return null;
  return Math.round(ms / 60000);
}
