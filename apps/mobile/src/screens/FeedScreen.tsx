import { useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Alert, Animated, RefreshControl, View } from 'react-native';
import { useAuth } from '../auth/AuthProvider';
import { recallShown, rememberShown } from '../lib/lastShown';
import { useShowAllAtOnce } from '../lib/useShowAllAtOnce';
import { useReleaseLaunch } from '../lib/launchHold';
import { RiseIn, RiseInGroup } from '../design/RiseIn';
import { AppHeader } from '../design/AppHeader';
import { TutorialTarget, useOfferTutorial } from '../tutorials/TutorialProvider';
import { HEALTH_TAB_OPEN } from '../health/healthAvailability';
import {
  LightsRefreshIndicator,
  OWN_REFRESH,
  useLightsRefreshHaptics,
} from '../design/LightsRefresh';
import { BubbleMenu, BubbleMenuRow } from '../design/BubbleMenu';
import { TextButton } from '../design/Button';
import { Card } from '../design/Card';
import { ErrorState } from '../design/ErrorState';
import { ListRow } from '../design/ListRow';
import { Screen } from '../design/Screen';
import { colors } from '../design/theme';
import { SkeletonCards } from '../design/Skeleton';
import { fetchFeedItems, type FeedItem } from '../feed/feedQueries';
import {
  fetchFriendsFeed,
  fetchUnreadNotificationCount,
  listGroups,
  type FriendsFeedItem,
  type GroupSummary,
} from '../lib/api';
import { fetchMyOpenLiveSessions, type TrainerOpenSession } from '../trainer/clientQueries';
import { useWorkspace } from '../workspace/WorkspaceContext';
import { WorkspaceSwitcher } from '../workspace/WorkspaceSwitcher';
import { isStale } from '../lib/focusFreshness';
import {
  afterCentreRead,
  centreOpenedSince,
  seenReminders,
  type CentreReminder,
} from '../notifications/notificationCentreVisit';
import type { RootStackScreenProps } from '../navigation/types';
import { useMembership } from '../membership/useMembership';
import { fetchNutritionGoals } from '../nutrition/nutritionGoalQueries';
import { useProgressTheme } from '../progress/useProgressTheme';
import { musclesLabel, type NextWorkoutPlan } from '../workouts/nextWorkout';
import { fetchActiveWorkout, type WorkoutSummary } from '../workouts/workoutQueries';
import { WorkoutFeedCard, type WorkoutCardData } from '../feed/WorkoutFeedCard';
import { feedCardWorkout } from '../feed/feedCardWorkout';
import { useAppTheme } from '../theme/appThemeContext';
import { useSocialSummaries } from '../social/useSocialSummaries';
import { useOwnRankPeak } from '../achievements/achievementsContext';
import { onBlocked } from '../social/blockEvents';
import { FeedGreeting } from '../feed/FeedGreeting';
import { DailyStepsWidget } from '../feed/DailyStepsWidget';
import { useStepsToday } from '../health/useStepsToday';
import { goToSection } from '../navigation/sectionNavigation';
import { FeedHeroCard } from '../feed/FeedHeroCard';
import { useNextWorkoutPreview } from '../feed/useNextWorkoutPreview';
import { LiveNowCard } from '../feed/LiveNowCard';
import { showNextWorkoutWidget } from '../widgets/widgetUpdates';
import { endClosedWorkoutActivities } from '../widgets/workoutActivity';
import { recallLiveWorkout, rememberLiveWorkout } from '../feed/liveWorkoutMemory';
import { fetchNextWorkout } from '../workouts/nextWorkoutQueries';
import { feedStyles as styles } from './feedStyles';
import { ProfileContext } from '../profile/profileContext';
import { CommentsSheet } from '../social/CommentsSheet';

type Props = RootStackScreenProps<'Feed'>;

/** "6:42 PM": when a live workout started, today. */
function startedTime(iso: string): string {
  return new Date(iso).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

// A normalized shape both "You" (feedQueries.ts, self-only) and "Friends"
// (lib/api.ts's fetchFriendsFeed, backend-merged followees' activity) map
// into, so the card JSX below is written once rather than twice. A friend's
// card opens their workout read-only (WorkoutDetail with its authorId, read
// through the API) and their name opens their profile.
interface DisplayItem {
  key: string;
  kind: 'workout';
  timestamp: string;
  authorName: string;
  avatarUrl: string | null;
  /** The frame round their picture (social/RankFrame.tsx), where it's theirs to show. */
  rankPeak?: number;
  onPress?: () => void;
  /** A friend's: their profile, from the byline. */
  onAuthorPress?: () => void;
  /** Opens the workout at its likes and comments. */
  onComments: () => void;
  workout: WorkoutCardData;
}

// The app's landing screen -- a personal activity feed, replacing the old
// Dashboard + Workout/Nutrition toggle, plus (see Social v1: the
// follows/feed backend modules) accepted followees' own activity merged
// into the same single reverse-chronological list, not a separate tab --
// one feed, "everyone whose activity you can see", the same way Strava's
// own feed doesn't split "you" from "people you follow". A card's byline
// (name + avatar) is what tells the two apart; Friends-sourced items only
// ever come from people who've accepted a follow request (see
// FindPeopleScreen). There is no algorithmic ranking, just recency.
//
// Meet Day (DESIGN.md): the one hero card -- what's next, or what's open -- then Activity, every
// finished workout as a row on a hairline (feed/WorkoutFeedCard.tsx): who and when, the
// workout's name, its figures as one line, its top sets lit. Nothing cascades in; pulling down
// reads everything again. Feed shows workouts only -- logged food is deliberately not a feed
// item (see Nutrition Today/History for that instead).
//
// The header's "+" mirrors Strava's own top-bar button: a shortcut menu
// (Start Workout / Log Food) to the same destinations Train's and
// Nutrition's own primary buttons already open. It's an addition, not a
// replacement -- those tab-root buttons are still how starting a workout or
// logging food normally happens (see the "option A" decision this redesign
// made); this is just a faster path from Feed itself. Scan Barcode used to
// live here too (it had no other entry point at all at the time), but now
// belongs with Nutrition's own actions instead -- see
// NutritionTodayScreen's Scan Barcode / Search Food buttons. Find People
// (following more people, to bring more activity into this feed) is the
// link beside Activity's heading, or a row of the empty state's actions.
// The bell (rightAction2) is a real, working
// notifications entry point, not a placeholder: it's badged with the count
// of incoming follow requests and opens NotificationsScreen, which merges
// real follow activity with training insights (stale muscle groups) -- see
// that screen's own comment. There is no push/email delivery system (see
// CLAUDE.md), so this only ever surfaces things the app can actually show,
// honestly. The "+" menu itself opens via `BubbleMenu` (design/BubbleMenu.tsx)
// rather than `BottomSheet` -- it grows out from the "+" button itself
// instead of sliding up from the bottom edge, a deliberate different
// entrance for a button-triggered menu vs. a full sheet of content.
export function FeedScreen({ navigation }: Props) {
  const { user, session } = useAuth();
  const userId = user?.id ?? '';
  const accessToken = session?.access_token;
  const workspace = useWorkspace();
  const { weightUnit, displayName, username, avatarUrl, activeWorkoutSplitId, themeLoading } =
    useProgressTheme();
  // Absent outside the app's providers (some tests). Read through a ref, as the focus handler's
  // other loads are.
  const syncActiveSplit = useContext(ProfileContext)?.syncActiveSplit;
  const syncActiveSplitRef = useRef(syncActiveSplit);
  syncActiveSplitRef.current = syncActiveSplit;
  // Today's steps from Apple Health, in the Daily Steps widget beside the greeting (iPhone only).
  // A local read, so it's read again on every visit, never gated.
  const steps = useStepsToday(userId);
  // While Health's tab is hidden, Feed's Connect asks for steps itself -- saying first what's read,
  // as the Health tab did before asking.
  function connectSteps() {
    Alert.alert(
      'Connect Apple Health',
      "Progresso reads your steps from Apple Health on this phone to show them here. They're never stored or sent anywhere.",
      [
        { text: 'Not Now', style: 'cancel' },
        { text: 'Connect', onPress: () => void steps.connect() },
      ],
    );
  }
  const refreshStepsRef = useRef(steps.refresh);
  refreshStepsRef.current = steps.refresh;

  // What Feed showed last time (lib/lastShown.ts): a reopened Feed starts from
  // it -- no spinner -- and refreshes in the background as always.
  const [shown] = useState(() => ({
    feed: recallShown<{ items: FeedItem[]; hasMore: boolean }>(userId, 'feed.items'),
    friends: recallShown<{ items: FriendsFeedItem[]; hasMore: boolean }>(userId, 'feed.friends'),
    nextPlan: recallShown<NextWorkoutPlan | null>(userId, 'feed.nextPlan'),
    liveWorkout: recallLiveWorkout(userId),
    liveGroups: recallShown<GroupSummary[]>(userId, 'feed.liveGroups'),
    liveSessions: recallShown<TrainerOpenSession[]>(userId, 'feed.liveSessions'),
  }));

  const [items, setItems] = useState<FeedItem[]>(shown.feed?.items ?? []);
  // The workout whose comments are open in the sheet, if any.
  const [commentsFor, setCommentsFor] = useState<string | null>(null);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(shown.feed?.hasMore ?? false);
  const [loading, setLoading] = useState(!shown.feed);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [friendsItems, setFriendsItems] = useState<FriendsFeedItem[]>(shown.friends?.items ?? []);
  const [friendsPage, setFriendsPage] = useState(0);
  const [friendsHasMore, setFriendsHasMore] = useState(shown.friends?.hasMore ?? false);
  // Blocking someone (from their workout or profile) ends following each other, so their
  // workouts leave Feed now, and from what a reopened Feed starts with.
  const friendsHasMoreRef = useRef(friendsHasMore);
  friendsHasMoreRef.current = friendsHasMore;
  useEffect(
    () =>
      onBlocked((blockedId) => {
        setFriendsItems((prev) => {
          const next = prev.filter((item) => item.author.id !== blockedId);
          rememberShown(userId, 'feed.friends', {
            items: next,
            hasMore: friendsHasMoreRef.current,
          });
          return next;
        });
      }),
    [userId],
  );
  const [friendsLoading, setFriendsLoading] = useState(!shown.friends);
  const [friendsLoadingMore, setFriendsLoadingMore] = useState(false);
  const [friendsError, setFriendsError] = useState<string | null>(null);

  // The header bell's badge -- what's new in NotificationsScreen since it was
  // last opened: their unread notifications (opening it reads them all) plus
  // its two setup reminders (no active split, no nutrition goals saved) until
  // they've been shown there (notifications/notificationCentreVisit.ts --
  // Harbir's call, 2026-12-04: the counter goes once the centre's opened). Not
  // folded into the friends-feed error/loading state above: a failure here is
  // silently a missing badge, never a reason to block the whole screen.
  const [pendingRequestCount, setPendingRequestCount] = useState(0);
  // The reminders the centre has shown already; null until known, so none flashes up meanwhile.
  const [remindersSeen, setRemindersSeen] = useState<Set<CentreReminder> | null>(null);
  // Log Food is offered only with Nutrition in the membership, as everywhere else in the app.
  const { nutrition: hasNutrition } = useMembership();
  const [nutritionGoalsMissing, setNutritionGoalsMissing] = useState(false);

  // The widget pinned above everything else on this screen -- the same
  // "advance to the next day in the active split's rotation" preview
  // NewWorkoutScreen's own hero card computes (see computeNextWorkout).
  // Deliberately read-only here: tapping it opens NewWorkoutScreen rather
  // than starting the workout directly, so the one place that actually
  // creates a workout (with its one-active-workout conflict handling) stays
  // the single source of truth, not duplicated onto Feed too. With no
  // active split, or an active split with no days, the same hero offers to
  // start any workout instead (Start Workout lets them, split or not).
  const [nextPlan, setNextPlanState] = useState<NextWorkoutPlan | null>(shown.nextPlan ?? null);
  // Whether the next workout has been read at least once -- until then a missing one isn't
  // "no split", just not known yet, and the Next Workout widget isn't told otherwise.
  const [nextLoaded, setNextLoaded] = useState(shown.nextPlan !== undefined);
  // The next day's plan with last time's sets, for the hero (Meet Day, Harbir's call).
  const nextPreview = useNextWorkoutPreview(userId || null, nextPlan, weightUnit);
  // Whether that read has finished at least once, even by failing -- all the page waits for.
  const [nextSettled, setNextSettled] = useState(shown.nextPlan !== undefined);
  const setNextPlan = useCallback(
    (plan: NextWorkoutPlan | null) => {
      setNextPlanState(plan);
      rememberShown(userId, 'feed.nextPlan', plan);
    },
    [userId],
  );

  const [quickActionsOpen, setQuickActionsOpen] = useState(false);
  // Only the very first load should replace the whole screen with a
  // spinner -- every later focus is a background refresh, same pattern as
  // WorkoutHistoryScreen/ProfileScreen.
  const hasLoadedOnce = useRef(Boolean(shown.feed));
  const hasLoadedFriendsOnce = useRef(Boolean(shown.friends));

  const load = useCallback(async () => {
    if (!userId) return;
    if (!hasLoadedOnce.current) setLoading(true);
    setError(null);
    try {
      const result = await fetchFeedItems(userId, 0);
      setItems(result.items);
      setHasMore(result.hasMore);
      setPage(0);
      rememberShown(userId, 'feed.items', { items: result.items, hasMore: result.hasMore });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load your feed');
    } finally {
      setLoading(false);
      hasLoadedOnce.current = true;
    }
  }, [userId]);

  // Set only once a load actually succeeds, and read by the focus listener below to
  // skip reloading data that only needs to feel "recent" -- never by handleLoadMore,
  // retryAll, or any other explicit call, which always run for real. See
  // lib/focusFreshness.ts.
  const lastFriendsLoadAtRef = useRef<number | null>(null);
  const lastBadgeLoadAtRef = useRef<number | null>(null);
  const lastNextWorkoutLoadAtRef = useRef<number | null>(null);

  const loadFriends = useCallback(async () => {
    if (!accessToken) return;
    if (!hasLoadedFriendsOnce.current) setFriendsLoading(true);
    setFriendsError(null);
    try {
      const result = await fetchFriendsFeed(accessToken, 0);
      setFriendsItems(result.items);
      setFriendsHasMore(result.hasMore);
      setFriendsPage(0);
      rememberShown(userId, 'feed.friends', { items: result.items, hasMore: result.hasMore });
      lastFriendsLoadAtRef.current = Date.now();
    } catch (err) {
      setFriendsError(err instanceof Error ? err.message : 'Failed to load your friends feed');
    } finally {
      setFriendsLoading(false);
      hasLoadedFriendsOnce.current = true;
    }
  }, [accessToken, userId]);

  const loadNotificationBadgeCount = useCallback(async () => {
    if (!accessToken || !userId) return;
    try {
      setRemindersSeen(await seenReminders(userId));
      // A visit to the centre reads everything in it: never count while that's still going.
      await afterCentreRead(userId);
      const [notifications, goals] = await Promise.all([
        fetchUnreadNotificationCount(accessToken),
        fetchNutritionGoals(userId),
      ]);
      // Their unread notifications (follow requests, likes, comments, invitations...).
      setPendingRequestCount(notifications.unread);
      setNutritionGoalsMissing(goals.calories === null);
      lastBadgeLoadAtRef.current = Date.now();
    } catch {
      // A missing badge count isn't worth surfacing as a screen-level error.
    }
  }, [accessToken, userId]);

  const loadNextWorkout = useCallback(async () => {
    if (!userId || !activeWorkoutSplitId) {
      setNextPlan(null);
      return;
    }
    try {
      setNextPlan(await fetchNextWorkout(userId, activeWorkoutSplitId));
      setNextLoaded(true);
      lastNextWorkoutLoadAtRef.current = Date.now();
    } catch {
      // A preview widget failing to load isn't worth a screen-level error --
      // it keeps what it last showed (nothing, if it never loaded) until the
      // next focus reads it again, same as a missing badge count above.
    } finally {
      setNextSettled(true);
    }
  }, [userId, activeWorkoutSplitId, setNextPlan]);

  // Runs as soon as the active split becomes known, not just on the next
  // focus event -- activeWorkoutSplitId arrives asynchronously (it comes
  // from ProfileProvider's own fetch), so without this the widget would
  // stay absent through Feed's very first mount until the user left and
  // came back. A plain effect, not folded into the focus-listener effect
  // below, so this reactivity never touches that effect's own
  // subscribe/unsubscribe lifecycle.
  useEffect(() => {
    void loadNextWorkout();
  }, [loadNextWorkout]);

  // loadNextWorkout is deliberately read via a ref, not a dependency, here:
  // its own identity changes whenever activeWorkoutSplitId changes (see
  // above), which would otherwise make this effect resubscribe to
  // navigation's focus event every time that happens -- a real focus
  // listener doesn't refire just from resubscribing, but it's still a
  // needless churn this avoids entirely. The ref always calls the latest
  // version, so a real focus event still reloads with current values.
  const loadNextWorkoutRef = useRef(loadNextWorkout);
  loadNextWorkoutRef.current = loadNextWorkout;

  // A workout that is still open is shown here, so reopening the app finds it (it is never
  // cancelled by the app itself). Tapping it resumes it. It starts from what's known (Feed's own
  // last check, or the live workout itself as it opened -- feed/liveWorkoutMemory.ts), so a
  // workout going shows at once, never "start your next workout" first.
  const [liveWorkout, setLiveWorkout] = useState<WorkoutSummary | null>(shown.liveWorkout ?? null);
  // Group workouts you are in, and live sessions a trainer is running, are listed too, so
  // nothing that is open is ever missing from the dashboard.
  const [liveGroups, setLiveGroups] = useState<GroupSummary[]>(shown.liveGroups ?? []);
  const [liveSessions, setLiveSessions] = useState<TrainerOpenSession[]>(shown.liveSessions ?? []);
  // Whether it's known what's open: until then the next workout isn't offered, in case one is.
  const [liveKnown, setLiveKnown] = useState(shown.liveWorkout !== undefined);
  const loadLiveWorkout = useCallback(async () => {
    if (!userId) return;
    // Three independent checks, run concurrently -- none needs the others' result. Each
    // is deferred into its own `.then` so a failure, including the call itself throwing,
    // is isolated to that one entry and never stops the other two from settling.
    const [workoutResult, groupsResult, sessionsResult] = await Promise.allSettled([
      Promise.resolve().then(() => fetchActiveWorkout(userId)),
      Promise.resolve().then(() => (accessToken ? listGroups(accessToken) : [])),
      Promise.resolve().then(() => fetchMyOpenLiveSessions(userId)),
    ]);
    const workout = workoutResult.status === 'fulfilled' ? workoutResult.value : null;
    const groups = groupsResult.status === 'fulfilled' ? groupsResult.value : [];
    const sessions = sessionsResult.status === 'fulfilled' ? sessionsResult.value : [];
    // The Lock Screen workout card ends if its workout isn't open any more -- only when both
    // checks came back, so a failed one never ends a card for a workout that's still going.
    if (workoutResult.status === 'fulfilled' && groupsResult.status === 'fulfilled') {
      void endClosedWorkoutActivities([
        ...(workout ? [`workout:${workout.id}`] : []),
        ...groups.map((group) => `group:${group.id}`),
      ]);
    }
    setLiveWorkout(workout);
    setLiveGroups(groups);
    setLiveSessions(sessions);
    setLiveKnown(true);
    rememberLiveWorkout(userId, workout);
    rememberShown(userId, 'feed.liveGroups', groups);
    rememberShown(userId, 'feed.liveSessions', sessions);
  }, [userId, accessToken]);
  // Everything open right now, most personal first. The first takes the place of the next
  // workout as Feed's hero, with Resume; any others are Live now cards under it.
  // `url` is where the Next Workout widget's Resume opens the app (navigation/linking.ts).
  const liveEntries: {
    testID: string;
    title: string;
    kind: string;
    startedAt: string | null;
    url: string;
    onPress: () => void;
  }[] = [
    ...(liveWorkout
      ? [
          {
            testID: 'feed-live-workout',
            title: liveWorkout.name,
            kind: 'Your workout',
            startedAt: liveWorkout.performedAt,
            url: `progresso://workouts/${liveWorkout.id}/live`,
            onPress: () => navigation.navigate('ActiveWorkout', { workoutId: liveWorkout.id }),
          },
        ]
      : []),
    ...(liveGroups.length === 1
      ? [
          {
            testID: `feed-live-group-${liveGroups[0].id}`,
            title: liveGroups[0].name,
            kind: 'Group workout',
            startedAt: liveGroups[0].startedAt,
            url: `progresso://groups/${liveGroups[0].id}`,
            onPress: () => navigation.navigate('GroupSession', { groupId: liveGroups[0].id }),
          },
        ]
      : liveGroups.length > 1
        ? [
            {
              testID: 'feed-live-groups',
              title: `${liveGroups.length} group workouts`,
              kind: 'Open Group Workouts to choose one',
              startedAt: null,
              url: 'progresso://feed',
              onPress: () => navigation.navigate('Groups'),
            },
          ]
        : []),
    ...liveSessions.map((session) => ({
      testID: `feed-live-session-${session.workoutId}`,
      title: session.clientName,
      kind: 'Live session with your client',
      startedAt: session.startedAt,
      url: 'progresso://feed',
      onPress: () =>
        navigation.navigate('TrainerLiveWorkout', {
          workoutId: session.workoutId,
          clientId: session.clientId,
          clientName: session.clientName,
          startedAt: session.startedAt,
        }),
    })),
  ];
  const [liveHero, ...moreLive] = liveEntries;
  // Whether the next split day is known -- or that there's no split -- so a missing one is never
  // mistaken for "no split" while it's still being read.
  const nextKnown = !themeLoading && (activeWorkoutSplitId === null || nextLoaded);
  const showNextWorkout = nextPlan !== null && liveKnown && liveEntries.length === 0;
  // No next day to show (no split, or a split with no days): the same hero, to start any workout.
  const showStartWorkout = nextPlan === null && nextKnown && liveKnown && liveEntries.length === 0;
  const noNextDayLine =
    activeWorkoutSplitId === null ? 'No split chosen yet' : 'Your split has no days yet';

  // The Next Workout widget shows what Feed's hero does, once Feed knows: what's open, and, with
  // nothing open, the next day of the split (or that there's no split).
  const heroTitle = liveHero?.title;
  const heroKind = liveHero?.kind;
  const heroStartedAt = liveHero?.startedAt ?? null;
  const heroUrl = liveHero?.url;
  const handNextWorkoutToWidget = useCallback(() => {
    if (!liveKnown || (heroTitle === undefined && !nextKnown)) return;
    void showNextWorkoutWidget(
      heroTitle !== undefined && heroKind !== undefined && heroUrl !== undefined
        ? { title: heroTitle, kind: heroKind, startedAt: heroStartedAt, url: heroUrl }
        : null,
      nextPlan,
    );
  }, [liveKnown, nextKnown, heroTitle, heroKind, heroStartedAt, heroUrl, nextPlan]);
  useEffect(handNextWorkoutToWidget, [handNextWorkoutToWidget]);
  // Each time Feed is shown, the widget is handed what Feed knows at once -- before the checks
  // below come back, which hand it over again if anything changed.
  const handNextWorkoutToWidgetRef = useRef(handNextWorkoutToWidget);
  handNextWorkoutToWidgetRef.current = handNextWorkoutToWidget;
  const loadLiveWorkoutRef = useRef(loadLiveWorkout);
  loadLiveWorkoutRef.current = loadLiveWorkout;

  useEffect(() => {
    const unsubscribe = navigation.addListener('focus', () => {
      // Your own feed items and the live-workout/group/session check are never gated:
      // the first is exactly what a one-hop edit-and-return (finish a workout, edit a
      // past workout) changes, and the second must always be current.
      // Friends' activity, the notification/goal badges, and the next-workout preview
      // only change from elsewhere (someone else's activity, a notification you acted
      // on minutes ago, a split you edited) -- not from anything reachable in one hop
      // from here -- so a short-lived cache is safe; skipping a reload that only
      // happened a few seconds ago is the whole point of switching tabs quickly.
      void load();
      if (isStale(lastFriendsLoadAtRef.current)) void loadFriends();
      // Back from the Notification Centre (one hop, and it clears the counter): no wait.
      if (centreOpenedSince(userId, lastBadgeLoadAtRef.current)) {
        setPendingRequestCount(0);
        void loadNotificationBadgeCount();
      } else if (isStale(lastBadgeLoadAtRef.current)) {
        void loadNotificationBadgeCount();
      }
      if (isStale(lastNextWorkoutLoadAtRef.current)) {
        void loadNextWorkoutRef.current();
        // A trainer may have set their split since (trainer/clientSplit.ts): if it moved, the
        // shared profile changes and the next workout is read again for it.
        void syncActiveSplitRef.current?.();
      }
      void loadLiveWorkoutRef.current();
      void refreshStepsRef.current();
      handNextWorkoutToWidgetRef.current();
    });
    return unsubscribe;
  }, [navigation, load, loadFriends, loadNotificationBadgeCount, userId]);

  async function handleLoadMore() {
    if (!userId || loadingMore || !hasMore) return;
    setLoadingMore(true);
    try {
      const next = page + 1;
      const result = await fetchFeedItems(userId, next);
      // Merge and re-sort rather than assume the new page is strictly
      // older than everything already shown -- correct even if a workout
      // was logged with a backdated date.
      setItems((prev) =>
        [...prev, ...result.items].sort(
          (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
        ),
      );
      setHasMore(result.hasMore);
      setPage(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load more of your feed');
    } finally {
      setLoadingMore(false);
    }
  }

  async function handleLoadMoreFriends() {
    if (!accessToken || friendsLoadingMore || !friendsHasMore) return;
    setFriendsLoadingMore(true);
    try {
      const next = friendsPage + 1;
      const result = await fetchFriendsFeed(accessToken, next);
      setFriendsItems((prev) =>
        [...prev, ...result.items].sort(
          (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
        ),
      );
      setFriendsHasMore(result.hasMore);
      setFriendsPage(next);
    } catch (err) {
      setFriendsError(
        err instanceof Error ? err.message : 'Failed to load more of your friends feed',
      );
    } finally {
      setFriendsLoadingMore(false);
    }
  }

  const byline = displayName ?? username ?? 'You';
  const ownPeak = useOwnRankPeak();

  const mineDisplayItems: DisplayItem[] = items.map((item) => ({
    key: item.id,
    kind: 'workout',
    timestamp: item.timestamp,
    authorName: byline,
    avatarUrl,
    rankPeak: ownPeak,
    onPress: () => navigation.navigate('WorkoutDetail', { workoutId: item.workout.id }),
    // Comments open in a sheet over Feed, ready to type -- never the whole workout's page.
    onComments: () => setCommentsFor(item.workout.id),
    workout: feedCardWorkout(item.workout),
  }));

  const friendsDisplayItems: DisplayItem[] = friendsItems.map((item) => ({
    key: item.id,
    kind: 'workout',
    timestamp: item.timestamp,
    authorName:
      item.author.displayName ?? (item.author.username ? `@${item.author.username}` : 'Someone'),
    avatarUrl: item.author.avatarUrl,
    rankPeak: item.author.rankPeak,
    onPress: () =>
      navigation.navigate('WorkoutDetail', {
        workoutId: item.workout.id,
        authorId: item.author.id,
      }),
    onAuthorPress: () => navigation.navigate('PersonProfile', { userId: item.author.id }),
    onComments: () => setCommentsFor(item.workout.id),
    workout: feedCardWorkout(item.workout),
  }));

  const displayItems = [...mineDisplayItems, ...friendsDisplayItems].sort(
    (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
  );
  // Each card's likes and comments, read whenever the cards change.
  const social = useSocialSummaries(
    displayItems.map((item) => item.workout.id),
    'feed.social',
  );
  const accent = useAppTheme().accent;
  // A card comes in with its likes and comments, never before them (Harbir, 2026-12-05:
  // "everything should be in sync") -- a read that hangs is waited out (SOCIAL_WAIT_MS).
  const syncedItems = displayItems.filter((item) => social.known(item.workout.id));
  // Both sources load together on every focus (see the effect above), so
  // the very first load is "in progress" until both have settled at least
  // once -- same reasoning useSignedInResource's own loading flag uses.
  const initialLoading = loading || friendsLoading;

  // The page shows all at once: the first time it opens in a session, its placeholders stay
  // until everything is in -- your workouts and friends', the live check, the next workout and
  // the likes on the cards -- or a few seconds pass (useShowAllAtOnce), so one
  // slow part never holds the rest back for long. Reopened -- or with a workout going, noted as it opened
  // -- it starts from what it last showed, at once.
  const startsKnown = shown.feed !== undefined || Boolean(shown.liveWorkout);
  const nextDone = !themeLoading && (activeWorkoutSplitId === null || nextSettled);
  const settled = startsKnown || (!initialLoading && liveKnown && nextDone && social.loaded);
  const showPage = useShowAllAtOnce(settled);
  // Feed's one hero -- a workout going, the next split day, or Start a Workout with no split (or
  // none of its days) -- carries the greeting and today's steps across its top.
  const heroShown =
    showPage &&
    (liveHero !== undefined || (showNextWorkout && nextPlan !== null) || showStartWorkout);
  // The greeting, with today's steps on its right lined up with its two lines -- in the hero, or on
  // its own while there's none.
  const greeting = (inCard: boolean) => (
    <FeedGreeting
      displayName={displayName}
      inCard={inCard}
      aside={(headlineHeight) => (
        <DailyStepsWidget
          steps={steps}
          headlineHeight={headlineHeight}
          // Health's tab while it's in the app; while it's hidden, only Connect does anything.
          onOpen={
            HEALTH_TAB_OPEN
              ? () => goToSection(navigation, 'ProgressOverview', { section: 'Health' })
              : steps.access === 'notAsked'
                ? connectSteps
                : undefined
          }
          openLabel={HEALTH_TAB_OPEN ? 'Opens your steps.' : 'Connects Apple Health.'}
        />
      )}
    />
  );
  // Opening the app, the launch mark waits for this first page and fades straight into it
  // (lib/launchHold.ts) -- today's steps in too (or known not to come), so nothing beside the
  // greeting comes in after.
  const stepsIn =
    steps.access === 'unavailable' ||
    steps.access === 'notAsked' ||
    steps.steps !== null ||
    steps.failure !== null;
  useReleaseLaunch(showPage && stepsIn);
  // The first time the page fills in this session -- from the launch mark or its placeholders --
  // its cards rise in one after another (RiseIn); reopened, they're simply there.
  const [risesIn] = useState(!startsKnown);
  // Feed's first-time tutorial, once the page is in.
  useOfferTutorial('feed', showPage);
  // Graceful degradation, same philosophy as feedQueries.ts's own
  // degrade-to-empty-page on failure: a failure on one source only blocks
  // the whole screen if there's genuinely nothing else to show; otherwise
  // this quietly shows whatever the other source returned.
  const blockingError = displayItems.length === 0 ? (error ?? friendsError) : null;
  const hasMoreOfEither = hasMore || friendsHasMore;
  const loadingMoreEither = loadingMore || friendsLoadingMore;
  // What's new in NotificationsScreen: unread notifications plus its two setup
  // reminders, each until it's been shown there. Stale-muscle-group insights are deliberately not
  // counted here -- computing those needs the user's whole exercise
  // history, real weight to add to every Feed focus just for a badge
  // number, whereas activeWorkoutSplitId is already free (useProgressTheme)
  // and nutrition goals is one lightweight row fetch.
  const reminderCounts = (reminder: CentreReminder, showing: boolean) =>
    showing && remindersSeen !== null && !remindersSeen.has(reminder) ? 1 : 0;
  const notificationBadgeCount =
    pendingRequestCount +
    reminderCounts('no-split', activeWorkoutSplitId === null) +
    reminderCounts('no-nutrition-goals', nutritionGoalsMissing);

  function retryAll() {
    void load();
    void loadFriends();
    void loadLiveWorkout();
  }

  async function handleLoadMoreAll() {
    await Promise.all([handleLoadMore(), handleLoadMoreFriends()]);
  }

  // Pulled down: everything Feed reads, read again at once -- past the 45s gate, since it's
  // asked for -- and the likes on the rows with it.
  const [refreshing, setRefreshing] = useState(false);
  // The page's scroll, followed on the native thread: the bar's hairline coming in once the page
  // is under it, and the lights a pull turns on (each with a tick).
  const scrollY = useRef(new Animated.Value(0)).current;
  const pullHaptics = useLightsRefreshHaptics();
  async function handleRefresh() {
    setRefreshing(true);
    try {
      await Promise.all([
        load(),
        loadFriends(),
        loadLiveWorkout(),
        loadNotificationBadgeCount(),
        loadNextWorkout(),
        steps.refresh(),
        social.refresh(),
      ]);
    } finally {
      setRefreshing(false);
    }
  }

  return (
    <Screen
      rollout={false}
      scrollTestID="feed-scroll"
      contentContainerStyle={styles.content}
      testID="feed-screen"
      scrollY={scrollY}
      scrollHandlers={pullHaptics}
      pullIndicator={
        OWN_REFRESH ? (
          <LightsRefreshIndicator
            testID="feed-refresh-lights"
            scrollY={scrollY}
            refreshing={refreshing}
          />
        ) : null
      }
      refreshControl={
        <RefreshControl
          testID="feed-refresh"
          refreshing={refreshing}
          onRefresh={() => void handleRefresh()}
          // On iPhone the lights are the spinner (the system's is hidden, not removed: it still
          // does the pull, holds the room open and tells VoiceOver).
          tintColor={OWN_REFRESH ? 'transparent' : colors.textMuted}
        />
      }
      header={
        <AppHeader
          testID="feed-header"
          // No title (Harbir's call): the tab bar already says where you are.
          large
          scrollY={scrollY}
          // The side menu's button on the left, + and the bell on the right (Harbir's pick).
          menu
          menuTutorialTarget="feed.menu"
          titleContent={workspace?.isTrainer ? <WorkspaceSwitcher /> : undefined}
          rightAction={{
            icon: 'plus',
            onPress: () => setQuickActionsOpen(true),
            accessibilityLabel: 'Quick actions',
            testID: 'feed-quick-actions',
            tutorialTarget: 'feed.quick',
          }}
          rightAction2={{
            icon: 'bell',
            onPress: () => navigation.navigate('Notifications'),
            accessibilityLabel: 'Notifications',
            testID: 'feed-notifications',
            badgeCount: notificationBadgeCount,
            tutorialTarget: 'feed.notifications',
          }}
        />
      }
    >
      <BubbleMenu
        testID="feed-quick-actions-sheet"
        visible={quickActionsOpen}
        onClose={() => setQuickActionsOpen(false)}
      >
        <BubbleMenuRow
          testID="feed-quick-action-start-workout"
          icon="activity"
          label="Start Workout"
          onPress={() => {
            setQuickActionsOpen(false);
            navigation.navigate('NewWorkout');
          }}
        />
        {hasNutrition ? (
          <BubbleMenuRow
            testID="feed-quick-action-log-food"
            icon="coffee"
            label="Log Food"
            onPress={() => {
              setQuickActionsOpen(false);
              navigation.navigate('FoodLibrary');
            }}
          />
        ) : null}
      </BubbleMenu>

      {/* No hero to sit in (still being read): the greeting on its own. */}
      {showPage && !heroShown ? greeting(false) : null}

      {!showPage ? <SkeletonCards testID="feed-loading" heights={[280, 220, 220]} /> : null}

      <RiseInGroup>
        {showPage && liveHero ? (
          <Arrive rises={risesIn}>
            <FeedHeroCard
              testID={liveHero.testID}
              greeting={greeting(true)}
              status="live"
              title={liveHero.title}
              detail={
                liveHero.startedAt
                  ? `${liveHero.kind} · started ${startedTime(liveHero.startedAt)}`
                  : liveHero.kind
              }
              actionLabel="Resume Workout"
              onPress={liveHero.onPress}
              accessibilityLabel={`${liveHero.title}, ${liveHero.kind}. Workout in progress. Resume`}
            />
          </Arrive>
        ) : null}

        {(showPage ? moreLive : []).map((entry) => (
          <Arrive key={entry.testID} rises={risesIn}>
            <LiveNowCard
              testID={entry.testID}
              title={entry.title}
              subtitle={entry.kind}
              onPress={entry.onPress}
            />
          </Arrive>
        ))}

        {showPage && showNextWorkout && nextPlan ? (
          <Arrive rises={risesIn}>
            <TutorialTarget id="feed.next">
              <FeedHeroCard
                testID="feed-next-workout"
                greeting={greeting(true)}
                status="next"
                title={nextPlan.day.name}
                // Its muscles -- never the day before it (Harbir's call, 2026-12-05).
                detail={
                  nextPlan.day.muscleGroups.length > 0
                    ? musclesLabel(nextPlan.day)
                    : "Let's get started"
                }
                preview={nextPreview}
                unit={weightUnit}
                actionLabel="Start Workout"
                onPress={() => navigation.navigate('NewWorkout')}
                accessibilityLabel={`Next workout: ${nextPlan.day.name}${
                  nextPlan.day.muscleGroups.length > 0 ? `, ${musclesLabel(nextPlan.day)}` : ''
                }`}
              />
            </TutorialTarget>
          </Arrive>
        ) : null}

        {showPage && showStartWorkout ? (
          <Arrive rises={risesIn}>
            <TutorialTarget id="feed.next">
              <FeedHeroCard
                testID="feed-start-workout"
                greeting={greeting(true)}
                title="Start a Workout"
                detail={noNextDayLine}
                actionLabel="Start Workout"
                onPress={() => navigation.navigate('NewWorkout')}
                accessibilityLabel={`Start a workout. ${noNextDayLine}`}
              />
            </TutorialTarget>
          </Arrive>
        ) : null}

        {!showPage ? null : blockingError ? (
          <ErrorState testID="feed-error" message={blockingError} onRetry={retryAll} />
        ) : initialLoading ? (
          <SkeletonCards testID="feed-loading" heights={[220, 220]} />
        ) : displayItems.length === 0 ? (
          <Arrive rises={risesIn}>
            <TutorialTarget id="feed.activity">
              <View testID="feed-empty">
                <Card testID="feed-empty-actions">
                  <ListRow
                    testID="feed-empty-action-find-people"
                    icon="search"
                    title="Find People to Follow"
                    subtitle="See their workouts here too"
                    onPress={() => navigation.navigate('FindPeople')}
                  />
                  {hasNutrition ? (
                    <ListRow
                      testID="feed-empty-action-log-food"
                      icon="coffee"
                      title="Log Food"
                      subtitle="Search or scan something you ate"
                      onPress={() => navigation.navigate('FoodLibrary')}
                      divider
                    />
                  ) : null}
                </Card>
              </View>
            </TutorialTarget>
          </Arrive>
        ) : (
          <TutorialTarget id="feed.activity">
            <View testID="feed-activity">
              {syncedItems.map((item) => (
                <Arrive key={item.key} rises={risesIn}>
                  <WorkoutFeedCard
                    divider
                    idPrefix="feed-item-workout"
                    workout={item.workout}
                    authorName={item.authorName}
                    avatarUrl={item.avatarUrl}
                    rankPeak={item.rankPeak}
                    timestamp={item.timestamp}
                    weightUnit={weightUnit}
                    onPress={item.onPress}
                    onAuthorPress={item.onAuthorPress}
                    social={
                      social.summaries[item.workout.id]
                        ? {
                            summary: social.summaries[item.workout.id]!,
                            onToggleLike: () => void social.toggleLike(item.workout.id),
                            onComments: item.onComments,
                            accentColor: accent.accent,
                          }
                        : undefined
                    }
                  />
                </Arrive>
              ))}

              {hasMoreOfEither ? (
                <TextButton
                  testID="feed-load-more"
                  label="Load More"
                  loading={loadingMoreEither}
                  onPress={handleLoadMoreAll}
                />
              ) : null}
            </View>
          </TutorialTarget>
        )}
      </RiseInGroup>

      <CommentsSheet
        workoutId={commentsFor}
        onClose={() => {
          setCommentsFor(null);
          void social.refresh();
        }}
        onOpenPerson={(userId) => {
          setCommentsFor(null);
          navigation.navigate('PersonProfile', { userId });
        }}
        accentColor={accent.accent}
        onAccentColor={accent.onAccent}
      />
    </Screen>
  );
}

/** A part of the page that rises in with the rest on the page's first fill (RiseIn); else itself. */
function Arrive({ rises, children }: { rises: boolean; children: ReactNode }) {
  return rises ? <RiseIn>{children}</RiseIn> : <>{children}</>;
}
