import { supabase } from '../lib/supabase';
import {
  TROPHY_LIFTS,
  trophiesInOrder,
  type TrophyLift,
  type TrophyLiftKey,
  type TrophyPlace,
} from './trophyLifts';

// Your own trophy case, straight from the app under own-row RLS (20261230100000) -- the API reads
// anyone's for their profile, where it's allowed.

/** Your 1RMs as you typed them, in a meet's order, each where you put it on the podium. */
export async function fetchMyTrophyLifts(userId: string): Promise<TrophyLift[]> {
  const { data, error } = await supabase
    .from('profile_trophy_lifts')
    .select('lift, weight_kg, place')
    .eq('user_id', userId);
  if (error) throw new Error(error.message);
  return trophiesInOrder(
    (
      (data ?? []) as {
        lift: TrophyLiftKey;
        weight_kg: number | string;
        place: TrophyPlace | null;
      }[]
    ).map((row) => ({ lift: row.lift, weightKg: Number(row.weight_kg), place: row.place })),
  );
}

/**
 * Saves the case as typed: each lift with a weight kept, at its place on the podium, and each left
 * empty taken off. The places go in one upsert, so two lifts can swap (the database checks one a
 * place at the end of the statement -- 20270119100000).
 */
export async function saveMyTrophyLifts(
  userId: string,
  values: Record<TrophyLiftKey, number | null>,
  places: Record<TrophyLiftKey, TrophyPlace | null>,
): Promise<void> {
  const cleared = TROPHY_LIFTS.filter(({ key }) => values[key] === null).map(({ key }) => key);
  // Taken off first, so a place one leaves is free for another.
  if (cleared.length > 0) {
    const { error } = await supabase
      .from('profile_trophy_lifts')
      .delete()
      .eq('user_id', userId)
      .in('lift', cleared);
    if (error) throw new Error(error.message);
  }
  const kept = TROPHY_LIFTS.flatMap(({ key }) => {
    const weightKg = values[key];
    return weightKg === null
      ? []
      : [{ user_id: userId, lift: key, weight_kg: weightKg, place: places[key] }];
  });
  if (kept.length > 0) {
    const { error } = await supabase
      .from('profile_trophy_lifts')
      .upsert(kept, { onConflict: 'user_id,lift' });
    if (error) throw new Error(error.message);
  }
}
