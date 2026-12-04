import { AppHeader } from '../design/AppHeader';
import { haptic } from '../design/haptics';
import { Screen } from '../design/Screen';
import { Text } from '../design/Text';
import { Toggle } from '../design/Toggle';
import type { RootStackScreenProps } from '../navigation/types';
import {
  SettingsGroup,
  SettingsNote,
  SettingsRow,
  settingsListStyles,
} from '../settings/SettingsList';
import { settingsStyles } from '../settings/settingsStyles';
import { useAppTheme } from '../theme/appThemeContext';
import { ThemeChoices } from '../theme/ThemeChoices';
import { useOwnRankPeak } from '../achievements/achievementsContext';

type Props = RootStackScreenProps<'SettingsAppearance'>;

/**
 * Settings > Appearance: how Progresso looks on this phone. Eight themes, each its accent --
 * Golden Hour Gym, the plain classic, first -- as tiles in a grid that preview themselves
 * (theme/ThemeChoices), with one line on what a theme changes; and Change with the seasons, off
 * unless the person turns it on, which shows Spring, Summer, Autumn or Winter by the date where
 * they live. Picking a theme turns the seasons off, so a pick always shows. Applied at once, and
 * kept on the phone. (No holiday theme or decorations -- Harbir's call, 2026-12-02.) Under them,
 * the rank themes (Harbir's rewards, 2026-12-03): each rank's own colour from Platinum up, locked
 * until that rank is first reached, then kept.
 */
export function SettingsAppearanceScreen({ navigation }: Props) {
  const { theme, accent, followSeasons, choose, setFollowSeasons } = useAppTheme();
  const rankPeak = useOwnRankPeak();

  return (
    <Screen
      testID="settings-appearance-screen"
      scrollTestID="settings-appearance-scroll"
      contentContainerStyle={settingsListStyles.page}
      header={
        <AppHeader
          testID="settings-appearance-header"
          title="Appearance"
          onBack={() => navigation.goBack()}
        />
      }
    >
      <SettingsGroup title="Theme">
        <SettingsNote>
          <Text testID="appearance-themes-note" style={settingsStyles.intro}>
            Each theme sets the app&apos;s accent colour. Your widgets use its photo.
          </Text>
          <ThemeChoices
            selectedId={theme.id}
            onChoose={(id) => {
              // The tile springs as it's chosen (ChoiceTile); a tick lands with it.
              if (id !== theme.id || followSeasons) haptic('selection');
              choose(id);
            }}
            testIDPrefix="appearance-theme"
          />
        </SettingsNote>
      </SettingsGroup>

      <SettingsGroup title="Rank Themes">
        <SettingsNote>
          <Text testID="appearance-rank-themes-note" style={settingsStyles.intro}>
            Each rank from Platinum up unlocks its colour as you first reach it. Yours to keep.
          </Text>
          <ThemeChoices
            kind="rank"
            rankPeak={rankPeak}
            selectedId={theme.id}
            onChoose={(id) => {
              if (id !== theme.id || followSeasons) haptic('selection');
              choose(id);
            }}
            testIDPrefix="appearance-theme"
          />
        </SettingsNote>
      </SettingsGroup>

      <SettingsGroup title="Seasons">
        <SettingsRow
          first
          testID="appearance-seasons-row"
          glyph="sun"
          title="Change with the seasons"
          subtitle={
            followSeasons
              ? `Showing ${theme.name} for the season where you live.`
              : 'Spring, Summer, Autumn or Winter, by the date where you live.'
          }
          trailing={
            <Toggle
              testID="appearance-seasons"
              value={followSeasons}
              onValueChange={setFollowSeasons}
              accentColor={accent.accent}
              onAccentColor={accent.onAccent}
              accessibilityLabel="Change with the seasons"
            />
          }
        />
      </SettingsGroup>
    </Screen>
  );
}
