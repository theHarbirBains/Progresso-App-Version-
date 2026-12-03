import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { useAuth } from '../auth/AuthProvider';
import { AppHeader } from '../design/AppHeader';
import { PrimaryButton, SecondaryButton, TextButton } from '../design/Button';
import { ErrorState } from '../design/ErrorState';
import { LoadingState } from '../design/LoadingState';
import { Screen } from '../design/Screen';
import { StatStrip } from '../design/StatStrip';
import { Text } from '../design/Text';
import { colors, spacing, typeScale } from '../design/theme';
import {
  endTrainerLink,
  listMyTrainers,
  listTrainerRequests,
  respondToTrainerRequest,
  type TrainerRequest,
} from '../lib/api';
import type { RootStackScreenProps } from '../navigation/types';
import { useProgressTheme } from '../progress/useProgressTheme';
import {
  SettingsGroup,
  SettingsNote,
  SettingsRow,
  settingsListStyles,
} from '../settings/SettingsList';
import { formatCardDate } from '../workouts/workoutFormat';
import { useWorkspace } from '../workspace/WorkspaceContext';

type Props = RootStackScreenProps<'TrainerAccess'>;

interface AccessData {
  requests: TrainerRequest[];
  trainers: TrainerRequest[];
}

/**
 * Trainer access -- the side of it everyone has -- as widgets: an overview of who can log
 * for you; requests waiting on you (Accept is the one primary action); your trainers, each
 * with End; for a trainer, a way into their Trainer Workspace (their clients live there,
 * not here); how trainer access works; and linking history a trainer tracked before you
 * joined. A side-menu page, so the menu button sits at the top left.
 */
export function TrainerAccessScreen({ navigation }: Props) {
  const { session } = useAuth();
  const accessToken = session?.access_token;
  const { theme } = useProgressTheme();

  // The workspace (absent outside the app shell, e.g. in a test).
  const workspace = useWorkspace();
  const [data, setData] = useState<AccessData | null>(null);
  const [loading, setLoading] = useState(true);
  // Only the first load shows placeholders; coming back refreshes in place.
  const hasLoaded = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const [busyTrainerId, setBusyTrainerId] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!accessToken) return;
    if (!hasLoaded.current) setLoading(true);
    setError(null);
    try {
      const [requests, trainers] = await Promise.all([
        listTrainerRequests(accessToken),
        listMyTrainers(accessToken),
      ]);
      setData({ requests, trainers });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load trainer access');
    } finally {
      setLoading(false);
      hasLoaded.current = true;
    }
  }, [accessToken]);

  // Loads each time the page comes into view -- including the first, so no separate mount load --
  // and coming back from a client's page shows any change straight away.
  useEffect(() => {
    const unsubscribe = navigation.addListener('focus', () => void load());
    return unsubscribe;
  }, [navigation, load]);

  async function respond(trainerId: string, action: 'accept' | 'decline') {
    if (!accessToken || busyTrainerId) return;
    setBusyTrainerId(trainerId);
    try {
      await respondToTrainerRequest(accessToken, trainerId, action);
      await load();
    } catch (err) {
      Alert.alert('Could not update the request', err instanceof Error ? err.message : 'Try again');
    } finally {
      setBusyTrainerId(null);
    }
  }

  function confirmEnd(trainerId: string) {
    Alert.alert(
      'End trainer link',
      'This trainer will no longer be able to log workouts for you or see your data. Workouts they already logged stay on your account.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'End link',
          style: 'destructive',
          onPress: () => void end(trainerId),
        },
      ],
    );
  }

  async function end(trainerId: string) {
    if (!accessToken) return;
    try {
      await endTrainerLink(accessToken, trainerId);
      await load();
    } catch (err) {
      Alert.alert('Could not end the link', err instanceof Error ? err.message : 'Try again');
    }
  }

  const trainerCount = data?.trainers.length ?? 0;
  const statusLine =
    trainerCount === 0
      ? 'No trainer can log workouts for you right now.'
      : trainerCount === 1
        ? 'One trainer can log workouts for you.'
        : `${trainerCount} trainers can log workouts for you.`;

  return (
    <Screen
      contentContainerStyle={settingsListStyles.page}
      header={
        <AppHeader
          title="Trainer Access"
          testID="trainer-access-header"
          onBack={() => navigation.goBack()}
        />
      }
    >
      {loading ? <LoadingState testID="trainer-access-loading" inline /> : null}

      {!loading && error ? (
        <SettingsNote>
          <ErrorState testID="trainer-access-error" message={error} onRetry={() => void load()} />
        </SettingsNote>
      ) : null}

      {!loading && !error && data ? (
        <>
          {/* Where things stand, in a line and two figures. */}
          <SettingsNote testID="trainer-access-overview">
            <Text testID="trainer-access-status" style={styles.lede}>
              {statusLine}
            </Text>
            <StatStrip
              figures={[
                {
                  testID: 'trainer-access-stat-trainers',
                  value: String(trainerCount),
                  label: trainerCount === 1 ? 'Trainer' : 'Trainers',
                },
                {
                  testID: 'trainer-access-stat-requests',
                  value: String(data.requests.length),
                  label: data.requests.length === 1 ? 'Request' : 'Requests',
                },
              ]}
            />
          </SettingsNote>

          {data.requests.length > 0 ? (
            <SettingsGroup testID="trainer-access-requests" title="Waiting for you">
              <SettingsNote>
                <Text style={styles.lede}>
                  A trainer wants to log workouts for you. You decide whether to accept.
                </Text>
              </SettingsNote>
              {/* Each request a row to the edges, its answer under it in the gutter (as a group
                  invite is). */}
              {data.requests.map((request, index) => (
                <View
                  key={request.trainerId}
                  style={[styles.request, index > 0 && styles.requestDivider]}
                >
                  <SettingsRow
                    first
                    testID={`trainer-request-${request.trainerId}`}
                    title={request.trainerDisplayName ?? 'A trainer'}
                    subtitle={`Asked ${formatCardDate(request.requestedAt)}`}
                  />
                  <View style={styles.actions}>
                    <SecondaryButton
                      testID={`trainer-request-decline-${request.trainerId}`}
                      label="Decline"
                      size="sm"
                      disabled={busyTrainerId !== null}
                      onPress={() => void respond(request.trainerId, 'decline')}
                    />
                    <PrimaryButton
                      testID={`trainer-request-accept-${request.trainerId}`}
                      label="Accept"
                      size="sm"
                      loading={busyTrainerId === request.trainerId}
                      disabled={busyTrainerId !== null}
                      accentColor={theme.accent}
                      onAccentColor={theme.onAccent}
                      onPress={() => void respond(request.trainerId, 'accept')}
                    />
                  </View>
                </View>
              ))}
            </SettingsGroup>
          ) : null}

          <SettingsGroup testID="trainer-access-trainers" title="Your trainers">
            {data.trainers.length === 0 ? (
              <SettingsNote>
                <Text testID="trainer-access-empty" style={styles.empty}>
                  A trainer can ask to log workouts for you. Their request will appear here, and you
                  decide whether to accept it.
                </Text>
              </SettingsNote>
            ) : (
              data.trainers.map((trainer, index) => (
                <SettingsRow
                  key={trainer.trainerId}
                  testID={`trainer-active-${trainer.trainerId}`}
                  title={trainer.trainerDisplayName ?? 'Your trainer'}
                  subtitle="Can log workouts for you"
                  first={index === 0}
                  trailing={
                    <TextButton
                      testID={`trainer-end-${trainer.trainerId}`}
                      label="End"
                      destructive
                      onPress={() => confirmEnd(trainer.trainerId)}
                    />
                  }
                />
              ))
            )}
          </SettingsGroup>

          {workspace?.isTrainer ? (
            <SettingsGroup testID="trainer-access-coaching" title="Coaching">
              <SettingsRow
                first
                testID="trainer-access-open-workspace"
                glyph="users"
                title="Open Trainer Workspace"
                subtitle="Your clients, adding a client, and logging their workouts."
                onPress={() => workspace.switchTo('trainer')}
              />
            </SettingsGroup>
          ) : null}

          <SettingsGroup testID="trainer-access-how" title="How it works">
            <SettingsRow
              first
              glyph="user-plus"
              title="A trainer asks"
              subtitle="Their request shows up here, waiting for you."
            />
            <SettingsRow
              glyph="check-circle"
              title="You decide"
              subtitle="Accept, and they can log workouts for you and see your training."
            />
            <SettingsRow
              glyph="x-circle"
              title="End it any time"
              subtitle="Workouts they already logged stay on your account."
            />
          </SettingsGroup>

          <SettingsGroup testID="trainer-access-claim" title="Tracked before you joined?">
            <SettingsRow
              first
              testID="trainer-access-open-claim"
              glyph="link"
              title="Link tracked history"
              subtitle="Enter the code a trainer gave you to move that history onto your account."
              onPress={() => navigation.navigate('TrainerClaim')}
            />
          </SettingsGroup>
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  lede: {
    ...typeScale.subhead,
    color: colors.textSecondaryBright,
  },
  // A request: its row, then Decline and Accept in the gutter under it.
  request: {
    paddingBottom: spacing.md,
  },
  requestDivider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairlineStrong,
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
  },
  empty: {
    ...typeScale.subhead,
    color: colors.textSecondary,
  },
});
