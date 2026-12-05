import { useEffect, useRef, useState } from 'react';
import { Linking } from 'react-native';
import { AppHeader } from '../design/AppHeader';
import { TextButton } from '../design/Button';
import { Text } from '../design/Text';
import { LoadingState } from '../design/LoadingState';
import { Screen } from '../design/Screen';
import { Toggle } from '../design/Toggle';
import { registerPushToken, unregisterPushToken } from '../lib/api';
import { requestPushToken } from '../lib/pushNotifications';
import type { RootStackScreenProps } from '../navigation/types';
import { useAuth } from '../auth/AuthProvider';
import { useProfile } from '../profile/ProfileProvider';
import { useProgressTheme } from '../progress/useProgressTheme';
import { ComingSoonRow } from '../settings/ComingSoonRow';
import {
  SettingsGroup,
  SettingsNote,
  SettingsRow,
  settingsListStyles,
} from '../settings/SettingsList';
import { settingsStyles as styles } from '../settings/settingsStyles';
import { useMembership } from '../membership/useMembership';
import { useReminders } from '../notifications/remindersContext';
import { timeLabel, type ReminderSettings } from '../notifications/reminderSettings';
import { TimeChoiceSheet } from '../notifications/TimeChoiceSheet';
import { useClientActivitySetting } from '../notifications/useClientActivitySetting';
import { useWorkspace } from '../workspace/WorkspaceContext';

type TimedReminder = 'meals' | 'checkIn' | 'weekly';

const TIME_TITLES: Record<TimedReminder, string> = {
  meals: 'Log Your Meals',
  checkIn: 'Protein & Calorie Check-in',
  weekly: 'Weekly Summary',
};

type Props = RootStackScreenProps<'SettingsNotifications'>;

/**
 * Notifications: the two opt-in preferences as toggle rows, then the reminders -- scheduled on
 * this phone (notifications/RemindersProvider.tsx), each with its own toggle and, where it has
 * one, its time: Workouts' (training nudges, PR cheers, the weekly summary) for everyone, Nutrition's (log your meals, the protein and calorie check-in)
 * only with a membership that includes it. They come only with Push Notifications on, and only
 * once the phone allows them -- if it doesn't, a line says so, with a way to its Settings.
 * Social notifications are still a visible "Coming Soon" row, never a toggle that does nothing.
 */
export function SettingsNotificationsScreen({ navigation }: Props) {
  const { session, user } = useAuth();
  // A trainer's pushes about their clients (only trainers have any).
  const trainer = useWorkspace()?.isTrainer === true;
  const clientActivity = useClientActivitySetting(user?.id, trainer);
  const accessToken = session?.access_token;
  const { theme } = useProgressTheme();
  const { profile, loading, updateProfile } = useProfile();
  const membership = useMembership();
  const reminders = useReminders();
  const [choosingTime, setChoosingTime] = useState<TimedReminder | null>(null);

  const [pushNotificationsOptIn, setPushNotificationsOptIn] = useState(false);
  const [saving, setSaving] = useState(false);

  // Seeds the toggles from the shared profile cache exactly once, the first
  // time it resolves -- matching every other Settings form's own seeding
  // convention (see SettingsPersonalInfoScreen's own comment).
  const hasSeededRef = useRef(false);
  useEffect(() => {
    if (!profile || hasSeededRef.current) return;
    hasSeededRef.current = true;
    setPushNotificationsOptIn(profile.pushNotificationsOptIn ?? false);
  }, [profile]);

  async function handleTogglePush(value: boolean) {
    const previous = pushNotificationsOptIn;
    setPushNotificationsOptIn(value);
    setSaving(true);
    try {
      // requestPushToken() is iOS-only and returns the SAME token every call
      // once permission is granted (no new prompt) -- so re-deriving it here
      // rather than holding it in state also works for turning the
      // preference back off, with no separate "remember the token" plumbing.
      if (accessToken) {
        const token = await requestPushToken();
        if (token) {
          if (value) {
            await registerPushToken(accessToken, token, 'ios');
          } else {
            await unregisterPushToken(accessToken, token);
          }
        }
        // A null token (denied permission, or Android for now) just means
        // there's nothing to register/unregister yet -- the preference
        // itself still saves below, same as it always has.
      }
      await updateProfile({ pushNotificationsOptIn: value });
      // Asked just now, perhaps: the reminders start once the phone allows them.
      void reminders.refreshAllowed();
    } catch {
      setPushNotificationsOptIn(previous);
    } finally {
      setSaving(false);
    }
  }

  const settings = reminders.settings;
  const remindersOff = !pushNotificationsOptIn || reminders.allowed === false;

  function change(next: Partial<ReminderSettings>) {
    if (settings) reminders.update({ ...settings, ...next });
  }

  function reminderToggle(kind: keyof ReminderSettings, label: string) {
    return (
      <Toggle
        testID={`notif-${kind}-toggle`}
        value={settings?.[kind].on ?? false}
        onValueChange={(on) => settings && change({ [kind]: { ...settings[kind], on } })}
        disabled={!settings || remindersOff}
        accentColor={theme.accent}
        onAccentColor={theme.onAccent}
        accessibilityLabel={label}
      />
    );
  }

  function timeRow(kind: TimedReminder) {
    if (!settings?.[kind].on) return null;
    return (
      <SettingsRow
        testID={`notif-${kind}-time`}
        glyph="clock"
        title="Time"
        value={timeLabel(settings[kind].time)}
        onPress={() => setChoosingTime(kind)}
        disabled={remindersOff}
        accessibilityLabel={`${TIME_TITLES[kind]} time, ${timeLabel(settings[kind].time)}`}
      />
    );
  }

  // Social pushes, each on unless turned off -- saved to the account, since the server sends them.
  const [social, setSocial] = useState({
    notifyFollows: profile?.notifyFollows ?? true,
    notifyFollowAccepted: profile?.notifyFollowAccepted ?? true,
    notifyLikes: profile?.notifyLikes ?? true,
    notifyComments: profile?.notifyComments ?? true,
    notifyGroupInvites: profile?.notifyGroupInvites ?? true,
  });
  useEffect(() => {
    if (!profile) return;
    setSocial({
      notifyFollows: profile.notifyFollows ?? true,
      notifyFollowAccepted: profile.notifyFollowAccepted ?? true,
      notifyLikes: profile.notifyLikes ?? true,
      notifyComments: profile.notifyComments ?? true,
      notifyGroupInvites: profile.notifyGroupInvites ?? true,
    });
  }, [profile]);

  async function handleToggleSocial(key: keyof typeof social, value: boolean) {
    const previous = social;
    setSocial({ ...social, [key]: value });
    setSaving(true);
    try {
      await updateProfile({ [key]: value });
    } catch {
      setSocial(previous);
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <LoadingState testID="settings-notifications-loading" />;
  }

  return (
    <Screen
      testID="settings-notifications-screen"
      scrollTestID="settings-notifications-scroll"
      contentContainerStyle={settingsListStyles.page}
      header={
        <AppHeader
          testID="settings-notifications-header"
          title="Notifications"
          onBack={() => navigation.goBack()}
        />
      }
    >
      <SettingsGroup title="Notifications">
        <SettingsRow
          first
          glyph="bell"
          title="Push Notifications"
          subtitle="General notifications from Progresso."
          trailing={
            <Toggle
              testID="notif-push-toggle"
              value={pushNotificationsOptIn}
              onValueChange={handleTogglePush}
              disabled={saving}
              accentColor={theme.accent}
              accessibilityLabel="Push Notifications"
            />
          }
        />
        {/* No email is sent that this would turn on or off yet (the welcome email goes to
            everyone), so it's a Coming Soon row, never a switch that does nothing. */}
        <ComingSoonRow
          testID="notif-email-coming-soon"
          icon="mail"
          title="Email Notifications"
          showDivider
        />
      </SettingsGroup>

      {!pushNotificationsOptIn ? (
        <SettingsNote>
          <Text testID="notif-reminders-need-push" style={styles.intro}>
            Turn on Push Notifications to get the reminders below.
          </Text>
        </SettingsNote>
      ) : reminders.allowed === false ? (
        <SettingsNote testID="notif-reminders-blocked">
          <Text style={styles.intro}>
            Notifications are turned off for Progresso in your iPhone&apos;s Settings, so reminders
            can&apos;t show.
          </Text>
          <TextButton
            testID="notif-open-settings"
            label="Open iPhone Settings"
            onPress={() => void Linking.openSettings()}
          />
        </SettingsNote>
      ) : null}

      <SettingsGroup title="Workout Reminders">
        <SettingsRow
          first
          testID="notif-workout"
          glyph="compass"
          title="Training Nudges"
          subtitle="After a couple of days off: what's up next in your split, or a muscle you haven't trained in a while."
          trailing={reminderToggle('workout', 'Training Nudges')}
        />
        <SettingsRow
          testID="notif-prCheers"
          glyph="award"
          title="PR Cheers"
          subtitle="When you finish a workout with a new PR."
          trailing={reminderToggle('prCheers', 'PR Cheers')}
        />
        <SettingsRow
          testID="notif-weekly"
          glyph="bar-chart-2"
          title="Weekly Summary"
          subtitle="Every Sunday, your week's summary."
          trailing={reminderToggle('weekly', 'Weekly Summary')}
        />
        {timeRow('weekly')}
      </SettingsGroup>

      {/* Nutrition's reminders only with a membership that includes it. */}
      {membership.nutrition ? (
        <SettingsGroup title="Nutrition Reminders">
          <SettingsRow
            first
            testID="notif-meals"
            glyph="coffee"
            title="Log Your Meals"
            subtitle="If nothing's logged yet that day."
            trailing={reminderToggle('meals', 'Log Your Meals')}
          />
          {timeRow('meals')}
          <SettingsRow
            testID="notif-checkIn"
            glyph="target"
            title="Protein & Calorie Check-in"
            subtitle="The day's calories and protein against your targets."
            trailing={reminderToggle('checkIn', 'Protein & Calorie Check-in')}
          />
          {timeRow('checkIn')}
        </SettingsGroup>
      ) : null}

      <SettingsGroup title="Social">
        {!pushNotificationsOptIn ? (
          <SettingsNote>
            <Text testID="notif-social-need-push" style={styles.intro}>
              Turn on Push Notifications to get these.
            </Text>
          </SettingsNote>
        ) : null}
        <SettingsRow
          first
          testID="notif-social-follows"
          glyph="user-plus"
          title="Follow Requests"
          subtitle="When someone asks to follow you, or starts following your public profile."
          trailing={
            <Toggle
              testID="notif-social-follows-toggle"
              value={social.notifyFollows}
              onValueChange={(value) => void handleToggleSocial('notifyFollows', value)}
              disabled={saving}
              accentColor={theme.accent}
              accessibilityLabel="Follow Requests"
            />
          }
        />
        <SettingsRow
          testID="notif-social-follow-accepted"
          glyph="user-check"
          title="Accepted Requests"
          subtitle="When someone accepts your follow request."
          trailing={
            <Toggle
              testID="notif-social-follow-accepted-toggle"
              value={social.notifyFollowAccepted}
              onValueChange={(value) => void handleToggleSocial('notifyFollowAccepted', value)}
              disabled={saving}
              accentColor={theme.accent}
              accessibilityLabel="Accepted Requests"
            />
          }
        />
        <SettingsRow
          testID="notif-social-likes"
          glyph="heart"
          title="Likes"
          subtitle="When someone likes one of your workouts."
          trailing={
            <Toggle
              testID="notif-social-likes-toggle"
              value={social.notifyLikes}
              onValueChange={(value) => void handleToggleSocial('notifyLikes', value)}
              disabled={saving}
              accentColor={theme.accent}
              accessibilityLabel="Likes"
            />
          }
        />
        <SettingsRow
          testID="notif-social-comments"
          glyph="message-circle"
          title="Comments"
          subtitle="When someone comments on one of your workouts."
          trailing={
            <Toggle
              testID="notif-social-comments-toggle"
              value={social.notifyComments}
              onValueChange={(value) => void handleToggleSocial('notifyComments', value)}
              disabled={saving}
              accentColor={theme.accent}
              accessibilityLabel="Comments"
            />
          }
        />
        <SettingsRow
          testID="notif-social-group-invites"
          glyph="users"
          title="Workout Invitations"
          subtitle="When a friend invites you to work out together, and the answer to one you sent."
          trailing={
            <Toggle
              testID="notif-social-group-invites-toggle"
              value={social.notifyGroupInvites}
              onValueChange={(value) => void handleToggleSocial('notifyGroupInvites', value)}
              disabled={saving}
              accentColor={theme.accent}
              accessibilityLabel="Workout Invitations"
            />
          }
        />
      </SettingsGroup>

      {/* A trainer's, about their clients -- only where the account has the switch. */}
      {trainer && clientActivity.value !== null ? (
        <SettingsGroup title="Coaching">
          <SettingsRow
            first
            testID="notif-clients"
            glyph="briefcase"
            title="Client Activity"
            subtitle="When a client finishes a workout, accepts your request or joins Progresso."
            trailing={
              <Toggle
                testID="notif-clients-toggle"
                value={clientActivity.value}
                onValueChange={(value) => void clientActivity.change(value)}
                accentColor={theme.accent}
                accessibilityLabel="Client Activity"
              />
            }
          />
        </SettingsGroup>
      ) : null}

      <TimeChoiceSheet
        title={choosingTime ? TIME_TITLES[choosingTime] : null}
        value={choosingTime && settings ? settings[choosingTime].time : 0}
        accentColor={theme.accent}
        onAccentColor={theme.onAccent}
        onClose={() => setChoosingTime(null)}
        onChoose={(time) => {
          if (choosingTime && settings) {
            change({ [choosingTime]: { ...settings[choosingTime], time } });
          }
        }}
      />
    </Screen>
  );
}
