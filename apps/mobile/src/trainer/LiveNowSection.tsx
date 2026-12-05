import { StyleSheet, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { Text } from '../design/Text';
import { colors, radii, spacing, typeScale } from '../design/theme';
import type { GroupSummary } from '../lib/api';
import { SettingsGroup, SettingsRow } from '../settings/SettingsList';
import { withAlpha } from '../theme/accentColor';
import { ClientAvatar } from './ClientAvatar';
import type { ActivityClient, TrainerOpenSession } from './clientQueries';

export function startedLabel(iso: string): string {
  return `Started ${new Date(iso).toLocaleTimeString(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  })}`;
}

/**
 * What a trainer is running now, to pick back up (the Trainer Workspace's Clients and Sessions):
 * each client's live workout, their picture in its frame, and each live group workout they're in,
 * each with a quiet Resume. Nothing at all with nothing going.
 */
export function LiveNowSection({
  open,
  groups,
  clients,
  accent,
  onResume,
  onOpenGroup,
  testID = 'trainer-sessions',
}: {
  open: readonly TrainerOpenSession[];
  groups: readonly GroupSummary[];
  /** The clients, for their pictures and frames. */
  clients: readonly ActivityClient[];
  accent: string;
  onResume: (open: TrainerOpenSession) => void;
  onOpenGroup: (groupId: string) => void;
  testID?: string;
}) {
  if (open.length === 0 && groups.length === 0) return null;
  const faces = new Map(clients.map((client) => [client.clientId, client]));
  return (
    <SettingsGroup testID={`${testID}-live`} title="Live now">
      {open.map((session, index) => {
        const face = faces.get(session.clientId);
        return (
          <SettingsRow
            key={session.workoutId}
            testID={`${testID}-live-${session.workoutId}`}
            leading={
              <ClientAvatar
                name={session.clientName}
                avatarUrl={face?.avatarUrl}
                rankPeak={face?.rankPeak}
                size={44}
                live
              />
            }
            title={session.clientName}
            subtitle={startedLabel(session.startedAt)}
            trailing={<ResumePill accent={accent} />}
            chevron={false}
            accessibilityLabel={`${session.clientName}, ${startedLabel(session.startedAt)}, resume`}
            first={index === 0}
            onPress={() => onResume(session)}
          />
        );
      })}
      {groups.map((group, index) => (
        <SettingsRow
          key={group.id}
          testID={`${testID}-group-${group.id}`}
          leading={<GroupPicture />}
          title={group.name}
          subtitle={`Group workout · ${startedLabel(group.startedAt)}`}
          trailing={<ResumePill accent={accent} />}
          chevron={false}
          accessibilityLabel={`${group.name}, group workout, ${startedLabel(group.startedAt)}, resume`}
          first={index === 0 && open.length === 0}
          onPress={() => onOpenGroup(group.id)}
        />
      ))}
    </SettingsGroup>
  );
}

/**
 * A group's place among clients' pictures, the size of one: the raised surface a picture with
 * none shows (`Avatar`'s), its `users` glyph in `textSecondary` -- never a well of the accent
 * (Meet Day has none; the no-AI-slop critique, 2026-12-05).
 */
export function GroupPicture({ size = 44 }: { size?: number }) {
  return (
    <View
      style={[styles.picture, { width: size, height: size, borderRadius: size / 2 }]}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
    >
      <Feather name="users" size={Math.round(size * 0.45)} color={colors.textSecondary} />
    </View>
  );
}

/** "Resume", quietly, at a live row's end. */
function ResumePill({ accent }: { accent: string }) {
  return (
    <View style={[styles.resume, { backgroundColor: withAlpha(accent, 0.16) }]}>
      <Feather name="play" size={12} color={accent} />
      <Text style={[styles.resumeText, { color: accent }]}>Resume</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  picture: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceRaised,
  },
  resume: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radii.pill,
  },
  resumeText: {
    ...typeScale.label,
  },
});
