import { Feather } from '@expo/vector-icons';
import { TouchableOpacity, View } from 'react-native';
import { Avatar, nameInitial } from '../design/Avatar';
import { Text } from '../design/Text';
import { colors } from '../design/theme';
import type { PersonProfile } from '../lib/api';
import { personLabel } from './PeopleList';
import { personProfileStyles as styles } from './personProfileStyles';

/**
 * Under a profile's bio (PersonProfilePage): "12 followers • 3 following" on one line -- on your
 * own, your follow requests between them, when there are any -- each opening its list once their
 * activity can be seen; then the people you follow who follow them too.
 */
export function ProfileFollowCounts({
  profile,
  requestCount,
  accent,
  onOpenList,
  onOpenRequests,
  onOpenMutuals,
}: {
  profile: PersonProfile;
  /** Your follow requests waiting -- only ever given on your own. */
  requestCount: number;
  accent: string;
  onOpenList: (which: 'followers' | 'following') => void;
  onOpenRequests: () => void;
  onOpenMutuals: () => void;
}) {
  return (
    <>
      <View testID="person-profile-counts" style={styles.counts}>
        <TouchableOpacity
          testID="person-profile-count-followers"
          style={styles.count}
          disabled={!profile.canSeeActivity}
          onPress={() => onOpenList('followers')}
          accessibilityRole={profile.canSeeActivity ? 'button' : undefined}
        >
          <Text style={styles.countText}>
            {profile.followerCount} {profile.followerCount === 1 ? 'follower' : 'followers'}
          </Text>
        </TouchableOpacity>
        {requestCount > 0 ? (
          <>
            <Text style={styles.countDot}>•</Text>
            <TouchableOpacity
              testID="person-profile-count-requests"
              style={styles.count}
              onPress={onOpenRequests}
              accessibilityRole="button"
            >
              <Text style={[styles.countText, { color: accent }]}>
                {requestCount} {requestCount === 1 ? 'request' : 'requests'}
              </Text>
            </TouchableOpacity>
          </>
        ) : null}
        <Text style={styles.countDot}>•</Text>
        <TouchableOpacity
          testID="person-profile-count-following"
          style={styles.count}
          disabled={!profile.canSeeActivity}
          onPress={() => onOpenList('following')}
          accessibilityRole={profile.canSeeActivity ? 'button' : undefined}
        >
          <Text style={styles.countText}>{profile.followingCount} following</Text>
        </TouchableOpacity>
      </View>

      {profile.mutuals.count > 0 ? (
        <TouchableOpacity
          testID="person-profile-mutuals"
          style={styles.mutuals}
          onPress={onOpenMutuals}
          accessibilityRole="button"
          accessibilityLabel={`${profile.mutuals.count} mutual ${
            profile.mutuals.count === 1 ? 'friend' : 'friends'
          }`}
        >
          <View style={styles.mutualAvatars}>
            {profile.mutuals.people.slice(0, 3).map((person, index) => (
              <View
                key={person.id}
                style={[styles.mutualAvatar, index > 0 && styles.mutualAvatarOverlap]}
              >
                <Avatar
                  uri={person.avatarUrl}
                  initial={nameInitial(personLabel(person).title)}
                  size={26}
                  iconSize={12}
                  iconColor={colors.textSecondary}
                />
              </View>
            ))}
          </View>
          <Text style={styles.mutualText} numberOfLines={1}>
            {profile.mutuals.count} mutual {profile.mutuals.count === 1 ? 'friend' : 'friends'}
          </Text>
          <Feather name="chevron-right" size={16} color={colors.textSecondary} />
        </TouchableOpacity>
      ) : null}
    </>
  );
}
