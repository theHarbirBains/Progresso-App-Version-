import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { Text } from '../design/Text';
import { useAuth } from '../auth/AuthProvider';
import { AppHeader } from '../design/AppHeader';
import { SkeletonCards } from '../design/Skeleton';
import type { ProfileTraining } from '../lib/api';
import type { RootStackScreenProps } from '../navigation/types';
import { useProfile } from '../profile/ProfileProvider';
import { useAllTimeStats } from '../progress/AllTimeStatsProvider';
import { PRsSection } from '../progress/PRsSection';
import { trainingFiguresFrom } from '../progress/trainingFigures';
import { useProgressTheme } from '../progress/useProgressTheme';
import { OwnProfileSheet } from '../social/OwnProfileSheet';
import { shareProfile } from '../social/shareProfile';
import { TrainingFigures } from '../social/TrainingFigures';
import { PersonProfilePage } from './PersonProfileScreen';
import { profileStyles as styles } from './profileStyles';

type Props = RootStackScreenProps<'Profile'>;

// Your own training, under Stats' six figures: this week, your total sets and
// time, and your most-trained muscle groups -- all worked out from the shared
// history (AllTimeStatsProvider) with the same functions Progress uses, and
// only while the Stats tab is open.
function YourTraining() {
  const { weightUnit } = useProgressTheme();
  const { allWorkouts, allSetHistory, statsLoading, statsError } = useAllTimeStats();

  const figures = useMemo<ProfileTraining>(
    () => trainingFiguresFrom(allWorkouts, allSetHistory),
    [allWorkouts, allSetHistory],
  );

  if (statsLoading) return <SkeletonCards heights={[320]} />;

  return (
    <TrainingFigures
      testID="profile-training"
      idPrefix="profile"
      figures={figures}
      weightUnit={weightUnit}
      isSelf
      notice={
        statsError ? (
          <Text testID="profile-stats-error" style={styles.errorText}>
            {statsError}
          </Text>
        ) : null
      }
    />
  );
}

// Every record you hold, under PRs' Heaviest Lifts: rep PRs, true 1RMs and a
// bodyweight or timed exercise's best (PRsSection, shared with Progress).
function YourRecords({ navigation }: { navigation: Props['navigation'] }) {
  const { theme, weightUnit } = useProgressTheme();
  const { oneRepMaxes, exerciseRecords, prsLoading, prsError } = useAllTimeStats();
  if (prsLoading) return <SkeletonCards heights={[220]} />;

  return (
    <View testID="profile-records">
      {prsError ? (
        <Text testID="profile-prs-error" style={styles.errorText}>
          {prsError}
        </Text>
      ) : null}
      <PRsSection
        oneRepMaxes={oneRepMaxes}
        exerciseRecords={exerciseRecords}
        weightUnit={weightUnit}
        accentColor={theme.accent}
        navigation={navigation}
        scrollable={false}
      />
    </View>
  );
}

// The You tab's own root screen (see App.tsx's bottom nav): your profile
// exactly as the people who follow you see it (PersonProfilePage) -- photo,
// name, bio, counts, the four figures, and Achievements / Workouts / PRs /
// Stats -- plus what's yours alone, inside the same tabs: your full records
// under PRs, and under Stats this week and your muscle groups -- never
// nutrition (Harbir, 2026-12-05: it's the Nutrition tab's). The header has Find
// People, your @username, "..." (Edit Profile and Share Profile, kept off the
// page itself) and Settings. Your photo is changed in Edit Profile (Harbir's
// call, 2026-12-03): tapped here, it opens full screen like anyone's.
export function ProfileScreen({ navigation }: Props) {
  const { user } = useAuth();
  const userId = user?.id ?? '';
  const { themeLoading } = useProgressTheme();
  const { profile, error: profileError } = useProfile();
  const { statsLoading, prsLoading } = useAllTimeStats();
  const [menuOpen, setMenuOpen] = useState(false);

  const notices = profileError ? (
    <View style={styles.notices}>
      <Text testID="profile-error" style={styles.errorText}>
        {profileError}
      </Text>
    </View>
  ) : null;

  return (
    <>
      <PersonProfilePage
        userId={userId}
        navigation={navigation}
        own={{
          header: (
            <AppHeader
              testID="profile-header"
              title={profile?.username ? `@${profile.username}` : undefined}
              // The side menu's button on the left: Find People and Settings are in it (Harbir's
              // call, 2026-12-03), so the bar keeps only Edit / Share Profile.
              menu
              menuTutorialTarget="you.menu"
              rightAction={{
                icon: 'more-horizontal',
                onPress: () => setMenuOpen(true),
                accessibilityLabel: 'Edit or share your profile',
                testID: 'profile-menu',
                tutorialTarget: 'you.more',
              }}
            />
          ),
          identity: profile
            ? {
                displayName: profile.displayName,
                lastName: profile.lastName,
                username: profile.username,
                avatarUrl: profile.avatarUrl,
                bio: profile.bio,
              }
            : null,
          notices,
          // Training only: no nutrition on a profile, yours included (Harbir, 2026-12-05) --
          // it's the Nutrition tab's.
          stats: <YourTraining />,
          prs: <YourRecords navigation={navigation} />,
          ready: !themeLoading && !statsLoading && !prsLoading,
        }}
      />

      <OwnProfileSheet
        testID="profile-menu-sheet"
        visible={menuOpen}
        onClose={() => setMenuOpen(false)}
        onEditProfile={() => navigation.navigate('SettingsPersonalInfo')}
        onShare={() => {
          const name = [profile?.displayName?.trim(), profile?.lastName?.trim()]
            .filter(Boolean)
            .join(' ');
          shareProfile({ isSelf: true, username: profile?.username ?? null }, name);
        }}
      />
    </>
  );
}
