import { useRef, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Animated,
  RefreshControl,
  ScrollView,
  TouchableOpacity,
  View,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { AppHeader } from '../design/AppHeader';
import { Avatar } from '../design/Avatar';
import { BottomSheet } from '../design/BottomSheet';
import { TextButton } from '../design/Button';
import { EmptyState } from '../design/EmptyState';
import { ErrorState } from '../design/ErrorState';
import {
  LightsRefreshIndicator,
  OWN_REFRESH,
  useLightsRefreshHaptics,
} from '../design/LightsRefresh';
import { ZoomablePhoto } from '../design/PhotoLightbox';
import { Screen } from '../design/Screen';
import { SkeletonCards } from '../design/Skeleton';
import { Text } from '../design/Text';
import { colors } from '../design/theme';
import { withAlpha } from '../theme/accentColor';
import { UnderlineTabs } from '../design/UnderlineTabs';
import { WorkoutFeedCard } from '../feed/WorkoutFeedCard';
import {
  respondToFollowRequest,
  sendFollowRequest,
  unfollowUser,
  type FollowUser,
  type FriendsFeedItem,
  type PersonProfile,
} from '../lib/api';
import { fromKg } from '../lib/units';
import { useShowAllAtOnce } from '../lib/useShowAllAtOnce';
import type { RootStackScreenProps } from '../navigation/types';
import { useProgressTheme } from '../progress/useProgressTheme';
import type { SplitMuscleGroup } from '../workouts/splitMuscleGroups';
import { formatMonthYear } from '../workouts/workoutFormat';
import { compactNumber } from '../social/compactNumber';
import { RankEmblem } from '../achievements/RankEmblem';
import { rankForPoints } from '../achievements/ranks';
import { CrossFade } from '../design/CrossFade';
import { haptic } from '../design/haptics';
import { RingDraw } from '../design/RingDraw';
import { PICTURE_SHARE, RankFramed } from '../social/RankFrame';
import { StatStrip } from '../design/StatStrip';
import { EmblemGlint } from '../achievements/EmblemGlint';
import { PeopleList, personLabel } from '../social/PeopleList';
import { OwnProfileSheet } from '../social/OwnProfileSheet';
import { PersonActionsSheet } from '../social/PersonActionsSheet';
import { announceBlocked } from '../social/blockEvents';
import { ProfileAchievements } from '../social/ProfileAchievements';
import { ProfileFollowActions } from '../social/ProfileFollowActions';
import { ProfileFollowCounts } from '../social/ProfileFollowCounts';
import { ProfileLifts } from '../social/ProfileLifts';
import { shareProfile } from '../social/shareProfile';
import { TrainingFigures } from '../social/TrainingFigures';
import { TrophyCase } from '../social/TrophyCase';
import { MontageViewer } from '../profile/montage/MontageViewer';
import { ProfileMontage } from '../profile/montage/ProfileMontage';
import { usePersonProfile } from '../social/usePersonProfile';
import { useSocialSummaries } from '../social/useSocialSummaries';
import { TutorialTarget, useOfferTutorial } from '../tutorials/TutorialProvider';
import { personProfileStyles as styles } from '../social/personProfileStyles';
import { confirmUnfollow } from '../social/confirmUnfollow';

type Props = RootStackScreenProps<'PersonProfile'>;
type Tab = 'stats' | 'workouts' | 'prs' | 'achievements';
/** The rank emblem at the profile's top right. */
const RANK_EMBLEM_SIZE = 48;
/** The header's frame: the 72pt picture at its middle, as big as it is without one. */
const PROFILE_FRAME = 72 / PICTURE_SHARE;
const FRAME_INSET = (PROFILE_FRAME - 72) / 2;

/** All the page asks of its screen's navigation -- PersonProfile's, or the You tab's. */
type Navigation = Pick<Props['navigation'], 'navigate' | 'push' | 'goBack' | 'addListener'>;

/**
 * What the You tab brings when it shows your own profile on this page (screens/ProfileScreen.tsx):
 * its own header, your photo to change, and your own figures inside the tabs, under what friends
 * see.
 */
export interface OwnProfile {
  header: ReactNode;
  /** Who you are from the shared profile, so a photo or bio just changed shows at once. */
  identity:
    | (Pick<FollowUser, 'displayName' | 'username' | 'avatarUrl'> & {
        lastName: string | null;
        bio: string | null;
      })
    | null;
  avatar: { onPress: () => void; saving: boolean };
  /** Above the page: a photo that didn't save, say. */
  notices?: ReactNode;
  stats?: ReactNode;
  prs?: ReactNode;
  /** Whether what those read is in, so the page shows all at once. */
  ready: boolean;
}

const TABS: { key: Tab; label: string; icon: keyof typeof Feather.glyphMap }[] = [
  { key: 'stats', label: 'Stats', icon: 'bar-chart-2' },
  { key: 'workouts', label: 'Workouts', icon: 'activity' },
  { key: 'prs', label: 'PRs', icon: 'award' },
  { key: 'achievements', label: 'Achievements', icon: 'star' },
];

/** "Sam" from "Sam Lee", else their @username, else "them". */
function firstName(profile: PersonProfile): string {
  const name = profile.user.displayName?.trim();
  if (name) return name.split(/\s+/)[0] ?? name;
  return profile.user.username ? `@${profile.user.username}` : 'them';
}

/**
 * Someone's profile, after the design Harbir drew: the theme's photo glowing behind the top, where
 * their photo sits in an accent ring beside their name, and "@username · 12 workouts" under it;
 * their bio; "12 followers • 3 following" on one line (on your own, your follow requests between
 * them, when there are any) and the people you follow who follow them too; then Follow /
 * Following at full size with a small Share beside it -- on your own, nothing: Edit Profile and
 * Share Profile are behind the header's "..." -- with Accept and Decline above them when they
 * asked to follow you. For
 * you, or someone who accepted your follow: four figures -- workouts, the last 30 days, records
 * held and everything lifted -- then Stats (where it opens), Workouts (all of them, with likes
 * and comments), PRs (every exercise's best set, each opening its top sets and records) and
 * Achievements (the ones they've earned). Until then, a line saying
 * what following them shows. Report and Block are behind the header's "...". Read every time it
 * opens, the profile and its first workouts together, and shown with their likes all at once.
 */
export function PersonProfileScreen({ route, navigation }: Props) {
  return <PersonProfilePage userId={route.params.userId} navigation={navigation} />;
}

/** Someone's profile page -- or, with `own`, yours as the You tab shows it. */
export function PersonProfilePage({
  userId,
  navigation,
  own,
}: {
  userId: string;
  navigation: Navigation;
  own?: OwnProfile;
}) {
  const { theme, weightUnit } = useProgressTheme();
  const isOwn = own !== undefined;
  // The profile, its workouts and on your own your follow requests, read each time it's in view.
  const {
    accessToken,
    isMine,
    restored,
    profile: fetchedProfile,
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
  } = usePersonProfile({ userId, isOwn, navigation });
  const [actionsOpen, setActionsOpen] = useState(false);
  // Your own, opened like anyone's: Edit Profile and Share Profile behind its "...".
  const [ownMenuOpen, setOwnMenuOpen] = useState(false);
  const [tab, setTab] = useState<Tab>('stats');
  // Which side a tab switched to comes in from: the next one from the right, one before from the left.
  const tabIndex = TABS.findIndex((item) => item.key === tab);
  const lastTabIndex = useRef(tabIndex);
  const tabFrom = useRef<'left' | 'right'>('right');
  if (lastTabIndex.current !== tabIndex) {
    tabFrom.current = tabIndex > lastTabIndex.current ? 'right' : 'left';
    lastTabIndex.current = tabIndex;
  }
  const [liftQuery, setLiftQuery] = useState('');
  const [mutualsOpen, setMutualsOpen] = useState(false);
  // Their montage, playing full screen.
  const [montageOpen, setMontageOpen] = useState(false);

  // Pull to refresh (Harbir's pick): Feed's own three lights, reading the profile again.
  const scrollY = useRef(new Animated.Value(0)).current;
  const pullHaptics = useLightsRefreshHaptics();

  // On yours, who you are comes from the shared profile, which a save changes at once.
  const identity = own?.identity;
  const profile: PersonProfile | null =
    fetchedProfile && identity
      ? {
          ...fetchedProfile,
          user: {
            ...fetchedProfile.user,
            displayName: identity.displayName,
            username: identity.username,
            avatarUrl: identity.avatarUrl,
          },
          lastName: identity.lastName,
          bio: identity.bio,
        }
      : fetchedProfile;

  const social = useSocialSummaries(
    workouts.map((item) => item.workout.id),
    isOwn ? 'profile.social' : undefined,
  );
  // The page shows all at once: who they are, their workouts with their likes, and on yours your
  // own figures -- or what there is after a few seconds. Opened again, the You tab starts from
  // what it last showed.
  const settled =
    restored || ((profile !== null || error !== null) && social.loaded && (own?.ready ?? true));
  const showPage = useShowAllAtOnce(settled);
  // Your profile's first-time tutorial (the You tab), once it's in.
  useOfferTutorial('you', isOwn && showPage && profile !== null);
  /**
   * The trophy case: the 1RMs they typed in Edit Profile, under their montage -- or, with none,
   * under followers and following (Harbir's call). Nothing with none typed.
   */
  function renderTrophies(target: PersonProfile) {
    return target.trophies && target.trophies.length > 0 ? (
      <TrophyCase
        testID="person-profile-trophy-case"
        lifts={target.trophies}
        weightUnit={weightUnit}
        accent={theme.accent}
      />
    ) : null;
  }

  function handleUnfollow(target: PersonProfile) {
    if (target.followStatus === 'pending') {
      void run(() => unfollowUser(accessToken!, userId));
      return;
    }
    confirmUnfollow(firstName(target), () => void run(() => unfollowUser(accessToken!, userId)));
  }

  const label = profile ? personLabel(profile.user) : null;
  // Their full name -- first and last -- else their @username.
  const fullName = profile
    ? [profile.user.displayName?.trim(), profile.lastName?.trim()].filter(Boolean).join(' ')
    : '';
  const title = fullName || label?.title || '';
  // Their @username heads the page.
  const handle = profile?.user.username ? `@${profile.user.username}` : undefined;
  // Under the name: how many workouts they've done, once you can see that.
  const workoutCount = profile?.stats?.workouts ?? null;
  const subline =
    workoutCount !== null ? `${workoutCount} ${workoutCount === 1 ? 'workout' : 'workouts'}` : null;

  function renderWorkout(item: FriendsFeedItem, target: PersonProfile, name: string) {
    const summary = social.summaries[item.workout.id];
    const open = (focusComments?: boolean) =>
      navigation.navigate('WorkoutDetail', {
        workoutId: item.workout.id,
        ...(target.isSelf ? {} : { authorId: userId }),
        ...(focusComments ? { focusComments: true } : {}),
      });
    return (
      <WorkoutFeedCard
        key={item.id}
        idPrefix="person-profile-workout"
        divider
        workout={{
          id: item.workout.id,
          name: item.workout.splitDayName ?? item.workout.name,
          muscleGroups: item.workout.muscleGroups as SplitMuscleGroup[],
          durationMinutes: item.workout.durationMinutes,
          completedExerciseCount: item.workout.completedExerciseCount,
          completedSetCount: item.workout.completedSetCount,
          topSets: item.workout.topSets,
          cardio: item.workout.cardio,
          totalMinutes: item.workout.totalMinutes ?? item.workout.activeMinutes ?? null,
        }}
        authorName={name}
        avatarUrl={target.user.avatarUrl}
        timestamp={item.timestamp}
        weightUnit={weightUnit}
        onPress={() => open()}
        social={
          summary
            ? {
                summary,
                onToggleLike: () => void social.toggleLike(item.workout.id),
                onComments: () => open(true),
                accentColor: theme.accent,
              }
            : undefined
        }
      />
    );
  }

  /**
   * Their photo in the frame of the highest rank they've reached (social/RankFrame.tsx), settling
   * in as the page opens -- or, where you can't see their rank, in a ring of the accent. On yours, a
   * spinner in its place while one saves.
   */
  function renderAvatar(target: PersonProfile, title: string) {
    const picture = own?.avatar.saving ? (
      <View style={styles.avatarSaving}>
        <ActivityIndicator testID="profile-avatar-saving" color={theme.accent} />
      </View>
    ) : (
      <Avatar
        uri={target.user.avatarUrl}
        initial={title.charAt(0).toUpperCase()}
        size={72}
        iconSize={30}
        iconColor={colors.textSecondary}
        initialStyle={styles.avatarInitial}
      />
    );
    if (target.user.rankPeak !== undefined) {
      return (
        <RankFramed
          peak={target.user.rankPeak}
          size={PROFILE_FRAME}
          pictureSize={72}
          entrance
          testID="person-profile-frame"
        >
          {picture}
        </RankFramed>
      );
    }
    return (
      // The avatar ring draws in (Harbir's pick): round the photo from the top as the page opens.
      <RingDraw size={72} color={theme.accent} testID="person-profile-avatar-ring">
        {picture}
      </RingDraw>
    );
  }

  /**
   * Their lifetime rank at the top right, level with the photo (Harbir's pick, 2026-12-03): its
   * emblem alone, catching one glint as the page opens; a tap opens every rank. VoiceOver reads the
   * rank and its AP.
   */
  function renderRank(target: PersonProfile, title: string) {
    const rank = rankForPoints(target.rank!.points);
    return (
      <TouchableOpacity
        testID="person-profile-rank"
        style={styles.rank}
        onPress={() =>
          navigation.navigate(
            'RankProgression',
            target.isSelf ? undefined : { points: rank.points, name: firstName(target) },
          )
        }
        accessibilityRole="button"
        accessibilityLabel={`${target.isSelf ? 'Your' : `${title}'s`} rank: ${rank.label}, ${rank.points.toLocaleString('en-US')} AP. See every rank`}
      >
        {/* The emblem glint (Harbir's pick): one sweep of its tier's colour as the page opens. */}
        <EmblemGlint
          size={RANK_EMBLEM_SIZE}
          color={rank.tier.palette.primary}
          testID="person-profile-rank-glint"
        >
          <RankEmblem
            tierIndex={rank.tierIndex}
            divisionIndex={rank.divisionIndex}
            size={RANK_EMBLEM_SIZE}
          />
        </EmblemGlint>
      </TouchableOpacity>
    );
  }

  function renderTab(target: PersonProfile, name: string) {
    const stats = target.stats;
    if (tab === 'achievements') {
      return (
        <ProfileAchievements
          achievements={target.achievements ?? []}
          isSelf={target.isSelf}
          accent={theme.accent}
          onSeeAll={own ? () => navigation.navigate('Achievements') : undefined}
        />
      );
    }
    if (tab === 'workouts') {
      return workouts.length === 0 ? (
        <EmptyState
          testID="person-profile-no-workouts"
          title="No workouts yet"
          description="Finished workouts show here."
        />
      ) : (
        <>
          {workouts.map((item) => renderWorkout(item, target, name))}
          {hasMore ? (
            <TextButton
              testID="person-profile-load-more"
              label={loadingMore ? 'Loading...' : 'Load More'}
              onPress={() => void loadMore()}
            />
          ) : null}
        </>
      );
    }
    if (tab === 'prs') {
      return (
        <>
          <ProfileLifts
            exercises={target.exercises ?? []}
            isSelf={target.isSelf}
            first
            query={liftQuery}
            onQueryChange={setLiftQuery}
            weightUnit={weightUnit}
            quietWhenEmpty={Boolean(own?.prs)}
            onOpen={(lift) =>
              navigation.navigate('PersonExercise', {
                userId,
                exerciseId: lift.exerciseId,
                name: lift.exerciseName,
              })
            }
          />
          {own?.prs}
        </>
      );
    }
    return (
      <>
        {/* Only what the strip on top doesn't already say (Harbir's pick). */}
        {stats ? (
          <View testID="person-profile-stats" style={styles.statsTab}>
            <StatStrip
              figures={[
                // Busiest Month names its month (Harbir's pick: the month big, how many under it);
                // an API from before it, or no workouts yet, shows the count as it did.
                target.training?.bestMonth
                  ? {
                      testID: 'person-profile-stats-month',
                      value: formatMonthYear(target.training.bestMonth.month),
                      label: `Busiest Month · ${target.training.bestMonth.workouts} ${
                        target.training.bestMonth.workouts === 1 ? 'workout' : 'workouts'
                      }`,
                    }
                  : {
                      testID: 'person-profile-stats-month',
                      value: String(stats.bestMonthWorkouts),
                      label: 'Busiest Month',
                    },
                ...(target.rank
                  ? [
                      {
                        testID: 'person-profile-stats-ap',
                        value: target.rank.points.toLocaleString('en-US'),
                        label: 'Achievement Points',
                      },
                    ]
                  : []),
              ]}
            />
          </View>
        ) : null}
        {/* Someone else's workout figures, as their own Stats tab shows them -- yours, from the
            You tab, are worked out on the phone (own.stats). */}
        {!own && target.training ? (
          <TrainingFigures
            testID="person-profile-training"
            idPrefix="person-profile"
            figures={target.training}
            weightUnit={weightUnit}
            isSelf={target.isSelf}
          />
        ) : null}
        {own?.stats}
      </>
    );
  }

  return (
    <Screen
      testID={own ? 'profile-screen' : undefined}
      scrollTestID={own ? 'profile-scroll' : 'person-profile-scroll'}
      contentContainerStyle={styles.content}
      scrollY={scrollY}
      scrollHandlers={pullHaptics}
      pullIndicator={
        OWN_REFRESH ? (
          <LightsRefreshIndicator
            testID="person-profile-refresh-lights"
            scrollY={scrollY}
            refreshing={refreshing}
          />
        ) : null
      }
      refreshControl={
        <RefreshControl
          testID="person-profile-refresh"
          refreshing={refreshing}
          onRefresh={() => void refresh()}
          tintColor={OWN_REFRESH ? 'transparent' : colors.textMuted}
        />
      }
      header={
        own ? (
          own.header
        ) : (
          <AppHeader
            testID="person-profile-header"
            title={handle}
            onBack={() => navigation.goBack()}
            rightAction={
              !profile
                ? undefined
                : profile.isSelf
                  ? {
                      icon: 'more-horizontal',
                      onPress: () => setOwnMenuOpen(true),
                      accessibilityLabel: 'Edit or share your profile',
                      testID: 'person-profile-own-menu',
                    }
                  : {
                      icon: 'more-horizontal',
                      onPress: () => setActionsOpen(true),
                      accessibilityLabel: `More options for ${title || 'this person'}`,
                      testID: 'person-profile-more',
                    }
            }
          />
        )
      }
    >
      {own?.notices}
      {error && !profile ? (
        <ErrorState testID="person-profile-error" message={error} onRetry={() => void load()} />
      ) : !profile || !label || !showPage ? (
        <SkeletonCards
          testID={own ? 'profile-loading' : 'person-profile-loading'}
          heights={[200, 90, 220]}
        />
      ) : (
        <>
          <View testID="person-profile-identity" style={styles.top}>
            <View style={styles.identity}>
              {own ? (
                <TutorialTarget id="you.photo">
                  <TouchableOpacity
                    testID="profile-avatar"
                    onPress={own.avatar.onPress}
                    disabled={own.avatar.saving}
                    accessibilityRole="button"
                    accessibilityLabel="Change profile picture"
                  >
                    {renderAvatar(profile, title)}
                    <View
                      style={[
                        styles.avatarEditBadge,
                        { backgroundColor: theme.accent },
                        // On the picture's lower right, inside its frame.
                        profile.user.rankPeak !== undefined && {
                          right: FRAME_INSET,
                          bottom: FRAME_INSET,
                        },
                      ]}
                    >
                      <Feather name="camera" size={13} color={theme.onAccent} />
                    </View>
                  </TouchableOpacity>
                </TutorialTarget>
              ) : profile.user.avatarUrl ? (
                // Their photo opens full screen, to see it properly.
                <ZoomablePhoto
                  uri={profile.user.avatarUrl}
                  name={title}
                  testID="person-profile-photo"
                >
                  {renderAvatar(profile, title)}
                </ZoomablePhoto>
              ) : (
                renderAvatar(profile, title)
              )}
              <View style={styles.identityText}>
                <Text
                  testID="person-profile-name"
                  style={styles.name}
                  numberOfLines={2}
                  adjustsFontSizeToFit
                  minimumFontScale={0.7}
                  accessibilityRole="header"
                >
                  {title}
                </Text>
                {subline ? (
                  <Text testID="person-profile-subline" style={styles.subline} numberOfLines={1}>
                    {subline}
                  </Text>
                ) : null}
                {/* The achievement they picked as their title, in their frame's colour. */}
                {profile.title ? (
                  <Text
                    testID="person-profile-title"
                    style={[
                      styles.profileTitle,
                      profile.user.rankPeak !== undefined && {
                        color: rankForPoints(profile.user.rankPeak).tier.palette.primary,
                      },
                    ]}
                    numberOfLines={1}
                    accessibilityLabel={`Title: ${profile.title}`}
                  >
                    {profile.title}
                  </Text>
                ) : null}
                {/* Their badges: Beta Tester (they had Progresso before its release) and, on someone
                    else's private profile, that it's private -- whether or not you can see it. */}
                {profile.betaTester || (!profile.isSelf && profile.isPublic === false) ? (
                  <View style={styles.badges}>
                    {profile.betaTester ? (
                      <View
                        testID="person-profile-beta-badge"
                        style={[styles.privateBadge, { borderColor: withAlpha(theme.accent, 0.5) }]}
                        accessible
                        accessibilityLabel="Beta tester: had Progresso before it was released"
                      >
                        <Feather name="zap" size={12} color={theme.accent} />
                        <Text style={[styles.privateBadgeText, { color: theme.accent }]}>
                          Beta Tester
                        </Text>
                      </View>
                    ) : null}
                    {!profile.isSelf && profile.isPublic === false ? (
                      <View
                        testID="person-profile-private-badge"
                        style={styles.privateBadge}
                        accessible
                        accessibilityLabel="Private profile"
                      >
                        <Feather name="lock" size={12} color={colors.textSecondary} />
                        <Text style={styles.privateBadgeText}>Private Profile</Text>
                      </View>
                    ) : null}
                  </View>
                ) : null}
              </View>
              {profile.rank ? (
                <TutorialTarget id={own ? 'you.rank' : undefined}>
                  {renderRank(profile, title)}
                </TutorialTarget>
              ) : null}
            </View>

            {profile.bio ? (
              <Text testID="person-profile-bio" style={styles.bio}>
                {profile.bio}
              </Text>
            ) : null}

            <ProfileFollowCounts
              profile={profile}
              requestCount={isMine ? requestCount : 0}
              accent={theme.accent}
              onOpenList={(which) =>
                navigation.navigate('FollowList', { userId, which, name: title })
              }
              onOpenRequests={() => navigation.navigate('FindPeople', { tab: 'requests' })}
              onOpenMutuals={() => setMutualsOpen(true)}
            />

            {profile.montage && profile.montage.length > 0 ? null : renderTrophies(profile)}

            <ProfileFollowActions
              profile={profile}
              name={firstName(profile)}
              title={title}
              busy={busy}
              accent={theme.accent}
              onAccent={theme.onAccent}
              onRespond={(decision) =>
                void run(() => respondToFollowRequest(accessToken!, profile.requestId!, decision))
              }
              onFollow={() => void run(() => sendFollowRequest(accessToken!, userId))}
              onUnfollow={() => handleUnfollow(profile)}
              onTrain={() => navigation.navigate('GroupStart', { invite: userId })}
              onShare={() =>
                shareProfile({ isSelf: false, username: profile.user.username }, title)
              }
            />

            {/* Their montage, once you can see their activity and they've added to it -- one or more,
                yours just as others see it (it's added to and changed from Edit Profile). Tapped,
                it plays full screen. */}
            {profile.montage && profile.montage.length > 0 ? (
              <>
                <ProfileMontage
                  testID="person-profile-montage"
                  items={profile.montage}
                  accent={theme.accent}
                  ownerName={firstName(profile)}
                  isOwn={profile.isSelf}
                  onOpen={() => setMontageOpen(true)}
                  paused={montageOpen}
                />
                <MontageViewer
                  testID="person-profile-montage-viewer"
                  items={profile.montage}
                  visible={montageOpen}
                  ownerName={firstName(profile)}
                  isOwn={profile.isSelf}
                  onClose={() => setMontageOpen(false)}
                  accent={theme.accent}
                />
                {renderTrophies(profile)}
              </>
            ) : null}
          </View>

          {!profile.canSeeActivity ? (
            <EmptyState
              testID="person-profile-private"
              icon={<Feather name="lock" size={28} color={colors.textSecondary} />}
              title={
                profile.followStatus === 'pending'
                  ? 'Request sent'
                  : `${firstName(profile)}'s profile is private`
              }
              description={
                profile.followStatus === 'pending'
                  ? `You'll see ${firstName(profile)}'s workouts, stats and lifts once they accept.`
                  : 'Follow them to see their workouts, stats, achievements and lifts once they accept.'
              }
            />
          ) : (
            <>
              {/* The four figures: one mono strip on hairlines (Meet Day, Harbir's pick). */}
              {profile.stats ? (
                <View testID="person-profile-tiles" style={styles.strip}>
                  <StatStrip
                    figures={[
                      {
                        testID: 'person-profile-stat-workouts',
                        value: String(profile.stats.workouts),
                        label: 'Workouts',
                      },
                      {
                        testID: 'person-profile-stat-recent',
                        value: String(profile.stats.lastThirtyDays),
                        label: 'Last 30 Days',
                      },
                      {
                        testID: 'person-profile-stat-prs',
                        value: String(profile.stats.prCount),
                        label: 'PRs',
                      },
                      {
                        testID: 'person-profile-stat-volume',
                        value: `${compactNumber(fromKg(profile.stats.totalVolumeKg, weightUnit))} ${weightUnit}`,
                        label: 'Total Volume',
                      },
                    ]}
                  />
                </View>
              ) : null}

              <TutorialTarget id={own ? 'you.tabs' : undefined}>
                <UnderlineTabs
                  testID="person-profile-tab"
                  categories={TABS}
                  active={tab}
                  onSelect={(next) => {
                    if (next !== tab) haptic('selection');
                    setTab(next);
                  }}
                  accentColor={theme.accent}
                  compact
                />
              </TutorialTarget>

              {/* A tab switched to slides in from its side as it fades (CrossFade's `from`).
                  Workouts are rows reaching the screen's edges; the rest sits in the gutter. */}
              <CrossFade
                swapKey={tab}
                from={tabFrom.current}
                style={tab === 'workouts' ? styles.tabRows : styles.tabBody}
              >
                {renderTab(profile, title)}
              </CrossFade>
            </>
          )}

          <BottomSheet
            visible={mutualsOpen}
            onClose={() => setMutualsOpen(false)}
            testID="person-profile-mutuals-sheet"
          >
            <Text style={styles.sheetTitle}>Mutual Friends</Text>
            <Text style={styles.sheetSubtitle}>People you follow who follow {title}</Text>
            <ScrollView keyboardDismissMode="on-drag">
              <PeopleList
                people={profile.mutuals.people.map((user) => ({ user, status: 'accepted' }))}
                selfId=""
                onOpen={(id) => {
                  setMutualsOpen(false);
                  navigation.push('PersonProfile', { userId: id });
                }}
                testIDPrefix="person-profile-mutual"
              />
            </ScrollView>
          </BottomSheet>
        </>
      )}
      <PersonActionsSheet
        person={actionsOpen && profile ? profile.user : null}
        onClose={() => setActionsOpen(false)}
        onBlocked={(blockedId) => {
          // Their workouts leave Feed at once.
          announceBlocked(blockedId);
          navigation.goBack();
        }}
      />
      <OwnProfileSheet
        visible={ownMenuOpen}
        onClose={() => setOwnMenuOpen(false)}
        onEditProfile={() => navigation.navigate('SettingsPersonalInfo')}
        onShare={() =>
          shareProfile({ isSelf: true, username: profile?.user.username ?? null }, title)
        }
      />
    </Screen>
  );
}
