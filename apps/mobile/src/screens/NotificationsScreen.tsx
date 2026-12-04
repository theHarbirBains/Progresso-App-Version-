import { useCallback, useEffect, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { Alert, Pressable, View, type HostInstance } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useAuth } from '../auth/AuthProvider';
import { AppHeader } from '../design/AppHeader';
import { Avatar } from '../design/Avatar';
import { PrimaryButton, SecondaryButton, TextButton } from '../design/Button';
import { EmptyState } from '../design/EmptyState';
import { ErrorState } from '../design/ErrorState';
import { haptic } from '../design/haptics';
import { useInView } from '../design/useInView';
import { ListRow } from '../design/ListRow';
import { Screen } from '../design/Screen';
import { foldSmoothly } from '../design/smoothLayout';
import { Text } from '../design/Text';
import { colors } from '../design/theme';
import { useAppTheme } from '../theme/appThemeContext';
import {
  listNotifications,
  markNotificationsRead,
  respondToFollowRequest,
  sendFollowRequest,
  type AppNotification,
} from '../lib/api';
import { setAppBadge } from '../lib/pushNotifications';
import { useReduceMotionPreference } from '../navigation/navigationTransitions';
import { UnreadLight } from '../notifications/UnreadLight';
import { FollowButton } from '../social/FollowButton';
import type { RootStackScreenProps } from '../navigation/types';
import {
  computeStaleMuscleGroups,
  type StaleMuscleGroup,
} from '../notifications/muscleGroupFreshness';
import { fetchNutritionGoals } from '../nutrition/nutritionGoalQueries';
import { useProgressTheme } from '../progress/useProgressTheme';
import { formatCardDate } from '../workouts/workoutFormat';
import { fetchAllExerciseHistory } from '../workouts/allExerciseHistoryQueries';
import { notificationsStyles as styles } from './notificationsStyles';
import { SkeletonRows } from '../design/Skeleton';

type Props = RootStackScreenProps<'Notifications'>;

/** Mark All as Read's lights go out one after another, this far apart -- and all within this. */
const CASCADE_STEP_MS = 45;
const CASCADE_MAX_MS = 360;

/** How a notification's sender is named on its avatar: their name, @username, or "Someone". */
function actorName(item: AppNotification): string {
  const actor = item.actor;
  return actor?.displayName ?? (actor?.username ? `@${actor.username}` : 'Someone');
}

/** Why a notification can't be opened any more, or null where it can. */
function unavailableMessage(item: AppNotification): string | null {
  if (item.available) return null;
  switch (item.type) {
    case 'workout_like':
    case 'workout_comment':
      return 'This workout has been deleted, or is no longer shared with you.';
    case 'workout_invite':
      return item.inviteStatus === 'expired'
        ? 'This invitation has expired: the workout has finished.'
        : 'This invitation is no longer open.';
    case 'invite_answer':
      return 'This live workout has finished.';
    case 'follow_request':
      return 'This follow request was withdrawn.';
    default:
      return 'This account is no longer on Progresso.';
  }
}

/**
 * The bell's destination: two honest, real sections -- no fake "notification
 * center" placeholder (see CLAUDE.md, real notification delivery doesn't
 * exist yet). "Insights" is computed entirely client-side from the user's
 * own data, a same-user read with no cross-user trust concern: stale-muscle-
 * group cards from workout history (same data/attribution Progress's Muscle
 * Group view already uses -- see muscleGroupFreshness.ts), plus two simple
 * setup reminders -- no active workout split (activeWorkoutSplitId, via
 * useProgressTheme -- the same source WorkoutSplitsScreen reads) and no
 * nutrition goals saved yet (fetchNutritionGoals returning a null calories
 * field, i.e. no row) -- each tapping straight into the screen that fixes
 * it. "Activity" is their social notifications as the server recorded them
 * (GET /notifications -- the same records, in the same words, their pushes
 * come from): follow requests (Accept and Reject, then Follow Back), requests
 * accepted, new followers, workout invitations and their answers, likes
 * (grouped by workout) and comments -- unread ones with a light, read as soon
 * as they've been on screen (Harbir's call, 2026-12-03: no need to tap Mark
 * All as Read -- scrolled past, it's read), a tap marking one read and opening
 * it (or saying why it can't be: a workout deleted, an invitation expired),
 * and Mark All as Read for the ones further down. Find People's Requests tab is
 * still the full list of requests.
 *
 * Meet Day (section 6, Harbir's pick): rows reaching the screen's edges on
 * hairlines, no cards -- For You (the insights, each with a plain glyph, no
 * circle), then New (what was unread as the page was read) and Earlier. An
 * unread row has a small light of the accent at its left and brighter words;
 * Accept / Reject and Follow Back are small buttons on the row. Lights out on
 * read: a light fades as its row is read, and Mark All as Read puts them out
 * top to bottom with one soft tick. Accepting is a success tap.
 */
/** How long after a row is seen it's read -- with any others seen meanwhile, in one request. */
const SEEN_BATCH_MS = 300;

export function NotificationsScreen({ navigation }: Props) {
  const { user, session } = useAuth();
  const userId = user?.id ?? '';
  const accessToken = session?.access_token;
  const { activeWorkoutSplitId, themeLoading } = useProgressTheme();

  const [staleGroups, setStaleGroups] = useState<StaleMuscleGroup[]>([]);
  const [nutritionGoalsMissing, setNutritionGoalsMissing] = useState(false);
  const [insightsLoading, setInsightsLoading] = useState(true);
  const [insightsError, setInsightsError] = useState<string | null>(null);

  const [activity, setActivity] = useState<AppNotification[]>([]);
  // What was unread as the activity was read: New, until it's read again.
  const [freshIds, setFreshIds] = useState<Set<string>>(new Set());
  // How long each light waits before going out (Mark All's cascade).
  const [lightDelays, setLightDelays] = useState<Record<string, number>>({});
  // Followed back from here this visit: their row keeps the button, now Requested or Following.
  const [followedBack, setFollowedBack] = useState<Set<string>>(new Set());
  const reduceMotion = useReduceMotionPreference();
  const [unread, setUnread] = useState(0);
  const [activityLoading, setActivityLoading] = useState(true);
  const [activityError, setActivityError] = useState<string | null>(null);
  const accent = useAppTheme().accent.accent;

  // Keyed by followId -- disables just that card's buttons while its
  // accept/reject is in flight, same pattern as FindPeopleScreen.
  const [pending, setPending] = useState<Record<string, boolean>>({});

  const loadInsights = useCallback(async () => {
    if (!userId) return;
    setInsightsLoading(true);
    setInsightsError(null);
    try {
      const [history, goals] = await Promise.all([
        // Every session counts toward when a muscle was trained, bodyweight and timed too.
        fetchAllExerciseHistory(userId, { allTypes: true }),
        fetchNutritionGoals(userId),
      ]);
      setStaleGroups(computeStaleMuscleGroups(history));
      setNutritionGoalsMissing(goals.calories === null);
    } catch (err) {
      setInsightsError(err instanceof Error ? err.message : 'Failed to load insights');
    } finally {
      setInsightsLoading(false);
    }
  }, [userId]);

  const loadActivity = useCallback(async () => {
    if (!accessToken) return;
    setActivityLoading(true);
    setActivityError(null);
    try {
      const read = await listNotifications(accessToken);
      setActivity(read.notifications);
      setFreshIds(new Set(read.notifications.filter((item) => !item.read).map((item) => item.id)));
      setLightDelays({});
      setUnread(read.unread);
      void setAppBadge(read.unread);
    } catch (err) {
      setActivityError(err instanceof Error ? err.message : 'Failed to load activity');
    } finally {
      setActivityLoading(false);
    }
  }, [accessToken]);

  useEffect(() => {
    const unsubscribe = navigation.addListener('focus', () => {
      void loadInsights();
      void loadActivity();
    });
    return unsubscribe;
  }, [navigation, loadInsights, loadActivity]);

  // Unread rows seen on screen, read together a moment later (one request for a screenful).
  const seenRef = useRef<Set<string>>(new Set());
  const seenTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const noteSeen = useCallback((id: string) => {
    seenRef.current.add(id);
    if (seenTimer.current) return;
    seenTimer.current = setTimeout(() => {
      seenTimer.current = null;
      const ids = [...seenRef.current];
      seenRef.current.clear();
      markReadRef.current(ids);
    }, SEEN_BATCH_MS);
  }, []);
  useEffect(
    () => () => {
      if (seenTimer.current) clearTimeout(seenTimer.current);
    },
    [],
  );
  // Rows are read only while the page is the one showing.
  const [focused, setFocused] = useState(true);
  useEffect(() => {
    const offFocus = navigation.addListener('focus', () => setFocused(true));
    const offBlur = navigation.addListener('blur', () => setFocused(false));
    return () => {
      offFocus();
      offBlur();
    };
  }, [navigation]);

  /** Marks these read on screen at once, then on the server; the badge follows. */
  function markRead(ids: string[]) {
    if (!accessToken || ids.length === 0) return;
    // Only what's still unread: a row seen and tapped at once is read once.
    const unreadIds = new Set(activity.filter((item) => !item.read).map((item) => item.id));
    ids = ids.filter((id) => unreadIds.has(id));
    if (ids.length === 0) return;
    setActivity((prev) =>
      prev.map((item) => (ids.includes(item.id) ? { ...item, read: true } : item)),
    );
    setUnread((count) => Math.max(0, count - ids.length));
    markNotificationsRead(accessToken, ids)
      .then((result) => {
        setUnread(result.unread);
        void setAppBadge(result.unread);
      })
      .catch(() => {});
  }

  const markReadRef = useRef(markRead);
  markReadRef.current = markRead;

  function markAllRead() {
    if (!accessToken) return;
    // Lights out, top to bottom, with one soft tick.
    const lit = [
      ...activity.filter((item) => freshIds.has(item.id)),
      ...activity.filter((item) => !freshIds.has(item.id)),
    ].filter((item) => !item.read);
    setLightDelays(
      Object.fromEntries(
        lit.map((item, index) => [item.id, Math.min(index * CASCADE_STEP_MS, CASCADE_MAX_MS)]),
      ),
    );
    haptic('selection');
    setActivity((prev) => prev.map((item) => ({ ...item, read: true })));
    setUnread(0);
    void setAppBadge(0);
    markNotificationsRead(accessToken)
      .then((result) => {
        setUnread(result.unread);
        void setAppBadge(result.unread);
      })
      .catch(() => {});
  }

  /** A tap: read, then what it's about -- or why that's gone. */
  function openNotification(item: AppNotification) {
    if (!item.read) markRead([item.id]);
    const gone = unavailableMessage(item);
    if (gone) {
      Alert.alert('Not available', gone);
      return;
    }
    switch (item.type) {
      case 'workout_like':
      case 'workout_comment':
        if (item.workoutId) {
          navigation.navigate('WorkoutDetail', {
            workoutId: item.workoutId,
            focusComments: item.type === 'workout_comment',
          });
        }
        return;
      case 'workout_invite':
        navigation.navigate('Groups');
        return;
      case 'invite_answer':
        if (item.groupId) navigation.navigate('GroupSession', { groupId: item.groupId });
        return;
      default:
        if (item.actor) navigation.navigate('PersonProfile', { userId: item.actor.id });
    }
  }

  async function handleAccept(item: AppNotification) {
    if (!accessToken || !item.followId) return;
    const followId = item.followId;
    setPending((p) => ({ ...p, [followId]: true }));
    try {
      await respondToFollowRequest(accessToken, followId, 'accept');
      // The request stays, now a follower -- to follow back from right here. Accepting is a
      // success, and its buttons fold into Follow Back.
      haptic('success');
      foldSmoothly(reduceMotion);
      setActivity((prev) =>
        prev.map((entry) =>
          entry.id === item.id ? { ...entry, followStatus: 'accepted', read: true } : entry,
        ),
      );
      if (!item.read) markRead([item.id]);
    } catch (err) {
      setActivityError(err instanceof Error ? err.message : 'Failed to accept request');
    } finally {
      setPending((p) => ({ ...p, [followId]: false }));
    }
  }

  async function handleFollowBack(item: AppNotification) {
    if (!accessToken || !item.actor) return;
    const key = item.id;
    setPending((p) => ({ ...p, [key]: true }));
    try {
      const { status } = await sendFollowRequest(accessToken, item.actor.id);
      setFollowedBack((prev) => new Set(prev).add(key));
      setActivity((prev) =>
        prev.map((entry) => (entry.id === key ? { ...entry, followingBack: status } : entry)),
      );
    } catch (err) {
      setActivityError(err instanceof Error ? err.message : 'Failed to follow back');
    } finally {
      setPending((p) => ({ ...p, [key]: false }));
    }
  }

  async function handleReject(item: AppNotification) {
    if (!accessToken || !item.followId) return;
    const followId = item.followId;
    setPending((p) => ({ ...p, [followId]: true }));
    try {
      await respondToFollowRequest(accessToken, followId, 'reject');
      // Declined: gone from the list (and from the unread count), folding away.
      foldSmoothly(reduceMotion);
      setActivity((prev) => prev.filter((entry) => entry.id !== item.id));
      if (!item.read) setUnread((count) => Math.max(0, count - 1));
    } catch (err) {
      setActivityError(err instanceof Error ? err.message : 'Failed to reject request');
      setPending((p) => ({ ...p, [followId]: false }));
    }
  }

  const hasAnyInsight =
    activeWorkoutSplitId === null || nutritionGoalsMissing || staleGroups.length > 0;

  const nothingAtAll =
    !insightsLoading &&
    !activityLoading &&
    !insightsError &&
    !activityError &&
    !themeLoading &&
    !hasAnyInsight &&
    activity.length === 0;

  // New is what was unread as the page was read; it stays New, its light going out, until the
  // page is read again -- so rows never jump between the two as they're read.
  const fresh = activity.filter((item) => freshIds.has(item.id));
  const earlier = activity.filter((item) => !freshIds.has(item.id));
  const markAllAction =
    unread > 0
      ? { label: 'Mark All as Read', onPress: markAllRead, testID: 'notifications-mark-all-read' }
      : undefined;

  function insightRow(
    testID: string,
    glyph: keyof typeof Feather.glyphMap,
    title: string,
    subtitle: string,
    onPress: () => void,
    index: number,
  ) {
    return (
      <ListRow
        key={testID}
        testID={testID}
        style={[styles.row, index > 0 && styles.divider]}
        onPress={onPress}
        leading={
          <View style={styles.glyph}>
            <Feather name={glyph} size={20} color={colors.textSecondary} />
          </View>
        }
        title={title}
        subtitle={subtitle}
        chevron
      />
    );
  }

  const insightRows: ReactElement[] = [];
  if (activeWorkoutSplitId === null) {
    insightRows.push(
      insightRow(
        'notifications-insight-no-split',
        'layers',
        'Set up a workout split',
        'Pick a split so your training days stay organized',
        () => navigation.navigate('ChooseWorkoutSplit'),
        insightRows.length,
      ),
    );
  }
  if (nutritionGoalsMissing) {
    insightRows.push(
      insightRow(
        'notifications-insight-no-nutrition-goals',
        'target',
        'Set your calorie target',
        'Get a personalized daily calorie and macro goal',
        () => navigation.navigate('NutritionGoals'),
        insightRows.length,
      ),
    );
  }
  for (const group of staleGroups) {
    insightRows.push(
      insightRow(
        `notifications-insight-${group.muscleGroup}`,
        'activity',
        `It's been ${group.daysSince} days since you trained ${group.label}`,
        `Last trained ${formatCardDate(group.lastTrainedAt)}`,
        () => navigation.navigate('NewWorkout'),
        insightRows.length,
      ),
    );
  }

  function activityRow(item: AppNotification, index: number) {
    const followKey = item.followId ?? item.id;
    const isPending = Boolean(pending[followKey] || pending[item.id]);
    const name = actorName(item);
    const showFollowBack =
      (item.type === 'new_follower' ||
        (item.type === 'follow_request' && item.followStatus === 'accepted')) &&
      (item.followingBack !== 'accepted' || followedBack.has(item.id)) &&
      item.actor !== null;
    return (
      <ReadWhenSeen key={item.id} unread={!item.read && focused} onSeen={() => noteSeen(item.id)}>
        <Pressable
          testID={`notifications-activity-${item.id}`}
          onPress={() => openNotification(item)}
          accessibilityRole="button"
          accessibilityLabel={`${item.read ? '' : 'Unread. '}${item.title}. ${item.body}`}
          style={({ pressed }) => [
            styles.row,
            styles.activityRow,
            index > 0 && styles.divider,
            pressed && styles.pressed,
          ]}
        >
          <UnreadLight
            lit={!item.read}
            delay={lightDelays[item.id] ?? 0}
            color={accent}
            style={styles.light}
            testID={`notifications-activity-${item.id}-unread`}
          />
          <Avatar
            uri={item.actor?.avatarUrl ?? null}
            initial={name.replace('@', '').charAt(0).toUpperCase()}
            size={40}
            iconSize={18}
            iconColor={colors.textSecondary}
          />
          <View style={styles.itemBody}>
            <Text style={styles.itemKicker} numberOfLines={1}>
              {item.title}
            </Text>
            <Text
              testID={`notifications-activity-${item.id}-body`}
              style={[styles.itemTitle, item.read && styles.itemTitleRead]}
            >
              {item.body}
            </Text>
            <Text style={styles.itemMeta}>
              {formatCardDate(item.at)}
              {item.type === 'workout_invite' && item.inviteStatus
                ? ` · ${
                    item.inviteStatus === 'invited'
                      ? 'Waiting for you'
                      : item.inviteStatus === 'joined'
                        ? 'Joined'
                        : item.inviteStatus === 'expired'
                          ? 'Expired'
                          : 'Declined'
                  }`
                : ''}
              {item.available ? '' : ' · No longer available'}
            </Text>
            {item.type === 'follow_request' && item.followStatus === 'pending' ? (
              <View style={styles.itemActions}>
                <SecondaryButton
                  testID={`notifications-activity-${item.id}-reject`}
                  label="Reject"
                  size="sm"
                  loading={isPending}
                  onPress={() => handleReject(item)}
                />
                <PrimaryButton
                  testID={`notifications-activity-${item.id}-accept`}
                  label="Accept"
                  size="sm"
                  loading={isPending}
                  onPress={() => handleAccept(item)}
                />
              </View>
            ) : showFollowBack ? (
              <View style={styles.itemActions}>
                <FollowButton
                  testID={`notifications-activity-${item.id}`}
                  followLabel="Follow Back"
                  status={item.followingBack ?? 'none'}
                  loading={isPending}
                  onFollow={() => handleFollowBack(item)}
                />
              </View>
            ) : null}
          </View>
        </Pressable>
      </ReadWhenSeen>
    );
  }

  return (
    <Screen
      scrollTestID="notifications-scroll"
      contentContainerStyle={styles.content}
      header={
        <AppHeader
          title="Notifications"
          onBack={() => navigation.goBack()}
          testID="notifications-header"
        />
      }
    >
      {nothingAtAll ? (
        <View style={styles.gutter}>
          <EmptyState
            testID="notifications-empty"
            title="You're all caught up"
            description="Training reminders and follow activity will show up here."
          />
        </View>
      ) : (
        <>
          {insightsLoading || themeLoading ? (
            <View style={styles.gutter}>
              <SkeletonRows testID="notifications-insights-loading" count={3} />
            </View>
          ) : insightsError ? (
            <View style={styles.gutter}>
              <ErrorState
                testID="notifications-insights-error"
                message={insightsError}
                onRetry={loadInsights}
              />
            </View>
          ) : hasAnyInsight ? (
            <View testID="notifications-for-you">
              <Heading title="For You" />
              {insightRows}
            </View>
          ) : null}

          {activityLoading ? (
            <View style={styles.gutter}>
              <SkeletonRows testID="notifications-activity-loading" count={5} />
            </View>
          ) : activityError ? (
            <View style={styles.gutter}>
              <ErrorState
                testID="notifications-activity-error"
                message={activityError}
                onRetry={loadActivity}
              />
            </View>
          ) : (
            <>
              {fresh.length > 0 ? (
                <View testID="notifications-new">
                  <Heading title="New" action={markAllAction} />
                  {fresh.map(activityRow)}
                </View>
              ) : null}
              {earlier.length > 0 ? (
                <View testID="notifications-earlier">
                  <Heading
                    title={fresh.length > 0 ? 'Earlier' : 'Activity'}
                    action={fresh.length > 0 ? undefined : markAllAction}
                  />
                  {earlier.map(activityRow)}
                </View>
              ) : null}
            </>
          )}
        </>
      )}
    </Screen>
  );
}

/**
 * An unread notification row, read once it's been on screen: at least 60% of it inside the page's
 * viewport at one look (useInView, every 400ms) -- never before it's been measured there, so a row
 * below the fold stays unread until it's scrolled to.
 */
function ReadWhenSeen({
  unread,
  onSeen,
  children,
}: {
  unread: boolean;
  onSeen: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HostInstance>(null);
  const seen = useInView(ref, unread, 0.6, false);
  useEffect(() => {
    if (unread && seen) onSeen();
  }, [unread, seen, onSeen]);
  return (
    <View ref={ref} collapsable={false}>
      {children}
    </View>
  );
}

/** A list's quiet heading, with an action at its right. */
function Heading({
  title,
  action,
}: {
  title: string;
  action?: { label: string; onPress: () => void; testID: string };
}) {
  return (
    <View style={styles.heading}>
      <Text accessibilityRole="header" style={styles.headingText}>
        {title}
      </Text>
      {action ? (
        <TextButton testID={action.testID} label={action.label} onPress={action.onPress} />
      ) : null}
    </View>
  );
}
