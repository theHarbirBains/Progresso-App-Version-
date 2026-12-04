import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert } from 'react-native';
import { useAuth } from '../auth/AuthProvider';
import {
  getPersonProfile,
  getPersonWorkouts,
  listFollowRequests,
  type FriendsFeedItem,
  type PersonProfile,
} from '../lib/api';
import { recallShown, rememberShown } from '../lib/lastShown';
import type { RootStackScreenProps } from '../navigation/types';

/** What the You tab last showed, so it opens again at once (lib/lastShown.ts). */
interface ShownProfile {
  profile: PersonProfile;
  workouts: FriendsFeedItem[];
  hasMore: boolean;
  requests: number;
}

/**
 * A profile page's reads (PersonProfilePage): the profile and its first workouts together, read
 * every time it comes into view and on a pull; more workouts a page at a time; on your own, how
 * many follow requests are waiting. `isOwn` (the You tab) starts from what it last showed.
 */
export function usePersonProfile({
  userId,
  isOwn,
  navigation,
}: {
  userId: string;
  isOwn: boolean;
  navigation: Pick<RootStackScreenProps<'PersonProfile'>['navigation'], 'addListener'>;
}) {
  const { session, user } = useAuth();
  const accessToken = session?.access_token;
  // Your own, from the You tab or opened like anyone's: your follow requests count beside it.
  const isMine = userId === user?.id;

  const [shown] = useState(() =>
    isOwn ? recallShown<ShownProfile>(user?.id, 'profile.page') : undefined,
  );
  const [profile, setProfile] = useState<PersonProfile | null>(shown?.profile ?? null);
  const [error, setError] = useState<string | null>(null);
  const [workouts, setWorkouts] = useState<FriendsFeedItem[]>(shown?.workouts ?? []);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(shown?.hasMore ?? false);
  const [requestCount, setRequestCount] = useState(shown?.requests ?? 0);
  const [loadingMore, setLoadingMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    if (!accessToken || !userId) return;
    setError(null);
    try {
      // All at once: the workouts are refused until they accept your follow, which the profile
      // says -- so a refusal there is no error; and on yours, your follow requests, whose count
      // simply doesn't show if they can't be read.
      const [next, first, requests] = await Promise.all([
        getPersonProfile(accessToken, userId),
        getPersonWorkouts(accessToken, userId, 0).catch(() => null),
        isMine ? listFollowRequests(accessToken).catch(() => null) : null,
      ]);
      const items = next.canSeeActivity && first ? first.items : [];
      const more = next.canSeeActivity && first ? first.hasMore : false;
      const waiting = requests?.length ?? 0;
      setProfile(next);
      setWorkouts(items);
      setHasMore(more);
      setRequestCount(waiting);
      setPage(0);
      if (isOwn) {
        rememberShown<ShownProfile>(user?.id, 'profile.page', {
          profile: next,
          workouts: items,
          hasMore: more,
          requests: waiting,
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load this profile');
    }
  }, [accessToken, userId, isOwn, isMine, user?.id]);

  useEffect(() => {
    const unsubscribe = navigation.addListener('focus', () => void load());
    return unsubscribe;
  }, [navigation, load]);

  // A read that failed is tried again by itself once the sign-in token changes (refreshed after
  // the app comes back to the front) -- the page doesn't wait to be left and opened again.
  const failed = useRef(false);
  failed.current = error !== null;
  useEffect(() => {
    if (failed.current) void load();
  }, [load]);

  /** Pull to refresh: the profile read again. */
  async function refresh() {
    setRefreshing(true);
    try {
      await load();
    } finally {
      setRefreshing(false);
    }
  }

  async function loadMore() {
    if (!accessToken || loadingMore) return;
    setLoadingMore(true);
    try {
      const next = await getPersonWorkouts(accessToken, userId, page + 1);
      setWorkouts((prev) => [...prev, ...next.items]);
      setHasMore(next.hasMore);
      setPage(page + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load more workouts');
    } finally {
      setLoadingMore(false);
    }
  }

  /** A follow action, one at a time, then the profile read again; a failure says so. */
  async function run(action: () => Promise<unknown>) {
    if (busy) return;
    setBusy(true);
    try {
      await action();
      await load();
    } catch (err) {
      Alert.alert('That did not work', err instanceof Error ? err.message : 'Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return {
    accessToken,
    isMine,
    /** The You tab opened from what it last showed. */
    restored: shown !== undefined,
    profile,
    error,
    workouts,
    hasMore,
    requestCount,
    loadingMore,
    busy,
    refreshing,
    load,
    refresh,
    loadMore,
    run,
  };
}
