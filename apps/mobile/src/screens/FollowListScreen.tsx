import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useAuth } from '../auth/AuthProvider';
import { AppHeader } from '../design/AppHeader';
import { EmptyState } from '../design/EmptyState';
import { ErrorState } from '../design/ErrorState';
import { Screen } from '../design/Screen';
import { SkeletonRows } from '../design/Skeleton';
import { TextInput } from '../design/TextInput';
import { colors, spacing } from '../design/theme';
import { listPersonFollowers, listPersonFollowing, type FollowSearchResult } from '../lib/api';
import type { RootStackScreenProps } from '../navigation/types';
import { matchesPerson, PeopleList } from '../social/PeopleList';

type Props = RootStackScreenProps<'FollowList'>;

/**
 * Who follows someone, or who they follow -- for you, someone who accepted your follow, or a
 * public profile (like Instagram: a private profile's lists wait for an accepted follow, and
 * everyone in them still opens on their own profile, private or not). Each person opens their
 * profile, with Follow / Requested / Following beside them (none on your own row). A search under
 * the title finds someone in the list by name or username. Read each time it opens; nobody
 * blocked either way is listed.
 */
export function FollowListScreen({ route, navigation }: Props) {
  const { userId, which, name } = route.params;
  const { user, session } = useAuth();
  const accessToken = session?.access_token;
  const [people, setPeople] = useState<FollowSearchResult[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');

  const load = useCallback(async () => {
    if (!accessToken) return;
    setError(null);
    try {
      setPeople(
        which === 'followers'
          ? await listPersonFollowers(accessToken, userId)
          : await listPersonFollowing(accessToken, userId),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load this list');
    }
  }, [accessToken, userId, which]);

  useEffect(() => {
    const unsubscribe = navigation.addListener('focus', () => void load());
    return unsubscribe;
  }, [navigation, load]);

  const title = which === 'followers' ? 'Followers' : 'Following';
  const isMine = userId === user?.id;
  const searching = query.trim() !== '';
  const anyMatch = people?.some((person) => matchesPerson(person.user, query)) ?? false;

  return (
    <Screen
      scrollTestID="follow-list-scroll"
      header={
        <View>
          <AppHeader
            testID="follow-list-header"
            title={title}
            subtitle={!isMine && name ? name : undefined}
            onBack={() => navigation.goBack()}
          />
          {people && people.length > 0 ? (
            <View style={styles.searchRow}>
              <TextInput
                testID="follow-list-search"
                placeholder={which === 'followers' ? 'Search followers' : 'Search following'}
                value={query}
                onChangeText={setQuery}
                autoCapitalize="none"
                returnKeyType="search"
                leftAccessory={<Feather name="search" size={16} color={colors.textMuted} />}
              />
            </View>
          ) : null}
        </View>
      }
    >
      {error ? (
        <View style={styles.gutter}>
          <ErrorState testID="follow-list-error" message={error} onRetry={() => void load()} />
        </View>
      ) : people === null ? (
        <View style={styles.gutter}>
          <SkeletonRows testID="follow-list-loading" count={6} />
        </View>
      ) : people.length === 0 ? (
        <View style={styles.gutter}>
          <EmptyState
            testID="follow-list-empty"
            title={which === 'followers' ? 'No followers yet' : 'Not following anyone yet'}
            description={
              which === 'followers'
                ? 'People who follow show here once their request is accepted.'
                : 'People followed show here once they accept.'
            }
          />
        </View>
      ) : (
        <View testID="follow-list-card">
          <PeopleList
            people={people}
            selfId={user?.id ?? ''}
            onOpen={(id) => navigation.push('PersonProfile', { userId: id })}
            testIDPrefix="follow-list-person"
            edge
            query={query}
          />
          {searching && !anyMatch ? (
            <View style={styles.gutter}>
              <EmptyState
                testID="follow-list-no-match"
                title={`No one matches “${query.trim()}”`}
                description="Try part of their name or username."
              />
            </View>
          ) : null}
        </View>
      )}
    </Screen>
  );
}

// Meet Day (section 6): the people as rows reaching the screen's edges (`PeopleList`'s `edge`);
// the loading, empty and error states take the page's gutter.
const styles = StyleSheet.create({
  gutter: {
    paddingHorizontal: spacing.lg,
  },
  // As Find People's search: pinned under the title, in the page's gutter.
  searchRow: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
  },
});
