import { useRef } from 'react';
import { Animated } from 'react-native';
import { AppHeader, LargeTitle } from '../design/AppHeader';
import { PrimaryButton } from '../design/Button';
import { Screen } from '../design/Screen';
import { Text } from '../design/Text';
import type { RootStackScreenProps } from '../navigation/types';
import {
  SettingsGroup,
  settingsListStyles,
  SettingsNote,
  SettingsRow,
} from '../settings/SettingsList';
import { settingsStyles as styles } from '../settings/settingsStyles';
import { useIsAdmin } from '../feedback/useIsAdmin';
import { membershipOption } from '../membership/membershipTiers';
import { useMembership } from '../membership/useMembership';
import { useAppTheme } from '../theme/appThemeContext';

type Props = RootStackScreenProps<'AccountSettings'>;

/**
 * The app's global Settings hub, reached from the existing gear/menu
 * affordances (Profile's header, the side menu's "Settings" item -- see
 * appMenuSections.ts). A compact, scannable list of category rows -- each
 * one pushes its own focused subpage rather than showing every setting
 * inline, per the current Settings information-architecture pass (see
 * DESIGN.md's own Settings entry for the full reasoning/history).
 *
 * "App" (links to Workout History/Splits/Exercise Library/Nutrition/
 * Trainer Access) is deliberately not a category here any more -- every one
 * of those is already one tap away from the side menu, so a whole Settings
 * category that only re-links them added navigation depth with no new
 * value. "Subscription" isn't a category either: there is no subscription/
 * purchase UI anywhere in the mobile app today (entitlement is checked
 * server-side only, no RevenueCat SDK is even installed on this app) --
 * unlike Notifications/Privacy/Help, CLAUDE.md doesn't list this as an
 * intentionally-incomplete-but-visible area, so adding a placeholder for it
 * would be inventing a feature, not reorganizing an existing one.
 *
 * Meet Day (section 8, Harbir's picks): a large title that folds into the bar as the page
 * scrolls, then groups of rows reaching the screen's edges on hairlines under quiet headings --
 * each row a plain glyph, its name and a line, no card, no well, no capitals.
 */
export function AccountSettingsScreen({ navigation }: Props) {
  // Only offered to support and full admins; the API enforces it whatever is shown.
  const isAdmin = useIsAdmin();
  const { accent } = useAppTheme();
  const { tier, nutrition } = useMembership();
  // The page's scroll: its large title goes with it, into the bar (Harbir's pick).
  const scrollY = useRef(new Animated.Value(0)).current;
  return (
    <Screen
      testID="settings-screen"
      scrollTestID="settings-scroll"
      contentContainerStyle={settingsListStyles.page}
      scrollY={scrollY}
      header={
        <AppHeader
          testID="settings-header"
          title="Settings"
          large
          scrollY={scrollY}
          onBack={() => navigation.goBack()}
        />
      }
    >
      <LargeTitle testID="settings-title" title="Settings" scrollY={scrollY} />

      {/* First, so everyone sees it: sending feedback, and what's happened to what they sent. */}
      <SettingsGroup title="Feedback & Suggestions" testID="settings-feedback-section">
        <SettingsNote>
          <Text style={styles.intro}>
            Found a bug, or have an idea? Tell us, and follow what happens to it.
          </Text>
          <PrimaryButton
            testID="settings-feedback-send"
            label="Send Feedback"
            icon="edit-3"
            onPress={() => navigation.navigate('FeedbackForm')}
            accentColor={accent.accent}
            onAccentColor={accent.onAccent}
          />
        </SettingsNote>
        <SettingsRow
          testID="settings-feedback"
          glyph="message-square"
          title="Your Feedback"
          subtitle="What you've sent, and what's happening with it"
          onPress={() => navigation.navigate('Feedback')}
        />
      </SettingsGroup>

      <SettingsGroup title="Categories">
        <SettingsRow
          first
          testID="settings-category-membership"
          glyph="star"
          title="Membership"
          subtitle={membershipOption(tier).name}
          onPress={() => navigation.navigate('SettingsMembership')}
        />
        <SettingsRow
          testID="settings-category-personal-info"
          glyph="user"
          title="Profile & Personal Information"
          subtitle="Picture, name, username, body measurements"
          onPress={() => navigation.navigate('SettingsPersonalInfo')}
        />
        <SettingsRow
          testID="settings-category-workout-preferences"
          glyph="activity"
          title="Workout Preferences"
          subtitle="Weekly goal, rep range, training priorities"
          onPress={() => navigation.navigate('SettingsWorkoutPreferences')}
        />
        {/* A code from a trainer who tracked your workouts -- also asked in onboarding, where it
            can be left for later. */}
        <SettingsRow
          testID="settings-category-trainer-code"
          glyph="key"
          title="Trainer Code"
          subtitle="Enter the code your trainer gave you"
          onPress={() => navigation.navigate('TrainerClaim')}
        />
        {/* Nutrition's settings only with a membership that includes it. */}
        {nutrition ? (
          <SettingsRow
            testID="settings-category-nutrition"
            glyph="pie-chart"
            title="Nutrition & Goals"
            subtitle="Calorie and macro targets"
            onPress={() => navigation.navigate('SettingsNutrition')}
          />
        ) : null}
        <SettingsRow
          testID="settings-category-appearance"
          glyph="image"
          title="Appearance"
          subtitle="Theme, and changing with the seasons"
          onPress={() => navigation.navigate('SettingsAppearance')}
        />
        <SettingsRow
          testID="settings-category-notifications"
          glyph="bell"
          title="Notifications"
          subtitle="Push and email preferences"
          onPress={() => navigation.navigate('SettingsNotifications')}
        />
        <SettingsRow
          testID="settings-category-account-security"
          glyph="lock"
          title="Account & Security"
          subtitle="Email, password, sign out, delete account"
          onPress={() => navigation.navigate('SettingsAccountSecurity')}
        />
        <SettingsRow
          testID="settings-category-support"
          glyph="help-circle"
          title="Support & About"
          subtitle="Help, contact, app version"
          onPress={() => navigation.navigate('SettingsSupport')}
        />
      </SettingsGroup>

      {isAdmin ? (
        <SettingsGroup title="Admin">
          <SettingsRow
            first
            testID="settings-admin-feedback-inbox"
            glyph="inbox"
            title="Feedback Inbox"
            subtitle="Review what people have sent"
            onPress={() => navigation.navigate('AdminFeedbackInbox')}
          />
        </SettingsGroup>
      ) : null}
    </Screen>
  );
}
