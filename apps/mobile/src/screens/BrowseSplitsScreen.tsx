import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { useAuth } from '../auth/AuthProvider';
import { AppCard } from '../design/AppCard';
import { AppHeader } from '../design/AppHeader';
import { ListRow } from '../design/ListRow';
import { LoadingState } from '../design/LoadingState';
import { Screen } from '../design/Screen';
import { Text } from '../design/Text';
import type { RootStackScreenProps } from '../navigation/types';
import { useProfile } from '../profile/ProfileProvider';
import { ProgramBrowser } from '../programs/ProgramBrowser';
import { preferencesFromProfile } from '../programs/programPreferences';
import { PROGRAMS_OPEN } from '../programs/programsAvailability';
import { useProgressTheme } from '../progress/useProgressTheme';
import { PresetCard, SplitsHeading, WorkoutProgramsCard } from '../workouts/SplitCards';
import { WORKOUT_SPLIT_PRESETS, type WorkoutSplitPreset } from '../workouts/workoutSplitPresets';
import { materializeWorkoutSplitPreset } from '../workouts/workoutSplitQueries';
import { workoutSplitStyles as styles } from './workoutSplitStyles';

type Props = RootStackScreenProps<'BrowseSplits'>;

/**
 * Every split there is to start from, off Workout Splits' Browse All Splits (Harbir's call,
 * 2026-12-04, when that page was simplified): the Split Library (programs/ProgramBrowser.tsx --
 * Coming Soon while PROGRAMS_OPEN is false), then every ready-made split. A ready-made split tapped
 * becomes one of their own and the active one, and its page opens.
 */
export function BrowseSplitsScreen({ navigation }: Props) {
  const { user } = useAuth();
  const userId = user?.id ?? '';
  const { theme, themeLoading } = useProgressTheme();
  const { profile, updateProfile } = useProfile();
  const preferences = useMemo(() => preferencesFromProfile(profile), [profile]);
  // A profile handed back by an API from before these were asked has none of them.
  const noPreferences =
    (profile?.trainingPriorities ?? []).length === 0 && (profile?.equipmentAccess ?? null) === null;
  const [error, setError] = useState<string | null>(null);

  // One ready-made split at a time; the others wait.
  const [busyPresetId, setBusyPresetId] = useState<string | null>(null);
  async function choosePreset(preset: WorkoutSplitPreset) {
    if (!userId || busyPresetId) return;
    setError(null);
    setBusyPresetId(preset.id);
    try {
      const made = await materializeWorkoutSplitPreset(userId, preset);
      await updateProfile({ activeWorkoutSplitId: made.id });
      navigation.replace('WorkoutSplitView', { splitId: made.id });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to select workout split');
    } finally {
      setBusyPresetId(null);
    }
  }

  if (themeLoading) return <LoadingState testID="browse-splits-loading" />;

  return (
    <Screen
      testID="browse-splits"
      contentContainerStyle={styles.listContent}
      header={<AppHeader title="Browse Splits" onBack={() => navigation.goBack()} />}
    >
      {error ? (
        <Text testID="browse-splits-error" style={styles.errorText}>
          {error}
        </Text>
      ) : null}

      <SplitsHeading label="Workout Programs" accentColor={theme.accent} />
      {PROGRAMS_OPEN ? (
        <ProgramBrowser
          testID="browse-splits-programs"
          preferences={preferences}
          chosen={null}
          onOpen={(choice) => navigation.navigate('ProgramDetail', choice)}
          onEditHomeEquipment={() => navigation.navigate('SettingsWorkoutPreferences')}
          recommendationsPrompt={
            noPreferences ? (
              <AppCard>
                <ListRow
                  testID="browse-splits-find"
                  icon="compass"
                  title="Find My Split"
                  subtitle="Answer 4 quick questions for a recommendation."
                  onPress={() => navigation.navigate('FindSplit')}
                />
              </AppCard>
            ) : undefined
          }
        />
      ) : (
        <WorkoutProgramsCard
          testID="browse-splits-programs-soon"
          open={false}
          accentColor={theme.accent}
          onPress={() => undefined}
        />
      )}

      <View style={styles.sectionGap}>
        <SplitsHeading
          testID="browse-splits-presets-heading"
          label="Ready-Made Splits"
          accentColor={theme.accent}
        />
      </View>
      <View testID="browse-splits-presets" style={styles.cardStack}>
        {WORKOUT_SPLIT_PRESETS.map((preset) => (
          <PresetCard
            key={preset.id}
            testID={`browse-splits-preset-${preset.id}`}
            preset={preset}
            busy={busyPresetId === preset.id}
            disabled={busyPresetId !== null && busyPresetId !== preset.id}
            accentColor={theme.accent}
            onPress={() => void choosePreset(preset)}
          />
        ))}
      </View>
    </Screen>
  );
}
