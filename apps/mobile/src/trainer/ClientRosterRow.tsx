import { Pressable, StyleSheet, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { Text } from '../design/Text';
import { colors, fonts, minTouchTarget, radii, spacing, typeScale } from '../design/theme';
import type { TrainerClient } from '../lib/api';
import { withAlpha } from '../theme/accentColor';
import { useAppTheme } from '../theme/appThemeContext';
import { ClientAvatar } from './ClientAvatar';
import { lastTrainedText, weekSpoken, type ClientTraining } from './clientTraining';
import { WeekLights } from './WeekLights';
import { clientName } from './clientPicker';

const AVATAR = 52;

/**
 * One client on the Trainer Workspace's roster (Harbir's ask, 2026-12-05: "a good way to view all
 * clients"): their picture in its rank frame, their name and line (their link, and their next split
 * day for one you train), then their week as lights and when they last trained -- and a Live pill
 * while you're running a workout for them. The row reaches the screen's edges and lights when
 * pressed, as a Settings row does; an invite has nothing to open yet, so it has no chevron.
 */
export function ClientRosterRow({
  client,
  line,
  training,
  today,
  live = false,
  first = false,
  onPress,
  testID,
}: {
  client: TrainerClient;
  /** Their link and next split day (TrainerClientsScreen's clientLine). */
  line: string;
  /** Their week and latest workout -- absent for an invite or a request still waiting. */
  training?: ClientTraining;
  /** Today's place in the week, Monday 0. */
  today: number;
  live?: boolean;
  first?: boolean;
  onPress?: () => void;
  testID?: string;
}) {
  const accent = useAppTheme().accent.accent;
  // An invite has no name of its own until they sign up: the address it went to.
  const name = client.displayName?.trim() || client.email || clientName(client);
  const spoken = [
    name,
    line,
    live ? 'Live workout going' : null,
    training ? weekSpoken(training.week) : null,
    training ? `Last trained ${lastTrainedText(training.lastTrainedAt).toLowerCase()}` : null,
  ]
    .filter(Boolean)
    .join(', ');

  const body = (
    <>
      <ClientAvatar
        name={name}
        avatarUrl={client.avatarUrl}
        rankPeak={client.rankPeak}
        size={AVATAR}
        live={live}
        testID={testID ? `${testID}-avatar` : undefined}
      />
      <View style={styles.body}>
        <View style={styles.titleRow}>
          <Text style={styles.name} numberOfLines={1}>
            {name}
          </Text>
          {live ? (
            <View
              testID={testID ? `${testID}-live` : undefined}
              style={[styles.livePill, { backgroundColor: withAlpha(accent, 0.16) }]}
            >
              <Text style={[styles.liveText, { color: accent }]}>Live</Text>
            </View>
          ) : null}
        </View>
        <Text style={styles.line} numberOfLines={1}>
          {line}
        </Text>
        {training ? (
          <View style={styles.weekRow}>
            <WeekLights
              week={training.week}
              today={today}
              testID={testID ? `${testID}-week` : undefined}
            />
            <Text
              testID={testID ? `${testID}-last` : undefined}
              style={styles.last}
              numberOfLines={1}
            >
              {lastTrainedText(training.lastTrainedAt)}
            </Text>
          </View>
        ) : null}
      </View>
      {onPress ? <Feather name="chevron-right" size={18} color={colors.textMuted} /> : null}
    </>
  );

  const frame = [styles.row, !first && styles.divider];
  if (!onPress) {
    return (
      <View testID={testID} style={frame} accessible accessibilityLabel={spoken}>
        {body}
      </View>
    );
  }
  return (
    <Pressable
      testID={testID}
      style={({ pressed }) => [frame, pressed && styles.pressed]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={spoken}
      accessibilityHint="Opens their page"
    >
      {body}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: minTouchTarget + spacing.lg,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
  },
  divider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairlineStrong,
  },
  pressed: {
    backgroundColor: colors.surfaceRaised,
  },
  body: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  name: {
    ...typeScale.headline,
    color: colors.textPrimary,
    flexShrink: 1,
  },
  livePill: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 1,
    borderRadius: radii.pill,
  },
  liveText: {
    ...typeScale.caption,
    fontFamily: fonts.semibold,
  },
  line: {
    ...typeScale.footnote,
    color: colors.textSecondary,
  },
  weekRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  last: {
    ...typeScale.figureS,
    color: colors.textMuted,
    flexShrink: 1,
  },
});
