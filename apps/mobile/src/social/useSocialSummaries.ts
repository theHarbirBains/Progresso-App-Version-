import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { getSocialSummary, likeWorkout, unlikeWorkout, type SocialSummary } from '../lib/api';
import { recallShown, rememberShown } from '../lib/lastShown';

/** What a page last read: the workouts it asked about, and what came back for them. */
interface RememberedSummaries {
  ids: string[];
  summaries: Record<string, SocialSummary>;
}

/** The longest a card waits for its likes and comments before it comes in without them. */
export const SOCIAL_WAIT_MS = 3000;

/**
 * Likes and comments for the workouts a page shows (Feed, a profile), read each time that list
 * of workouts changes -- they change elsewhere (someone else likes or comments), so they're
 * never cached. A like shows at once and is undone if it doesn't save. A workout missing from
 * the result is one the server won't share likes for (someone no longer followed, say): no bar.
 * With `rememberAs` (Feed), a reopened page starts from the counts it last showed
 * (lib/lastShown.ts) while they're read again, so its bars are there with its cards.
 */
export function useSocialSummaries(workoutIds: string[], rememberAs?: string) {
  const { session, user } = useAuth();
  const accessToken = session?.access_token;
  const userId = user?.id;
  const [remembered] = useState(() =>
    rememberAs ? recallShown<RememberedSummaries>(userId, rememberAs) : undefined,
  );
  const [summaries, setSummaries] = useState<Record<string, SocialSummary>>(
    remembered?.summaries ?? {},
  );
  const key = workoutIds.join(',');
  const latest = useRef(key);
  // The list whose read has finished (or failed) -- with what was remembered, the page has its
  // counts already.
  const [settledKey, setSettledKey] = useState<string | null>(null);
  const loaded = key === '' || settledKey === key || remembered !== undefined;
  // A read that hangs never holds a card back for long: after SOCIAL_WAIT_MS it counts as
  // settled, and what it brings later still lands.
  const [waitedKey, setWaitedKey] = useState<string | null>(null);
  useEffect(() => {
    if (key === '') return undefined;
    const timer = setTimeout(() => setWaitedKey(key), SOCIAL_WAIT_MS);
    return () => clearTimeout(timer);
  }, [key]);
  /**
   * Whether a workout's likes and comments are known -- in, or their read settled (or waited out)
   * without them -- so a card can come in with its own, never before them (Feed, Harbir's ask,
   * 2026-12-05: "everything should be in sync").
   */
  const known = useCallback(
    (workoutId: string) =>
      summaries[workoutId] !== undefined ||
      settledKey === key ||
      waitedKey === key ||
      // Shown last time with what it had (likes and comments, or none to show): at once again.
      remembered?.ids.includes(workoutId) === true,
    [summaries, settledKey, waitedKey, key, remembered],
  );

  const read = useCallback(async () => {
    if (!accessToken || key === '') return;
    latest.current = key;
    try {
      const result = await getSocialSummary(accessToken, key.split(','));
      // Only the latest read counts.
      if (latest.current === key) {
        setSummaries(result);
        if (rememberAs) {
          rememberShown<RememberedSummaries>(userId, rememberAs, {
            ids: key.split(','),
            summaries: result,
          });
        }
      }
    } catch {
      // Likes and comments are extra: the workouts show without them.
    } finally {
      if (latest.current === key) setSettledKey(key);
    }
  }, [accessToken, key, rememberAs, userId]);

  useEffect(() => {
    void read();
  }, [read]);

  const toggleLike = useCallback(
    async (workoutId: string) => {
      const current = summaries[workoutId];
      if (!accessToken || !current) return;
      const liking = !current.likedByMe;
      const flip = (likedByMe: boolean, delta: number) =>
        setSummaries((prev) => {
          const entry = prev[workoutId];
          return entry
            ? { ...prev, [workoutId]: { ...entry, likedByMe, likeCount: entry.likeCount + delta } }
            : prev;
        });
      flip(liking, liking ? 1 : -1);
      try {
        if (liking) await likeWorkout(accessToken, workoutId);
        else await unlikeWorkout(accessToken, workoutId);
      } catch {
        flip(!liking, liking ? -1 : 1);
      }
    },
    [accessToken, summaries],
  );

  return { summaries, toggleLike, refresh: read, loaded, known };
}
