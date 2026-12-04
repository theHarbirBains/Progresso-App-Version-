import { useCallback, useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useAchievements } from '../achievements/achievementsContext';
import { useAuth } from '../auth/AuthProvider';
import { AppHeader } from '../design/AppHeader';
import { ErrorState } from '../design/ErrorState';
import { haptic } from '../design/haptics';
import { Screen } from '../design/Screen';
import { SkeletonRows } from '../design/Skeleton';
import { Text } from '../design/Text';
import { colors, spacing, typeScale } from '../design/theme';
import type { RootStackScreenProps } from '../navigation/types';
import { useProfile } from '../profile/ProfileProvider';
import { useProgressTheme } from '../progress/useProgressTheme';
import {
  SettingsGroup,
  SettingsNote,
  SettingsRow,
  settingsListStyles,
} from '../settings/SettingsList';
import { fetchMyProfileTitle, titleChoices } from '../social/profileTitle';

type Props = RootStackScreenProps<'ProfileTitle'>;

/**
 * Edit Profile > Title (Harbir's rewards, 2026-12-03): every achievement you earn unlocks its name
 * as a title, shown under your name on your profile to whoever can see your achievements. Pick
 * one, or None; it saves as it's tapped (through the API -- the database takes only one you've
 * earned, a public one). Taken back entirely, an achievement takes its title with it.
 */
export function ProfileTitleScreen({ navigation }: Props) {
  const { user } = useAuth();
  const userId = user?.id;
  const { updateProfile } = useProfile();
  const { definitions, awards, loading: achievementsLoading } = useAchievements();
  const { theme } = useProgressTheme();
  // undefined while it's read.
  const [current, setCurrent] = useState<string | null | undefined>(undefined);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!userId) return;
    setLoadError(null);
    try {
      setCurrent(await fetchMyProfileTitle(userId));
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Could not load your title');
    }
  }, [userId]);

  useEffect(() => {
    void load();
  }, [load]);

  const choose = async (id: string | null) => {
    if (id === current) return;
    const before = current;
    haptic('selection');
    setSaveError(null);
    setCurrent(id);
    try {
      await updateProfile({ profileTitle: id });
    } catch (err) {
      setCurrent(before);
      setSaveError(err instanceof Error ? err.message : 'Could not save your title');
    }
  };

  const choices = titleChoices(definitions, awards);
  const checked = (selected: boolean) =>
    selected ? <Feather name="check" size={20} color={theme.accent} /> : undefined;

  return (
    <Screen
      testID="profile-title-screen"
      scrollTestID="profile-title-scroll"
      contentContainerStyle={settingsListStyles.page}
      header={
        <AppHeader testID="profile-title-header" title="Title" onBack={() => navigation.goBack()} />
      }
    >
      {loadError ? (
        <ErrorState testID="profile-title-error" message={loadError} onRetry={() => void load()} />
      ) : current === undefined || (achievementsLoading && definitions.length === 0) ? (
        <SkeletonRows testID="profile-title-loading" count={4} />
      ) : (
        <>
          <SettingsNote>
            <Text style={styles.intro}>
              Every achievement you earn unlocks its name as a title. Yours shows under your name,
              for the people who can see your achievements.
            </Text>
            {saveError ? (
              <Text testID="profile-title-save-error" style={styles.error}>
                {saveError}
              </Text>
            ) : null}
          </SettingsNote>
          <SettingsGroup testID="profile-title-choices">
            <SettingsRow
              first
              testID="profile-title-none"
              glyph="slash"
              title="None"
              subtitle="Nothing under your name"
              trailing={checked(current === null)}
              accessibilityLabel={`None${current === null ? ', selected' : ''}`}
              onPress={() => void choose(null)}
            />
            {choices.map((definition) => (
              <SettingsRow
                key={definition.id}
                testID={`profile-title-${definition.id}`}
                glyph={definition.icon}
                title={definition.title}
                subtitle={definition.description}
                trailing={checked(current === definition.id)}
                accessibilityLabel={`${definition.title}${
                  current === definition.id ? ', selected' : ''
                }`}
                onPress={() => void choose(definition.id)}
              />
            ))}
          </SettingsGroup>
          {choices.length === 0 ? (
            <SettingsNote testID="profile-title-empty">
              <Text style={styles.intro}>
                Earn your first achievement and its name becomes a title you can show here.
              </Text>
            </SettingsNote>
          ) : null}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  intro: {
    ...typeScale.subhead,
    color: colors.textSecondary,
  },
  error: {
    ...typeScale.footnote,
    color: colors.destructive,
    marginTop: spacing.xs,
  },
});
