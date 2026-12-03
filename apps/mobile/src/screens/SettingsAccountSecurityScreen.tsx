import { useEffect, useState } from 'react';
import { Alert, View } from 'react-native';
import { Text } from '../design/Text';
import { AppHeader } from '../design/AppHeader';
import { useProfile } from '../profile/ProfileProvider';
import { useAppTheme } from '../theme/appThemeContext';
import { Toggle } from '../design/Toggle';
import { Screen } from '../design/Screen';
import { useAuth } from '../auth/AuthProvider';
import { deleteMyAccount } from '../lib/api';
import { openLegalPage } from '../lib/legalLinks';
import { supabase } from '../lib/supabase';
import type { RootStackScreenProps } from '../navigation/types';
import { ComingSoonRow } from '../settings/ComingSoonRow';
import { SettingsGroup, SettingsRow, settingsListStyles } from '../settings/SettingsList';
import { settingsStyles as styles } from '../settings/settingsStyles';

type Props = RootStackScreenProps<'SettingsAccountSecurity'>;

/**
 * Account & Security: credentials, blocked people, sign-out, account deletion,
 * and the two legal links -- grouped together per their shared "account
 * access/privacy action" purpose, rather than split across Account/Privacy the
 * way the old in-screen tabs had them. Terms of Service and Privacy Policy
 * open the pages the API serves. Change Email is visible but not yet
 * backed by real functionality (same "Coming Soon" precedent used throughout
 * Settings); Change Password and Blocked People open their own subpages; Sign
 * Out reuses the existing signOut() exactly as before.
 *
 * Delete Account asks twice, then deletes the account and everything it owns
 * on the server and signs out on this device only (the session it would end
 * on the server is already gone).
 */
export function SettingsAccountSecurityScreen({ navigation }: Props) {
  const { user, session, signOut } = useAuth();
  const [deleting, setDeleting] = useState(false);
  const { profile, updateProfile } = useProfile();
  const theme = useAppTheme().accent;
  // Whether people with your email in their contacts can find you (Find People > Suggested).
  const [findable, setFindable] = useState(profile?.findableByEmail ?? true);
  useEffect(() => {
    if (profile) setFindable(profile.findableByEmail ?? true);
  }, [profile]);

  // And people with your phone number in theirs.
  const [findableByPhone, setFindableByPhone] = useState(profile?.findableByPhone ?? true);
  useEffect(() => {
    if (profile) setFindableByPhone(profile.findableByPhone ?? true);
  }, [profile]);

  async function handleFindableByPhone(value: boolean) {
    const previous = findableByPhone;
    setFindableByPhone(value);
    try {
      await updateProfile({ findableByPhone: value });
    } catch {
      setFindableByPhone(previous);
    }
  }

  // A private profile (the default): only people you approve see your training. Public:
  // everyone signed in does, and following you needs no request. Asked before it changes.
  const [isPrivate, setIsPrivate] = useState(profile?.profileVisibility !== 'public');
  useEffect(() => {
    if (profile) setIsPrivate(profile.profileVisibility !== 'public');
  }, [profile]);

  async function saveVisibility(makePrivate: boolean) {
    const previous = isPrivate;
    setIsPrivate(makePrivate);
    try {
      await updateProfile({ profileVisibility: makePrivate ? 'private' : 'public' });
    } catch {
      setIsPrivate(previous);
      Alert.alert("Couldn't change your profile", 'Check your connection and try again.');
    }
  }

  function handlePrivate(makePrivate: boolean) {
    if (makePrivate) {
      Alert.alert(
        'Make your profile private?',
        'Only people you approve will see your workouts, stats, achievements and montage. Everyone already following you still will.',
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Make Private', onPress: () => void saveVisibility(true) },
        ],
      );
      return;
    }
    Alert.alert(
      'Make your profile public?',
      'Everyone on Progresso will be able to see your workouts, stats, achievements and montage, and follow you without asking. Requests waiting for you are accepted.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Make Public', onPress: () => void saveVisibility(false) },
      ],
    );
  }

  // Whether people who open your profile see your achievement rank.
  const [showRank, setShowRank] = useState(profile?.showRank ?? true);
  useEffect(() => {
    if (profile) setShowRank(profile.showRank ?? true);
  }, [profile]);

  async function handleShowRank(value: boolean) {
    const previous = showRank;
    setShowRank(value);
    try {
      await updateProfile({ showRank: value });
    } catch {
      setShowRank(previous);
    }
  }

  async function handleFindable(value: boolean) {
    const previous = findable;
    setFindable(value);
    try {
      await updateProfile({ findableByEmail: value });
    } catch {
      setFindable(previous);
    }
  }

  function handleDeleteAccount() {
    Alert.alert(
      'Delete your account?',
      'This deletes your workouts, records, nutrition logs, photos and everything else in your account, for good. Clients you track without an account can still claim their history for 30 days.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Continue', style: 'destructive', onPress: confirmDeleteAccount },
      ],
    );
  }

  function confirmDeleteAccount() {
    Alert.alert('Are you sure?', "Your account can't be recovered once it's deleted.", [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete Account', style: 'destructive', onPress: () => void deleteAccount() },
    ]);
  }

  async function deleteAccount() {
    const accessToken = session?.access_token;
    if (!accessToken) return;
    setDeleting(true);
    try {
      await deleteMyAccount(accessToken);
    } catch (err) {
      setDeleting(false);
      Alert.alert(
        "Couldn't delete your account",
        err instanceof Error ? err.message : 'Please try again.',
      );
      return;
    }
    Alert.alert('Account deleted', 'Your account and its data have been deleted.');
    await supabase.auth.signOut({ scope: 'local' });
  }

  return (
    <Screen
      testID="settings-account-security-screen"
      scrollTestID="settings-account-security-scroll"
      contentContainerStyle={settingsListStyles.page}
      header={
        <AppHeader
          testID="settings-account-security-header"
          title="Account & Security"
          onBack={() => navigation.goBack()}
        />
      }
    >
      <SettingsGroup title="Email">
        <View style={styles.row}>
          <View style={styles.rowBody}>
            <Text testID="account-security-email" style={styles.rowTitle}>
              {user?.email ?? ''}
            </Text>
            <Text style={styles.rowSubtitle}>Your account email</Text>
          </View>
        </View>
        <ComingSoonRow testID="account-change-email" icon="mail" title="Change Email" showDivider />
      </SettingsGroup>

      <SettingsGroup title="Password">
        <SettingsRow
          first
          testID="account-change-password"
          glyph="lock"
          title="Change Password"
          onPress={() => navigation.navigate('SettingsChangePassword')}
        />
      </SettingsGroup>

      <SettingsGroup title="Privacy">
        <SettingsRow
          first
          testID="account-private-profile"
          glyph={isPrivate ? 'lock' : 'globe'}
          title="Private Profile"
          subtitle={
            isPrivate
              ? 'Only people you approve see your workouts, stats and profile.'
              : 'Public: everyone on Progresso sees your workouts and profile, and can follow you without asking.'
          }
          trailing={
            <Toggle
              testID="account-private-profile-toggle"
              value={isPrivate}
              onValueChange={handlePrivate}
              accentColor={theme.accent}
              accessibilityLabel="Private profile"
            />
          }
        />
        <SettingsRow
          testID="account-findable"
          glyph="at-sign"
          title="Let people with my email find me"
          subtitle="When someone looks for friends in their contacts, you show up if your email is in them."
          trailing={
            <Toggle
              testID="account-findable-toggle"
              value={findable}
              onValueChange={(value) => void handleFindable(value)}
              accentColor={theme.accent}
              accessibilityLabel="Let people with my email find me"
            />
          }
        />
        <SettingsRow
          testID="account-findable-phone"
          glyph="phone"
          title="Let people with my phone number find me"
          subtitle="When someone looks for friends in their contacts, you show up if your number is in them. It's never shown to anyone."
          trailing={
            <Toggle
              testID="account-findable-phone-toggle"
              value={findableByPhone}
              onValueChange={(value) => void handleFindableByPhone(value)}
              accentColor={theme.accent}
              accessibilityLabel="Let people with my phone number find me"
            />
          }
        />
        <SettingsRow
          testID="account-show-rank"
          glyph="award"
          title="Show my rank on my profile"
          subtitle="Your achievement rank and AP, for anyone who can see your profile. You always see yours."
          trailing={
            <Toggle
              testID="account-show-rank-toggle"
              value={showRank}
              onValueChange={(value) => void handleShowRank(value)}
              accentColor={theme.accent}
              accessibilityLabel="Show my rank on my profile"
            />
          }
        />
        <SettingsRow
          testID="account-blocked-people"
          glyph="slash"
          title="Blocked People"
          onPress={() => navigation.navigate('SettingsBlockedPeople')}
        />
      </SettingsGroup>

      <SettingsGroup title="Legal">
        <SettingsRow
          first
          testID="privacy-terms"
          glyph="file-text"
          title="Terms of Service"
          onPress={() => void openLegalPage('terms')}
        />
        <SettingsRow
          testID="privacy-policy"
          glyph="shield"
          title="Privacy Policy"
          onPress={() => void openLegalPage('privacy')}
        />
      </SettingsGroup>

      <SettingsGroup title="Account Actions">
        <SettingsRow
          first
          testID="sign-out-button"
          glyph="log-out"
          title="Sign Out"
          chevron={false}
          onPress={() => signOut()}
        />
        <SettingsRow
          testID="account-delete-account"
          glyph="trash-2"
          title={deleting ? 'Deleting Account…' : 'Delete Account'}
          destructive
          chevron={false}
          disabled={deleting}
          onPress={handleDeleteAccount}
        />
      </SettingsGroup>
    </Screen>
  );
}
