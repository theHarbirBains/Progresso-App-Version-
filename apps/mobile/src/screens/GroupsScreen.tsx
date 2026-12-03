import { useCallback, useEffect, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { useAuth } from '../auth/AuthProvider';
import { AppHeader } from '../design/AppHeader';
import { SecondaryButton, PrimaryButton } from '../design/Button';
import { EmptyState } from '../design/EmptyState';
import { ErrorState } from '../design/ErrorState';
import { ListRow } from '../design/ListRow';
import { LoadingState } from '../design/LoadingState';
import { haptic } from '../design/haptics';
import { Screen } from '../design/Screen';
import { SkeletonRows } from '../design/Skeleton';
import { foldSmoothly } from '../design/smoothLayout';
import { Text } from '../design/Text';
import { colors, spacing, typeScale } from '../design/theme';
import {
  listGroupInvites,
  listGroups,
  respondToGroupInvite,
  type GroupInvite,
  type GroupSummary,
} from '../lib/api';
import type { RootStackScreenProps } from '../navigation/types';
import { useReduceMotionPreference } from '../navigation/navigationTransitions';
import { useProgressTheme } from '../progress/useProgressTheme';
import { formatCardDate } from '../workouts/workoutFormat';

type Props = RootStackScreenProps<'Groups'>;

/** Group workouts: answer invites and open the groups that are live. A group is started from Start Workout. */
export function GroupsScreen({ navigation }: Props) {
  const { session } = useAuth();
  const accessToken = session?.access_token;
  const { theme } = useProgressTheme();
  const reduceMotion = useReduceMotionPreference();

  const [groups, setGroups] = useState<GroupSummary[] | null>(null);
  const [invites, setInvites] = useState<GroupInvite[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!accessToken) return;
    setError(null);
    try {
      const [live, waiting] = await Promise.all([
        listGroups(accessToken),
        listGroupInvites(accessToken),
      ]);
      setGroups(live);
      setInvites(waiting);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load your groups');
    }
  }, [accessToken]);

  useEffect(() => {
    void load();
  }, [load]);

  async function answer(groupId: string, action: 'accept' | 'decline') {
    if (!accessToken) return;
    try {
      await respondToGroupInvite(accessToken, groupId, action);
      // Accepted is a success; a declined invite folds away.
      if (action === 'accept') haptic('success');
      else foldSmoothly(reduceMotion);
      // Accepted: straight into the same live workout, with no code to type.
      if (action === 'accept') navigation.navigate('GroupSession', { groupId });
      await load();
    } catch (err) {
      Alert.alert('Could not answer the invite', err instanceof Error ? err.message : 'Try again');
    }
  }

  return (
    <Screen
      scrollTestID="groups-scroll"
      contentContainerStyle={styles.content}
      header={
        <AppHeader
          title="Group Workouts"
          subtitle="Your live and invited groups"
          onBack={() => navigation.goBack()}
          testID="groups-header"
        />
      }
    >
      {error ? (
        <View style={styles.gutter}>
          <ErrorState testID="groups-error" message={error} onRetry={() => void load()} />
        </View>
      ) : null}
      {groups === null && !error ? (
        <View style={styles.gutter}>
          <SkeletonRows testID="groups-loading" count={4} />
        </View>
      ) : null}

      {groups !== null ? (
        <>
          {invites.length > 0 ? (
            <View testID="groups-invites">
              <Heading title="Invites" />
              {invites.map((invite, index) => (
                <View
                  key={invite.groupId}
                  testID={`group-invite-${invite.groupId}`}
                  style={[styles.invite, index > 0 && styles.divider]}
                >
                  <Text style={styles.name}>{invite.name}</Text>
                  <Text style={styles.line}>
                    {`${
                      invite.invitedByDisplayName ?? invite.hostDisplayName ?? 'A friend'
                    } wants to start a live workout with you`}
                  </Text>
                  <Text style={styles.meta}>{formatCardDate(invite.invitedAt)}</Text>
                  <View style={styles.actions}>
                    <SecondaryButton
                      testID={`group-invite-decline-${invite.groupId}`}
                      label="Decline"
                      size="sm"
                      onPress={() => void answer(invite.groupId, 'decline')}
                    />
                    <PrimaryButton
                      testID={`group-invite-accept-${invite.groupId}`}
                      label="Accept"
                      size="sm"
                      accentColor={theme.accent}
                      onAccentColor={theme.onAccent}
                      onPress={() => void answer(invite.groupId, 'accept')}
                    />
                  </View>
                </View>
              ))}
            </View>
          ) : null}

          <View testID="groups-live">
            <Heading title="Live now" />
            {groups.length === 0 ? (
              <View style={styles.gutter}>
                <EmptyState
                  testID="groups-empty"
                  title="No live groups"
                  description="Start one from Start Workout, or accept an invite."
                />
              </View>
            ) : (
              groups.map((group, index) => (
                <ListRow
                  key={group.id}
                  testID={`group-row-${group.id}`}
                  style={[styles.row, index > 0 && styles.divider]}
                  title={group.name}
                  subtitle={group.myRole === 'host' ? 'You are hosting' : 'You are in this group'}
                  detail={formatCardDate(group.startedAt)}
                  chevron
                  onPress={() => navigation.navigate('GroupSession', { groupId: group.id })}
                />
              ))
            )}
          </View>
        </>
      ) : null}
    </Screen>
  );
}

/** A list's quiet heading. */
function Heading({ title }: { title: string }) {
  return (
    <View style={styles.heading}>
      <Text accessibilityRole="header" style={styles.headingText}>
        {title}
      </Text>
    </View>
  );
}

// Meet Day (section 6): no cards -- invites and live groups as rows reaching the screen's edges
// on hairlines under quiet headings, as Notifications' and Find People's lists are.
const styles = StyleSheet.create({
  content: {
    gap: spacing.lg,
  },
  gutter: {
    paddingHorizontal: spacing.lg,
  },
  heading: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xs,
  },
  headingText: {
    ...typeScale.headline,
    color: colors.textMuted,
  },
  row: {
    paddingHorizontal: spacing.lg,
  },
  divider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairlineStrong,
  },
  invite: {
    gap: 2,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  name: {
    ...typeScale.headline,
    color: colors.textPrimary,
  },
  line: {
    ...typeScale.subhead,
    color: colors.textSecondaryBright,
  },
  meta: {
    ...typeScale.footnote,
    color: colors.textMuted,
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
});
