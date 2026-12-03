import { supabase } from '../lib/supabase';
import { TROPHY_LIFTS, trophiesInOrder, type TrophyLift, type TrophyLiftKey } from './trophyLifts';

// Your own trophy case, straight from the app under own-row RLS (20261230100000) -- the API reads
// anyone's for their profile, where it's allowed.

/** Your 1RMs as you typed them, in a meet's order. */
export async function fetchMyTrophyLifts(userId: string): Promise<TrophyLift[]> {
  const { data, error } = await supabase
    .from('profile_trophy_lifts')
    .select('lift, weight_kg')
    .eq('user_id', userId);
  if (error) throw new Error(error.message);
  return trophiesInOrder(
    ((data ?? []) as { lift: TrophyLiftKey; weight_kg: number | string }[]).map((row) => ({
      lift: row.lift,
      weightKg: Number(row.weight_kg),
    })),
  );
}

/** Saves the case as typed: each lift with a weight kept, each left empty taken off. */
export async function saveMyTrophyLifts(
  userId: string,
  values: Record<TrophyLiftKey, number | null>,
): Promise<void> {
  const kept = TROPHY_LIFTS.flatMap(({ key }) => {
    const weightKg = values[key];
    return weightKg === null ? [] : [{ user_id: userId, lift: key, weight_kg: weightKg }];
  });
  const cleared = TROPHY_LIFTS.filter(({ key }) => values[key] === null).map(({ key }) => key);
  if (kept.length > 0) {
    const { error } = await supabase
      .from('profile_trophy_lifts')
      .upsert(kept, { onConflict: 'user_id,lift' });
    if (error) throw new Error(error.message);
  }
  if (cleared.length > 0) {
    const { error } = await supabase
      .from('profile_trophy_lifts')
      .delete()
      .eq('user_id', userId)
      .in('lift', cleared);
    if (error) throw new Error(error.message);
  }
}
