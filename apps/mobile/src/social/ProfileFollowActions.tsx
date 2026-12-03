import { View } from 'react-native';
import { PrimaryButton, SecondaryButton } from '../design/Button';
import { Text } from '../design/Text';
import type { PersonProfile } from '../lib/api';
import { personProfileStyles as styles } from './personProfileStyles';

/**
 * What can be done about someone from their profile (PersonProfilePage): Accept or Decline when
 * they asked to follow you; then Follow / Requested / Following at full size, Train once you follow
 * them, and a small Share beside it. Your own has no buttons on the page -- the profile is the
 * page, not its buttons (Harbir's call): Edit Profile and Share Profile are behind the header's
 * "...".
 */
export function ProfileFollowActions({
  profile,
  name,
  title,
  busy,
  accent,
  onAccent,
  onRespond,
  onFollow,
  onUnfollow,
  onTrain,
  onShare,
}: {
  profile: PersonProfile;
  /** Their first name, else their @username. */
  name: string;
  /** Their full name, else their @username. */
  title: string;
  /** A follow action under way. */
  busy: boolean;
  accent: string;
  onAccent: string;
  onRespond: (decision: 'accept' | 'reject') => void;
  onFollow: () => void;
  onUnfollow: () => void;
  onTrain: () => void;
  onShare: () => void;
}) {
  return (
    <>
      {profile.requestId ? (
        <View testID="person-profile-request" style={styles.request}>
          <Text style={styles.requestText}>{name} wants to follow you.</Text>
          <View style={styles.requestActions}>
            <SecondaryButton
              testID="person-profile-request-decline"
              label="Decline"
              size="sm"
              loading={busy}
              onPress={() => onRespond('reject')}
            />
            <PrimaryButton
              testID="person-profile-request-accept"
              label="Accept"
              size="sm"
              loading={busy}
              onPress={() => onRespond('accept')}
              accentColor={accent}
              onAccentColor={onAccent}
            />
          </View>
        </View>
      ) : null}

      {profile.isSelf ? null : (
        <View style={styles.actions}>
          <View style={styles.action}>
            {profile.followStatus === 'accepted' ? (
              <PrimaryButton
                testID="person-profile-following"
                label="Following"
                size="md"
                loading={busy}
                onPress={onUnfollow}
                accentColor={accent}
                onAccentColor={onAccent}
              />
            ) : profile.followStatus === 'pending' ? (
              <SecondaryButton
                testID="person-profile-requested"
                label="Requested"
                size="md"
                loading={busy}
                onPress={onUnfollow}
              />
            ) : (
              <PrimaryButton
                testID="person-profile-follow"
                label="Follow"
                size="md"
                loading={busy}
                onPress={onFollow}
                accentColor={accent}
                onAccentColor={onAccent}
              />
            )}
          </View>
          {/* Someone you follow: invite them to start a live workout together. */}
          {profile.followStatus === 'accepted' ? (
            <SecondaryButton
              testID="person-profile-work-out"
              label="Train"
              icon="users"
              size="sm"
              onPress={onTrain}
              accessibilityLabel={`Invite ${title} to a live workout`}
            />
          ) : null}
          <SecondaryButton
            testID="person-profile-share"
            label="Share"
            icon="share"
            size="sm"
            onPress={onShare}
            accessibilityLabel={`Share ${title}'s profile`}
          />
        </View>
      )}
    </>
  );
}
