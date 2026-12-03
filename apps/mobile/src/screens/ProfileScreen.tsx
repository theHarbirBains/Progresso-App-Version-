import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Text } from '../design/Text';
import { useAuth } from '../auth/AuthProvider';
import { AppHeader } from '../design/AppHeader';
import { BottomSheet } from '../design/BottomSheet';
import { ListRow } from '../design/ListRow';
import { SkeletonCards } from '../design/Skeleton';
import { Part } from '../design/Part';
import { StatStrip } from '../design/StatStrip';
import { useMembership } from '../membership/useMembership';
import type { ProfileTraining } from '../lib/api';
import type { RootStackScreenProps } from '../navigation/types';
import { useFoodLog } from '../nutrition/FoodLogProvider';
import { sumDailyTotals } from '../nutrition/nutritionCalculations';
import { useNutritionGoals } from '../nutrition/NutritionGoalsProvider';
import { useProfile } from '../profile/ProfileProvider';
import { useAvatarPhoto } from '../profile/useAvatarPhoto';
import { useAllTimeStats } from '../progress/AllTimeStatsProvider';
import { computeLifetimeStats } from '../progress/lifetimeStats';
import { computeMuscleGroupSetCounts } from '../progress/muscleGroupProgress';
import { PRsSection } from '../progress/PRsSection';
import {
  computeWeeklySetCounts,
  computeWeeklyVolumeKg,
  computeWeeklyWorkoutCounts,
} from '../progress/trainingOverTime';
import { useProgressTheme } from '../progress/useProgressTheme';
import { workingSets } from '../workouts/exerciseHistoryGrouping';
import { OwnProfileSheet } from '../social/OwnProfileSheet';
import { shareProfile } from '../social/shareProfile';
import { TrainingFigures } from '../social/TrainingFigures';
import { PersonProfilePage } from './PersonProfileScreen';
import { profileStyles as styles } from './profileStyles';
import { wholeFigureText } from '../nutrition/wholeFigures';

type Props = RootStackScreenProps<'Profile'>;

const TOP_MUSCLE_GROUPS_LIMIT = 5;

// Today's calories and macros against your targets, atop Stats -- real data
// from the shared food log and goals, the same NutritionToday itself uses.
// Each is a block like Stats' own figures: what's eaten as the figure, "of
// 2,200 Calories" under it (just "Calories" with no target). Tapping it opens
// Nutrition Today.
function TodaysNutritionCard({ navigation }: { navigation: Props['navigation'] }) {
  const { goals, loading: goalsLoading, error: goalsError } = useNutritionGoals();
  const { logs, loading: logsLoading, error: logsError } = useFoodLog();
  const totals = useMemo(() => sumDailyTotals(logs), [logs]);
  if (goalsLoading || logsLoading) return <SkeletonCards heights={[150]} />;
  const error = goalsError ?? logsError;
  const figures = [
    { id: 'calories', label: 'Calories', unit: '', eaten: totals.calories, goal: goals?.calories },
    { id: 'protein', label: 'Protein', unit: 'g', eaten: totals.proteinG, goal: goals?.proteinG },
    { id: 'carbs', label: 'Carbs', unit: 'g', eaten: totals.carbsG, goal: goals?.carbsG },
    { id: 'fat', label: 'Fat', unit: 'g', eaten: totals.fatG, goal: goals?.fatG },
  ];

  return (
    // A part of Stats on a hairline (Meet Day); a tap opens Nutrition Today.
    <Pressable
      testID="profile-nutrition"
      onPress={() => navigation.navigate('Nutrition')}
      accessibilityRole="button"
      accessibilityHint="Opens Nutrition"
      style={({ pressed }) => pressed && styles.pressed}
    >
      <Part title="Today's Calories & Macros" first>
        {error ? (
          <Text testID="profile-nutrition-error" style={styles.errorText}>
            {error}
          </Text>
        ) : null}
        <StatStrip
          figures={figures.map((figure) => ({
            testID: `profile-nutrition-${figure.id}`,
            value: `${wholeFigureText(figure.eaten)}${figure.unit}`,
            label:
              figure.goal != null
                ? `of ${wholeFigureText(figure.goal)}${figure.unit} ${figure.label}`
                : figure.label,
          }))}
        />
      </Part>
    </Pressable>
  );
}

// Your own training, under Stats' six figures: this week, your total sets and
// time, and your most-trained muscle groups -- all worked out from the shared
// history (AllTimeStatsProvider) with the same functions Progress uses, and
// only while the Stats tab is open.
function YourTraining() {
  const { weightUnit } = useProgressTheme();
  const { allWorkouts, allSetHistory, statsLoading, statsError } = useAllTimeStats();

  const figures = useMemo<ProfileTraining>(
    () => ({
      // computeWeekly*'s own contract: one week asked for is this week.
      thisWeek: {
        workouts: computeWeeklyWorkoutCounts(allWorkouts, 1)[0]?.value ?? 0,
        sets: computeWeeklySetCounts(allSetHistory, 1)[0]?.value ?? 0,
        volumeKg: computeWeeklyVolumeKg(allSetHistory, 1)[0]?.value ?? 0,
      },
      totalSets: workingSets(allSetHistory).length,
      totalMinutes: computeLifetimeStats(allWorkouts).totalMinutes,
      muscleGroups: computeMuscleGroupSetCounts(allSetHistory)
        .slice(0, TOP_MUSCLE_GROUPS_LIMIT)
        .map((mg) => ({ group: mg.group, sets: mg.count })),
    }),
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
// under PRs, and under Stats today's calories and macros (with Nutrition in
// your membership), this week and your muscle groups. The header has Find
// People, your @username, "..." (Edit Profile and Share Profile, kept off the
// page itself) and Settings, and tapping your photo chooses, changes or
// removes it (useAvatarPhoto).
export function ProfileScreen({ navigation }: Props) {
  const { user } = useAuth();
  const userId = user?.id ?? '';
  const { themeLoading } = useProgressTheme();
  const { profile, error: profileError } = useProfile();
  const { nutrition } = useMembership();
  const { loading: goalsLoading } = useNutritionGoals();
  const { loading: logsLoading } = useFoodLog();
  const { statsLoading, prsLoading } = useAllTimeStats();
  const avatar = useAvatarPhoto(userId);
  const [menuOpen, setMenuOpen] = useState(false);

  const notices =
    profileError || avatar.error ? (
      <View style={styles.notices}>
        {profileError ? (
          <Text testID="profile-error" style={styles.errorText}>
            {profileError}
          </Text>
        ) : null}
        {avatar.error ? (
          <Text testID="profile-avatar-error" style={styles.errorText}>
            {avatar.error}
          </Text>
        ) : null}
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
          avatar: { onPress: avatar.openSheet, saving: avatar.saving },
          notices,
          stats: (
            <>
              {nutrition ? <TodaysNutritionCard navigation={navigation} /> : null}
              <YourTraining />
            </>
          ),
          prs: <YourRecords navigation={navigation} />,
          ready:
            !themeLoading &&
            !statsLoading &&
            !prsLoading &&
            (!nutrition || (!goalsLoading && !logsLoading)),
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

      <BottomSheet
        visible={avatar.sheetOpen}
        onClose={avatar.closeSheet}
        testID="profile-avatar-sheet"
      >
        <Text style={styles.avatarSheetTitle}>Profile Picture</Text>
        <ListRow
          testID="profile-avatar-choose-photo"
          icon="image"
          title="Choose Photo"
          onPress={avatar.choosePhoto}
        />
        {profile?.avatarUrl ? (
          <ListRow
            testID="profile-avatar-remove-photo"
            icon="trash-2"
            title="Remove Photo"
            destructive
            divider
            onPress={avatar.removePhoto}
          />
        ) : null}
      </BottomSheet>
    </>
  );
}
