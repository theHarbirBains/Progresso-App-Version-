import Constants from 'expo-constants';
import { Alert, View } from 'react-native';
import { AppHeader } from '../design/AppHeader';
import { Screen } from '../design/Screen';
import type { RootStackScreenProps } from '../navigation/types';
import { ComingSoonRow } from '../settings/ComingSoonRow';
import { SettingsGroup, SettingsRow, settingsListStyles } from '../settings/SettingsList';
import { useTutorials } from '../tutorials/TutorialProvider';

type Props = RootStackScreenProps<'SettingsSupport'>;

/**
 * Support & About: Feedback & Suggestions (sending a bug, an idea or anything else, and seeing
 * what happens to it), Show Tutorials Again (every section offers its first-time tutorial again),
 * help and contact links still "Coming Soon" (nothing here pretends to
 * work yet), plus the app's own version/build, informational only (not a setting -- there's
 * nothing to save), read from the app's build metadata. Omits a version/build line entirely
 * rather than showing "undefined" when either isn't available (e.g. inside Expo Go).
 */
export function SettingsSupportScreen({ navigation }: Props) {
  const tutorials = useTutorials();
  const version = Constants.expoConfig?.version;
  const build = Constants.nativeBuildVersion;
  const aboutValue = [version ? `Version ${version}` : null, build ? `Build ${build}` : null]
    .filter(Boolean)
    .join(' · ');

  return (
    <Screen
      testID="settings-support-screen"
      scrollTestID="settings-support-scroll"
      contentContainerStyle={settingsListStyles.page}
      header={
        <AppHeader
          testID="settings-support-header"
          title="Support & About"
          onBack={() => navigation.goBack()}
        />
      }
    >
      <SettingsGroup title="Help">
        <View>
          <SettingsRow
            first
            testID="help-feedback"
            glyph="message-square"
            title="Feedback & Suggestions"
            subtitle="Report a bug, suggest a feature, see what's happening with it"
            onPress={() => navigation.navigate('Feedback')}
          />
          {tutorials ? (
            <SettingsRow
              testID="help-tutorials"
              glyph="compass"
              title="Show Tutorials Again"
              subtitle="Each tab and the live workout offer their tour again"
              onPress={() => {
                void tutorials
                  .forgetAll()
                  .then(() =>
                    Alert.alert(
                      'Tutorials Reset',
                      'Each tab and the live workout will offer its tour the next time you open it.',
                    ),
                  );
              }}
            />
          ) : null}
          <ComingSoonRow testID="help-faq" icon="help-circle" title="Help & FAQ" showDivider />
          <ComingSoonRow
            testID="help-contact-support"
            icon="message-circle"
            title="Contact Support"
            showDivider
          />
        </View>
      </SettingsGroup>

      <SettingsGroup title="About">
        <View>
          <SettingsRow
            first
            testID="about-progresso"
            glyph="info"
            title="About Progresso"
            value={aboutValue || undefined}
            chevron={false}
          />
          {/* The exercise renders' 3D figure is Microsoft Rocketbox, MIT licensed: its notice. */}
          <SettingsRow
            testID="about-credits"
            glyph="award"
            title="Credits"
            subtitle="3D exercise figure: Microsoft Rocketbox, © Microsoft Corporation, MIT License"
            chevron={false}
          />
        </View>
      </SettingsGroup>
    </Screen>
  );
}
