import { supabase } from '../lib/supabase';
import type { AchievementAward, AchievementDefinition } from '../achievements/achievementQueries';

/**
 * The title you show under your name (users.profile_title, 20270104100000): an achievement
 * you've earned, by its id, or null for none. Read from your own row for the Title page alone, so
 * the rest of your profile never waits on it.
 */
export async function fetchMyProfileTitle(userId: string): Promise<string | null> {
  const { data, error } = await supabase
    .from('users')
    .select('profile_title')
    .eq('id', userId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return (data as { profile_title: string | null } | null)?.profile_title ?? null;
}

/**
 * The achievements that can be your title: every one you've earned, in the catalogue's order --
 * public ones only, as a nutrition achievement is only ever yours to see.
 */
export function titleChoices(
  definitions: AchievementDefinition[],
  awards: AchievementAward[],
): AchievementDefinition[] {
  const earned = new Set(awards.map((award) => award.achievementId));
  return definitions.filter(
    (definition) => definition.visibility === 'public' && earned.has(definition.id),
  );
}
