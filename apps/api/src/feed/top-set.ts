import type { SupabaseService } from '../supabase/supabase.service';

type Client = ReturnType<SupabaseService['getClient']>;

export interface RepRange {
  min: number;
  max: number;
}

/** A person's rep range for an exercise: its exception, else their own; null where unknown. */
export type RangeFor = (userId: string, exerciseId: string) => RepRange | null;

export const NO_RANGES: RangeFor = () => null;

const rangeOf = (min: number | null, max: number | null): RepRange | null =>
  min !== null && max !== null ? { min, max } : null;

/**
 * Each person's rep ranges -- users.rep_range_min/max, and each exercise's exception
 * (exercise_progression_settings) -- for judging their top sets the way the app does
 * (apps/mobile/src/workouts/topSetRule.ts). A read that fails leaves every top set the heaviest.
 */
export async function loadRepRanges(client: Client, userIds: string[]): Promise<RangeFor> {
  const ids = [...new Set(userIds)];
  if (ids.length === 0) return NO_RANGES;
  try {
    return await readRepRanges(client, ids);
  } catch {
    return NO_RANGES;
  }
}

async function readRepRanges(client: Client, ids: string[]): Promise<RangeFor> {
  const [users, exceptions] = await Promise.all([
    client.from('users').select('id, rep_range_min, rep_range_max').in('id', ids),
    client
      .from('exercise_progression_settings')
      .select('user_id, exercise_id, rep_range_min, rep_range_max')
      .in('user_id', ids),
  ]);
  if (users.error) return NO_RANGES;
  const personal = new Map<string, RepRange | null>();
  for (const row of (users.data ?? []) as {
    id: string;
    rep_range_min: number | null;
    rep_range_max: number | null;
  }[]) {
    personal.set(row.id, rangeOf(row.rep_range_min, row.rep_range_max));
  }
  const own = new Map<string, RepRange>();
  if (!exceptions.error) {
    for (const row of (exceptions.data ?? []) as {
      user_id: string;
      exercise_id: string;
      rep_range_min: number | null;
      rep_range_max: number | null;
    }[]) {
      const range = rangeOf(row.rep_range_min, row.rep_range_max);
      if (range) own.set(`${row.user_id}:${row.exercise_id}`, range);
    }
  }
  return (userId, exerciseId) => own.get(`${userId}:${exerciseId}`) ?? personal.get(userId) ?? null;
}

/**
 * The sets a weighted exercise's top set is picked from (Harbir's calls, 2026-12-03 and
 * 2026-12-05): those reaching the range -- at least its bottom, past its top included (more reps
 * is never a worse set) -- or, with none reaching it (or no range known), all of them, so the top
 * set is the heaviest reaching the person's rep range, else the heaviest. The app's topLoggedSet.
 */
export function topSetCandidates<T extends { reps: number | null }>(
  sets: T[],
  range: RepRange | null,
): T[] {
  if (!range) return sets;
  const reaching = sets.filter((set) => set.reps !== null && set.reps >= range.min);
  return reaching.length > 0 ? reaching : sets;
}

/**
 * Whether a weighted set outranks the top set so far: heavier, or as heavy for more reps (the
 * first logged keeps a full tie).
 */
export function outranksTopSet(
  set: { weightKg: number | null; reps: number | null },
  top: { weightKg: number | null; reps: number | null },
): boolean {
  const weight = set.weightKg ?? 0;
  const topWeight = top.weightKg ?? 0;
  return weight > topWeight || (weight === topWeight && (set.reps ?? 0) > (top.reps ?? 0));
}
