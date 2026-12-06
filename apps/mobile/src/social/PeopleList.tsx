import { useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';
import { useAuth } from '../auth/AuthProvider';
import { Avatar, nameInitial } from '../design/Avatar';
import { RankFramed } from './RankFrame';
import { ListRow } from '../design/ListRow';
import { Text } from '../design/Text';
import { colors, spacing, typeScale } from '../design/theme';
import {
  sendFollowRequest,
  unfollowUser,
  type FollowSearchResult,
  type FollowStatus,
} from '../lib/api';
import { confirmUnfollow, unfollowName } from './confirmUnfollow';
import { FollowButton } from './FollowButton';

/** Text compared as people read it: lower case, accents taken off ("José" is "jose"). */
function plain(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

/**
 * Whether someone is who a list's search is after: what's typed (an "@" before it or not) inside
 * their name or username. Nothing typed matches everyone.
 */
export function matchesPerson(user: FollowSearchResult['user'], query: string): boolean {
  const typed = plain(query.trim().replace(/^@/, ''));
  if (!typed) return true;
  return [user.displayName, user.username].some(
    (field) => typeof field === 'string' && plain(field).includes(typed),
  );
}

/** "Sam Lee" over "@sam", or "@sam" alone, or "Someone" -- and "Private" after it for a private
 * profile ("@sam · Private"). */
export function personLabel(user: FollowSearchResult['user']): {
  title: string;
  subtitle: string | undefined;
} {
  const privately = (line: string | undefined) =>
    user.isPrivate ? (line ? `${line} · Private` : 'Private') : line;
  if (user.displayName) {
    return {
      title: user.displayName,
      subtitle: privately(user.username ? `@${user.username}` : undefined),
    };
  }
  return { title: user.username ? `@${user.username}` : 'Someone', subtitle: privately(undefined) };
}

/**
 * People as rows -- avatar, name and @username -- each opening their profile, with its own
 * Follow / Requested / Following button (none on your own row). Following from here is kept on
 * the row; a failure says so under the list.
 *
 * `edge` (Meet Day, a page's own list): the rows reach the screen's edges on hairlines, the
 * gutter inside each so a pressed row lights edge to edge. Without it (a sheet), they sit in
 * their container's padding as before.
 */
export function PeopleList({
  people,
  selfId,
  onOpen,
  testIDPrefix,
  edge = false,
  query = '',
}: {
  people: FollowSearchResult[];
  selfId: string;
  onOpen: (userId: string) => void;
  testIDPrefix: string;
  edge?: boolean;
  /**
   * A list's search: only the people it matches are shown (matchesPerson). Filtered here, never by
   * handing a shorter list, so a Follow tapped mid-search stays as it was tapped.
   */
  query?: string;
}) {
  const accessToken = useAuth().session?.access_token;
  const [status, setStatus] = useState<Record<string, FollowStatus>>({});
  const [pending, setPending] = useState<Record<string, boolean>>({});
  const [error, setError] = useState<string | null>(null);

  // A fresh list starts from what it says.
  useEffect(() => {
    setStatus(Object.fromEntries(people.map((person) => [person.user.id, person.status])));
  }, [people]);

  async function change(userId: string, follow: boolean) {
    if (!accessToken) return;
    setPending((p) => ({ ...p, [userId]: true }));
    setError(null);
    try {
      if (follow) {
        const result = await sendFollowRequest(accessToken, userId);
        setStatus((s) => ({ ...s, [userId]: result.status }));
      } else {
        await unfollowUser(accessToken, userId);
        setStatus((s) => ({ ...s, [userId]: 'none' }));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'That did not work. Please try again.');
    } finally {
      setPending((p) => ({ ...p, [userId]: false }));
    }
  }

  return (
    <>
      {people
        .filter((person) => matchesPerson(person.user, query))
        .map((person, index) => {
          const { title, subtitle } = personLabel(person.user);
          const id = person.user.id;
          return (
            <ListRow
              key={id}
              testID={`${testIDPrefix}-${id}`}
              divider={!edge && index > 0}
              style={edge ? [peopleRowStyles.row, index > 0 && peopleRowStyles.divider] : undefined}
              onPress={() => onOpen(id)}
              accessibilityLabel={`${title}${subtitle ? `, ${subtitle}` : ''}, open profile`}
              leading={
                <RankFramed peak={person.user.rankPeak} size={40}>
                  <Avatar
                    uri={person.user.avatarUrl}
                    initial={nameInitial(title)}
                    size={40}
                    iconSize={18}
                    iconColor={colors.textSecondary}
                    circle
                  />
                </RankFramed>
              }
              title={id === selfId ? `${title} (you)` : title}
              subtitle={subtitle}
              trailing={
                id === selfId ? undefined : (
                  <FollowButton
                    testID={`${testIDPrefix}-${id}`}
                    status={status[id] ?? person.status}
                    loading={Boolean(pending[id])}
                    onFollow={() => void change(id, true)}
                    onUnfollow={() => {
                      if ((status[id] ?? person.status) === 'accepted') {
                        confirmUnfollow(unfollowName(person.user), () => void change(id, false));
                      } else {
                        void change(id, false);
                      }
                    }}
                  />
                )
              }
            />
          );
        })}
      {error ? (
        <Text testID={`${testIDPrefix}-error`} style={[styles.error, edge && peopleRowStyles.row]}>
          {error}
        </Text>
      ) : null}
    </>
  );
}

/** A person's row on a page (Meet Day): the gutter inside it, a hairline above all but the first. */
export const peopleRowStyles = StyleSheet.create({
  row: {
    paddingHorizontal: spacing.lg,
  },
  divider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairlineStrong,
  },
});

const styles = StyleSheet.create({
  error: {
    ...typeScale.subhead,
    color: colors.destructive,
  },
});
