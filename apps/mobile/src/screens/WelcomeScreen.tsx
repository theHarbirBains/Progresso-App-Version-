import { Feather } from '@expo/vector-icons';
import { useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useAuth } from '../auth/AuthProvider';
import { Avatar } from '../design/Avatar';
import { CrossFade } from '../design/CrossFade';
import { EmptyState } from '../design/EmptyState';
import { ErrorState } from '../design/ErrorState';
import { SkeletonRows } from '../design/Skeleton';
import { TextInput } from '../design/TextInput';
import { RingDraw } from '../design/RingDraw';
import { PrimaryButton, SecondaryButton, TextButton } from '../design/Button';
import { Text } from '../design/Text';
import { colors, spacing } from '../design/theme';
import { invalidateExerciseCache } from '../exercises/exerciseQueries';
import { useNutritionGoals } from '../nutrition/NutritionGoalsProvider';
import { useProfile } from '../profile/ProfileProvider';
import { useAllTimeStats } from '../progress/AllTimeStatsProvider';
import { useAvatarPhoto } from '../profile/useAvatarPhoto';
import { GoodLift } from '../onboarding/GoodLift';
import { ContactSuggestions } from '../social/ContactSuggestions';
import { PeopleList } from '../social/PeopleList';
import { usePeopleSearch } from '../social/usePeopleSearch';
import { useAppTheme } from '../theme/appThemeContext';
import { AuthFrame } from './AuthFrame';
import { authStyles } from './authStyles';

type Step = 'photo' | 'friends';

/**
 * A new account's welcome, right after onboarding's answers are saved (App.tsx shows it in place
 * of the app, onboarding/welcomeStage.ts): a profile photo, then **Find your friends** -- a search
 * for anyone on Progresso by name or username, and with nothing typed the people in their contacts
 * already on Progresso (Harbir's call, 2026-12-03: contacts and search), each to follow -- each
 * step skippable. It first reads the profile, daily targets and
 * training history again, so the app opens on everything onboarding just saved -- a trainer's
 * history claimed with their code among it (it moved after the account's first, empty read).
 */
export function WelcomeScreen({
  onDone,
  goodLift = false,
}: {
  onDone: () => void;
  /** Open on the good lift (onboarding/GoodLift.tsx) -- a new account, just made (App.tsx). */
  goodLift?: boolean;
}) {
  const { user, session } = useAuth();
  const { profile, refetch: refetchProfile } = useProfile();
  const { refetch: refetchGoals } = useNutritionGoals();
  const { refetch: refetchAllTimeStats } = useAllTimeStats();
  const { accent } = useAppTheme();
  const avatar = useAvatarPhoto(user?.id);
  const [step, setStep] = useState<Step>('photo');
  const [lifted, setLifted] = useState(!goodLift);
  const [typed, setTyped] = useState('');
  const people = usePeopleSearch(session?.access_token, typed);

  useEffect(() => {
    void refetchProfile();
    void refetchGoals();
    void refetchAllTimeStats();
    if (user?.id) invalidateExerciseCache(user.id);
    // Once, as the welcome opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  let content: ReactNode;
  if (!lifted) {
    // The account made: the three judges' lights come on, then the welcome (Harbir's pick, section 9).
    content = <GoodLift lit onFinished={() => setLifted(true)} />;
  } else if (step === 'friends') {
    content = (
      <AuthFrame
        title="Find your friends"
        subtitle="Search for them by name or username, or see who from your contacts is already here. Their workouts show in your Friends feed."
      >
        <View testID="welcome-friends" style={styles.friends}>
          <TextInput
            testID="welcome-friends-search"
            placeholder="Search by name or username"
            value={typed}
            onChangeText={setTyped}
            autoCapitalize="none"
            returnKeyType="search"
            leftAccessory={<Feather name="search" size={16} color={colors.textMuted} />}
            accessibilityLabel="Search for people by name or username"
          />
          {/* Their profiles open from Find People, once in the app. */}
          {!typed.trim() ? (
            <ContactSuggestions onOpen={() => undefined} />
          ) : people.error ? (
            <ErrorState
              testID="welcome-friends-search-error"
              message={people.error}
              onRetry={() => void people.retry()}
            />
          ) : people.loading || people.query !== typed.trim() ? (
            <SkeletonRows testID="welcome-friends-search-loading" count={3} />
          ) : people.results.length === 0 ? (
            <EmptyState
              testID="welcome-friends-search-empty"
              title="No one found"
              description="Check the spelling, or try their username."
            />
          ) : (
            <PeopleList
              people={people.results}
              selfId={user?.id ?? ''}
              onOpen={() => undefined}
              testIDPrefix="welcome-friends-result"
            />
          )}
        </View>
        <PrimaryButton
          testID="welcome-done"
          label="Done"
          onPress={onDone}
          accentColor={accent.accent}
          onAccentColor={accent.onAccent}
        />
      </AuthFrame>
    );
  }

  const hasPhoto = Boolean(profile?.avatarUrl);
  const initial = (profile?.displayName ?? profile?.username ?? '').charAt(0).toUpperCase();
  const photoStep = (
    <AuthFrame
      title="Add a profile photo"
      subtitle="Friends see it on your profile, your workouts and your comments."
    >
      <View testID="welcome-photo" style={styles.photo}>
        {/* Its ring draws in, as a profile's does (section 7). */}
        <RingDraw size={112} color={accent.accent} testID="welcome-photo-ring">
          {avatar.saving ? (
            <View style={styles.saving}>
              <ActivityIndicator testID="welcome-photo-saving" color={accent.accent} />
            </View>
          ) : (
            <Avatar
              uri={profile?.avatarUrl}
              initial={initial || null}
              size={112}
              iconSize={44}
              iconColor={colors.textSecondary}
            />
          )}
        </RingDraw>
      </View>
      {avatar.error ? (
        <Text testID="welcome-photo-error" style={authStyles.errorText}>
          {avatar.error}
        </Text>
      ) : null}
      {hasPhoto ? (
        <>
          <PrimaryButton
            testID="welcome-photo-continue"
            label="Continue"
            onPress={() => setStep('friends')}
            disabled={avatar.saving}
            accentColor={accent.accent}
            onAccentColor={accent.onAccent}
          />
          <SecondaryButton
            testID="welcome-photo-change"
            label="Change Photo"
            onPress={() => void avatar.choosePhoto()}
            disabled={avatar.saving}
          />
        </>
      ) : (
        <>
          <PrimaryButton
            testID="welcome-photo-choose"
            label="Choose Photo"
            onPress={() => void avatar.choosePhoto()}
            loading={avatar.saving}
            accentColor={accent.accent}
            onAccentColor={accent.onAccent}
          />
          <TextButton
            testID="welcome-photo-skip"
            label="Skip for now"
            onPress={() => setStep('friends')}
            disabled={avatar.saving}
          />
        </>
      )}
    </AuthFrame>
  );
  if (lifted && step === 'photo') content = photoStep;

  // Each part fades in over the last: never a cut.
  return (
    <CrossFade swapKey={lifted ? step : 'lift'} style={styles.fill}>
      {content}
    </CrossFade>
  );
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
  },
  photo: {
    alignItems: 'center',
  },
  saving: {
    width: 112,
    height: 112,
    alignItems: 'center',
    justifyContent: 'center',
  },
  friends: {
    gap: spacing.md,
  },
});
