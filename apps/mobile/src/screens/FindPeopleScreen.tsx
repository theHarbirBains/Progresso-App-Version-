import { useCallback, useEffect, useState, type Dispatch, type SetStateAction } from 'react';
import { Share, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useAuth } from '../auth/AuthProvider';
import { AppHeader } from '../design/AppHeader';
import { Avatar, nameInitial } from '../design/Avatar';
import { RankFramed } from '../social/RankFrame';
import { PrimaryButton, SecondaryButton } from '../design/Button';
import { EmptyState } from '../design/EmptyState';
import { CrossFade } from '../design/CrossFade';
import { ErrorState } from '../design/ErrorState';
import { haptic } from '../design/haptics';
import { ListRow } from '../design/ListRow';
import { Screen } from '../design/Screen';
import { SegmentedControl } from '../design/SegmentedControl';
import { foldSmoothly } from '../design/smoothLayout';
import { Text } from '../design/Text';
import { TextInput } from '../design/TextInput';
import { colors } from '../design/theme';
import { UnderlineTabs } from '../design/UnderlineTabs';
import {
  listFollowRequests,
  listPersonFollowers,
  listPersonFollowing,
  respondToFollowRequest,
  sendFollowRequest,
  unfollowUser,
  type FollowRequest,
  type FollowSearchResult,
  type FollowUser,
} from '../lib/api';
import type { RootStackScreenProps } from '../navigation/types';
import { ContactSuggestions } from '../social/ContactSuggestions';
import { FollowButton } from '../social/FollowButton';
import { matchesPerson, PeopleList, peopleRowStyles, personLabel } from '../social/PeopleList';
import { useReduceMotionPreference } from '../navigation/navigationTransitions';
import { findPeopleStyles as styles } from './findPeopleStyles';
import { SkeletonRows } from '../design/Skeleton';
import { useAppTheme } from '../theme/appThemeContext';
import { confirmUnfollow, unfollowName } from '../social/confirmUnfollow';
import { usePeopleSearch } from '../social/usePeopleSearch';

type Props = RootStackScreenProps<'FindPeople'>;
type FindPeopleTab = 'friends' | 'following' | 'requests';
type FriendsSubTab = 'friends' | 'suggested';

const INVITE_MESSAGE = 'Join me on Progresso — track your workouts and nutrition.';

/** A person's row: their name over "@username", "· Private" after it for a private profile. */
function rowLabel(user: FollowUser): { title: string; subtitle: string | undefined } {
  return personLabel(user);
}

/**
 * The entry point into Social v1 (see the follows/feed backend modules) --
 * structured after a familiar "search for friends" pattern (tabs up top,
 * a search field, a browsable default list below it) rather than one long
 * scrolling mix of everything. Meet Day (section 6, Harbir's pick): the
 * three tabs compact and sliding, the search pinned under them, and people as
 * rows reaching the screen's edges on hairlines under a quiet heading with its
 * count in mono -- no cards; Invite is the last row.
 *
 * Friends tab: search when typing; when empty, a Your Friends / Suggested
 * sub-row. Your Friends is everyone who follows you or whom you follow (an
 * accepted follow either way), each with Follow (when you don't follow them
 * back), Requested or Following. Suggested is the people in your phone's
 * contacts who are on Progresso and whom you don't follow yet, found by email
 * or phone number (social/ContactSuggestions.tsx). Read each time the page is
 * shown.
 *
 * Following tab: everyone you follow (whose follow was accepted), each opening their profile,
 * with Following beside them to unfollow. Read each time the page is shown.
 *
 * Requests tab: the full follow-request management list. The
 * notifications bell (NotificationsScreen) surfaces the same pending
 * requests too, alongside recent acceptances -- that's the quick/recent
 * view; this is the full list, same underlying data.
 *
 * Tapping a person opens their profile (PersonProfileScreen), where Report and
 * Block are.
 */
export function FindPeopleScreen({ navigation, route }: Props) {
  const accent = useAppTheme().accent.accent;
  const reduceMotion = useReduceMotionPreference();
  const { user, session } = useAuth();
  const userId = user?.id;
  const accessToken = session?.access_token;

  const [tab, setTab] = useState<FindPeopleTab>(route.params?.tab ?? 'friends');
  // Opened again for a tab while already open underneath.
  const askedTab = route.params?.tab;
  useEffect(() => {
    if (askedTab) setTab(askedTab);
  }, [askedTab]);
  const [friendsSubTab, setFriendsSubTab] = useState<FriendsSubTab>('friends');

  const [requests, setRequests] = useState<FollowRequest[]>([]);
  const [requestsLoading, setRequestsLoading] = useState(true);
  const [requestsError, setRequestsError] = useState<string | null>(null);

  // Who you follow, and your friends: them and everyone who follows you.
  const [following, setFollowing] = useState<FollowSearchResult[] | null>(null);
  // The Following tab's own search, through the people already listed (matchesPerson).
  const [followingQuery, setFollowingQuery] = useState('');
  const [friends, setFriends] = useState<FollowSearchResult[] | null>(null);
  const [followingError, setFollowingError] = useState<string | null>(null);

  const [searchInput, setSearchInput] = useState('');
  // People by name or username, searched as the typing pauses (usePeopleSearch, as the welcome's).
  const people = usePeopleSearch(accessToken, searchInput);
  const {
    query: search,
    results,
    setResults,
    loading: searchLoading,
    error: searchError,
    setError: setSearchError,
  } = people;

  // Keyed by followId (requests) or user id (search/suggested results) --
  // disables just the one row's button(s) while its action is in flight,
  // rather than freezing the whole screen.
  const [pending, setPending] = useState<Record<string, boolean>>({});

  const openProfile = (userId: string) => navigation.navigate('PersonProfile', { userId });

  const loadRequests = useCallback(async () => {
    if (!accessToken) return;
    setRequestsLoading(true);
    setRequestsError(null);
    try {
      setRequests(await listFollowRequests(accessToken));
    } catch (err) {
      setRequestsError(err instanceof Error ? err.message : 'Failed to load follow requests');
    } finally {
      setRequestsLoading(false);
    }
  }, [accessToken]);

  const loadFollowing = useCallback(async () => {
    if (!accessToken || !userId) return;
    setFollowingError(null);
    try {
      const [followers, followed] = await Promise.all([
        listPersonFollowers(accessToken, userId),
        listPersonFollowing(accessToken, userId),
      ]);
      setFollowing(followed);
      // Each once, by name -- each carrying your own follow of them, so someone who follows you
      // whom you don't follow back offers Follow.
      const byId = new Map<string, FollowSearchResult>();
      for (const person of [...followed, ...followers]) {
        if (!byId.has(person.user.id)) byId.set(person.user.id, person);
      }
      setFriends(
        Array.from(byId.values()).sort((a, b) =>
          personLabel(a.user).title.localeCompare(personLabel(b.user).title, undefined, {
            sensitivity: 'base',
          }),
        ),
      );
    } catch (err) {
      setFollowingError(err instanceof Error ? err.message : 'Failed to load your friends');
    }
  }, [accessToken, userId]);

  useEffect(() => {
    const unsubscribe = navigation.addListener('focus', () => {
      void loadRequests();
      void loadFollowing();
    });
    return unsubscribe;
  }, [navigation, loadRequests, loadFollowing]);

  async function handleAccept(followId: string) {
    if (!accessToken) return;
    setPending((p) => ({ ...p, [followId]: true }));
    try {
      await respondToFollowRequest(accessToken, followId, 'accept');
      // The follow morph's accept: a success tap, and the row folds away.
      haptic('success');
      foldSmoothly(reduceMotion);
      setRequests((prev) => prev.filter((r) => r.followId !== followId));
    } catch (err) {
      setRequestsError(err instanceof Error ? err.message : 'Failed to accept request');
      setPending((p) => ({ ...p, [followId]: false }));
    }
  }

  async function handleReject(followId: string) {
    if (!accessToken) return;
    setPending((p) => ({ ...p, [followId]: true }));
    try {
      await respondToFollowRequest(accessToken, followId, 'reject');
      foldSmoothly(reduceMotion);
      setRequests((prev) => prev.filter((r) => r.followId !== followId));
    } catch (err) {
      setRequestsError(err instanceof Error ? err.message : 'Failed to reject request');
      setPending((p) => ({ ...p, [followId]: false }));
    }
  }

  // The search results' Follow / Requested / Following -- kept on the row it came from.
  async function follow(
    userId: string,
    setList: Dispatch<SetStateAction<FollowSearchResult[]>>,
    setError: Dispatch<SetStateAction<string | null>>,
  ) {
    if (!accessToken) return;
    setPending((p) => ({ ...p, [userId]: true }));
    try {
      const { status } = await sendFollowRequest(accessToken, userId);
      setList((prev) => prev.map((r) => (r.user.id === userId ? { ...r, status } : r)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send follow request');
    } finally {
      setPending((p) => ({ ...p, [userId]: false }));
    }
  }

  // Also cancels a still-pending outgoing request -- unfollow() removes the
  // follow row regardless of its status (see FollowsService.unfollow).
  async function unfollow(
    userId: string,
    setList: Dispatch<SetStateAction<FollowSearchResult[]>>,
    setError: Dispatch<SetStateAction<string | null>>,
  ) {
    if (!accessToken) return;
    setPending((p) => ({ ...p, [userId]: true }));
    try {
      await unfollowUser(accessToken, userId);
      setList((prev) => prev.map((r) => (r.user.id === userId ? { ...r, status: 'none' } : r)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to unfollow');
    } finally {
      setPending((p) => ({ ...p, [userId]: false }));
    }
  }

  async function handleInvite() {
    try {
      await Share.share({ message: INVITE_MESSAGE });
    } catch {
      // The OS share sheet handles its own cancel/error UI -- nothing more to do here.
    }
  }

  function renderResultRow(result: FollowSearchResult, testIDPrefix: string, index: number) {
    const { title, subtitle } = rowLabel(result.user);
    const id = result.user.id;
    return (
      <ListRow
        key={id}
        testID={`${testIDPrefix}-${id}`}
        style={[peopleRowStyles.row, index > 0 && peopleRowStyles.divider]}
        onPress={() => openProfile(id)}
        accessibilityLabel={`${title}${subtitle ? `, ${subtitle}` : ''}, open profile`}
        leading={
          <RankFramed peak={result.user.rankPeak} size={40}>
            <Avatar
              uri={result.user.avatarUrl}
              initial={nameInitial(title)}
              size={40}
              iconSize={18}
              iconColor={colors.textSecondary}
              circle
            />
          </RankFramed>
        }
        title={title}
        subtitle={subtitle}
        trailing={
          <FollowButton
            testID={`${testIDPrefix}-${id}`}
            status={result.status}
            loading={Boolean(pending[id])}
            onFollow={() => void follow(id, setResults, setSearchError)}
            onUnfollow={() => {
              if (result.status === 'accepted') {
                confirmUnfollow(
                  unfollowName(result.user),
                  () => void unfollow(id, setResults, setSearchError),
                );
              } else {
                void unfollow(id, setResults, setSearchError);
              }
            }}
          />
        }
      />
    );
  }

  function selectTab(next: FindPeopleTab) {
    if (next !== tab) haptic('selection');
    setTab(next);
  }

  return (
    <Screen
      scrollTestID="find-people-scroll"
      header={
        <View>
          <AppHeader
            title="Find People"
            onBack={() => navigation.goBack()}
            testID="find-people-header"
          />
          <UnderlineTabs
            testID="find-people-tab"
            compact
            categories={[
              { key: 'friends', label: 'Friends', icon: 'users' },
              { key: 'following', label: 'Following', icon: 'user-check' },
              {
                key: 'requests',
                label: requests.length > 0 ? `Requests ${requests.length}` : 'Requests',
                icon: 'inbox',
              },
            ]}
            active={tab}
            onSelect={selectTab}
            accentColor={accent}
          />
          {tab === 'friends' ? (
            <View style={styles.searchRow}>
              <TextInput
                testID="find-people-search-input"
                placeholder="Search for people on Progresso"
                value={searchInput}
                onChangeText={setSearchInput}
                autoCapitalize="none"
                leftAccessory={<Feather name="search" size={16} color={colors.textMuted} />}
              />
            </View>
          ) : tab === 'following' && following && following.length > 0 ? (
            <View style={styles.searchRow}>
              <TextInput
                testID="find-people-following-search"
                placeholder="Search following"
                value={followingQuery}
                onChangeText={setFollowingQuery}
                autoCapitalize="none"
                returnKeyType="search"
                leftAccessory={<Feather name="search" size={16} color={colors.textMuted} />}
              />
            </View>
          ) : null}
        </View>
      }
    >
      {/* A tab switched to fades up over the last (CrossFade), never a cut. */}
      <CrossFade swapKey={tab}>
        {tab === 'following' ? (
          followingError ? (
            <View style={styles.gutter}>
              <ErrorState
                testID="find-people-following-error"
                message={followingError}
                onRetry={loadFollowing}
              />
            </View>
          ) : following === null ? (
            <View style={styles.gutter}>
              <SkeletonRows testID="find-people-following-loading" count={6} />
            </View>
          ) : following.length === 0 ? (
            <View style={styles.gutter}>
              <EmptyState
                testID="find-people-following-empty"
                title="Not following anyone yet"
                description="People you follow show here once they accept your request."
                action={{
                  label: 'Find People',
                  onPress: () => selectTab('friends'),
                  testID: 'find-people-following-find',
                }}
              />
            </View>
          ) : (
            <View testID="find-people-following-card">
              <CountHeading
                before="You follow "
                count={following.length}
                after={peopleWord(following.length)}
              />
              <PeopleList
                people={following}
                selfId={userId ?? ''}
                onOpen={openProfile}
                testIDPrefix="find-people-following"
                edge
                query={followingQuery}
              />
              {followingQuery.trim() !== '' &&
              !following.some((person) => matchesPerson(person.user, followingQuery)) ? (
                <View style={styles.gutter}>
                  <EmptyState
                    testID="find-people-following-no-match"
                    title={`No one matches “${followingQuery.trim()}”`}
                    description="Try part of their name or username."
                  />
                </View>
              ) : null}
            </View>
          )
        ) : tab === 'requests' ? (
          requestsLoading ? (
            <View style={styles.gutter}>
              <SkeletonRows testID="find-people-requests-loading" count={4} />
            </View>
          ) : requestsError ? (
            <View style={styles.gutter}>
              <ErrorState
                testID="find-people-requests-error"
                message={requestsError}
                onRetry={loadRequests}
              />
            </View>
          ) : requests.length === 0 ? (
            <View style={styles.gutter}>
              <EmptyState
                testID="find-people-requests-empty"
                title="No pending requests"
                description="Follow requests you receive show up here."
              />
            </View>
          ) : (
            <View testID="find-people-requests-card">
              <CountHeading
                count={requests.length}
                after={requests.length === 1 ? ' request' : ' requests'}
              />
              {requests.map((request, index) => {
                const { title, subtitle } = rowLabel(request.user);
                const isPending = Boolean(pending[request.followId]);
                return (
                  <ListRow
                    key={request.followId}
                    testID={`find-people-request-${request.followId}`}
                    style={[peopleRowStyles.row, index > 0 && peopleRowStyles.divider]}
                    onPress={() => openProfile(request.user.id)}
                    accessibilityLabel={`${title}${subtitle ? `, ${subtitle}` : ''}, open profile`}
                    leading={
                      <RankFramed peak={request.user.rankPeak} size={40}>
                        <Avatar
                          uri={request.user.avatarUrl}
                          initial={nameInitial(title)}
                          size={40}
                          iconSize={18}
                          iconColor={colors.textSecondary}
                          circle
                        />
                      </RankFramed>
                    }
                    title={title}
                    subtitle={subtitle}
                    trailing={
                      <View style={styles.requestActions}>
                        <SecondaryButton
                          testID={`find-people-request-${request.followId}-reject`}
                          label="Reject"
                          size="sm"
                          loading={isPending}
                          onPress={() => handleReject(request.followId)}
                        />
                        <PrimaryButton
                          testID={`find-people-request-${request.followId}-accept`}
                          label="Accept"
                          size="sm"
                          loading={isPending}
                          onPress={() => handleAccept(request.followId)}
                        />
                      </View>
                    }
                  />
                );
              })}
            </View>
          )
        ) : search !== '' ? (
          <View testID="find-people-search-card">
            {searchError ? (
              <View style={styles.gutter}>
                <ErrorState
                  testID="find-people-search-error"
                  message={searchError}
                  onRetry={() => {
                    void people.retry();
                  }}
                />
              </View>
            ) : searchLoading ? (
              <View style={styles.gutter}>
                <SkeletonRows testID="find-people-search-loading" count={4} />
              </View>
            ) : results.length === 0 ? (
              <View style={styles.gutter}>
                <EmptyState
                  testID="find-people-empty-results"
                  title={`No one found for "${search}"`}
                />
              </View>
            ) : (
              <>
                <CountHeading before="Results" />
                {results.map((result, index) =>
                  renderResultRow(result, 'find-people-result', index),
                )}
              </>
            )}
          </View>
        ) : (
          <>
            <View style={styles.subTab}>
              <SegmentedControl
                testID="find-people-subtab"
                options={[
                  { value: 'friends', label: 'Your Friends' },
                  { value: 'suggested', label: 'Suggested' },
                ]}
                value={friendsSubTab}
                onChange={setFriendsSubTab}
                accentColor={accent}
                sliding
                stretch
              />
            </View>

            {friendsSubTab === 'suggested' ? (
              <ContactSuggestions onOpen={openProfile} />
            ) : followingError ? (
              <View style={styles.gutter}>
                <ErrorState
                  testID="find-people-friends-error"
                  message={followingError}
                  onRetry={loadFollowing}
                />
              </View>
            ) : friends === null ? (
              <View style={styles.gutter}>
                <SkeletonRows testID="find-people-friends-loading" count={6} />
              </View>
            ) : friends.length === 0 ? (
              <View style={styles.gutter}>
                <EmptyState
                  testID="find-people-friends-empty"
                  title="No friends yet"
                  description="People who follow you, and people you follow, show here."
                  action={{
                    label: 'See Suggested',
                    onPress: () => setFriendsSubTab('suggested'),
                    testID: 'find-people-friends-suggested',
                  }}
                />
              </View>
            ) : (
              <View testID="find-people-friends-card">
                <CountHeading
                  count={friends.length}
                  after={friends.length === 1 ? ' friend' : ' friends'}
                />
                <PeopleList
                  people={friends}
                  selfId={userId ?? ''}
                  onOpen={openProfile}
                  testIDPrefix="find-people-friend"
                  edge
                />
              </View>
            )}

            <ListRow
              testID="find-people-invite"
              style={[peopleRowStyles.row, styles.invite]}
              onPress={handleInvite}
              accessibilityLabel="Invite friends to Progresso"
              title="Invite friends to Progresso"
              subtitle="Send them a link"
              trailing={<Feather name="share" size={18} color={colors.textSecondary} />}
            />
          </>
        )}
      </CrossFade>
    </Screen>
  );
}

function peopleWord(count: number): string {
  return count === 1 ? ' person' : ' people';
}

/** A list's quiet heading, its count in mono: "You follow 2 people", "3 friends", "Results". */
function CountHeading({
  before,
  count,
  after,
}: {
  before?: string;
  count?: number;
  after?: string;
}) {
  return (
    <View style={styles.heading}>
      <Text style={styles.headingText}>
        {before}
        {count !== undefined ? <Text style={styles.headingCount}>{count}</Text> : null}
        {after}
      </Text>
    </View>
  );
}
