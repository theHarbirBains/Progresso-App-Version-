import { StyleSheet, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { PrimaryButton, SecondaryButton } from '../design/Button';
import { Text } from '../design/Text';
import { colors, radii, spacing, typeScale } from '../design/theme';
import type { TrainerClient } from '../lib/api';
import { withAlpha } from '../theme/accentColor';
import { ClientAvatar } from './ClientAvatar';
import { ClientBody, type BodyChange } from './ClientBody';
import { lastTrainedText, weekSpoken, type ClientTraining } from './clientTraining';
import { WeekStrip } from '../design/WeekStrip';

/**
 * The top of a client's page (TrainerClientDetailScreen), centred as a profile's: their framed
 * picture, name and username, how long they've been your client (`standing`), what's next on their
 * split; their height, weight and age (`ClientBody`, changeable while you train them); their week
 * and when they last trained; then Start Workout -- or Resume, while their live workout is going --
 * beside Log Past.
 */
export function ClientProfileTop({
  client,
  title,
  standing,
  canLog,
  nextDayName,
  live,
  training,
  age,
  onSaveBody,
  accent,
  onAccent,
  onStart,
  onResume,
  onLog,
}: {
  client: TrainerClient;
  title: string;
  standing: string | null;
  /** While you train them: their next day, their week, Start, Log Past and their body to edit. */
  canLog: boolean;
  /** Their next split day; undefined until read (or when it can't be). */
  nextDayName: string | null | undefined;
  /** Their live workout, run on your phone, is going. */
  live: boolean;
  training: ClientTraining;
  age: number | null;
  onSaveBody: (change: BodyChange) => Promise<void>;
  accent: string;
  onAccent: string;
  onStart: () => void;
  onResume: () => void;
  onLog: () => void;
}) {
  const weekLine = [
    `${training.thisWeek} ${training.thisWeek === 1 ? 'workout' : 'workouts'} this week`,
    `Last trained ${lastTrainedText(training.lastTrainedAt).toLowerCase()}`,
  ].join(' · ');

  return (
    <View testID="trainer-client-profile" style={styles.profile}>
      <View style={styles.hero}>
        <ClientAvatar
          name={title}
          avatarUrl={client.avatarUrl}
          rankPeak={client.rankPeak}
          size={104}
          live={live}
          entrance
          testID="trainer-client-avatar"
        />
        <Text style={styles.name} numberOfLines={2} accessibilityRole="header">
          {title}
        </Text>
        {client.username ? (
          <Text testID="trainer-client-username" style={styles.username}>
            @{client.username}
          </Text>
        ) : null}
        {standing ? (
          <Text testID="trainer-client-status" style={styles.status}>
            {standing}
          </Text>
        ) : null}
        {canLog && nextDayName !== undefined ? (
          <View
            testID="trainer-client-next"
            style={[styles.nextPill, { backgroundColor: withAlpha(accent, 0.14) }]}
          >
            <Feather name="calendar" size={13} color={accent} />
            <Text style={[styles.nextText, { color: accent }]} numberOfLines={1}>
              {nextDayName ? `Next: ${nextDayName}` : 'No split yet'}
            </Text>
          </View>
        ) : null}
      </View>

      <ClientBody client={client} age={age} editable={canLog} onSave={onSaveBody} />

      {canLog ? (
        <View testID="trainer-client-week" style={styles.week}>
          <WeekStrip
            week={training.week}
            spoken={weekSpoken(training.week)}
            testID="trainer-client-week-days"
          />
          <Text testID="trainer-client-last-trained" style={styles.weekLine}>
            {weekLine}
          </Text>
        </View>
      ) : null}

      {/* Their live workout, run on your phone: Start opens Start Workout on their split --
          no asking them, your link is their say-so (Harbir's call, 2026-12-04) -- or Resume
          the one going; beside it, a workout they've done already. */}
      <View style={styles.actions}>
        <View style={styles.action}>
          {canLog && live ? (
            <PrimaryButton
              testID="trainer-client-resume-live"
              label="Resume Workout"
              icon="play"
              accentColor={accent}
              onAccentColor={onAccent}
              onPress={onResume}
            />
          ) : (
            <PrimaryButton
              testID="trainer-client-start-workout"
              label="Start Workout"
              icon="play"
              disabled={!canLog}
              accentColor={accent}
              onAccentColor={onAccent}
              onPress={onStart}
            />
          )}
        </View>
        <View style={styles.action}>
          <SecondaryButton
            testID="trainer-client-log-workout"
            label="Log Past"
            icon="edit-3"
            disabled={!canLog}
            accessibilityLabel="Log Past Workout"
            onPress={onLog}
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  profile: {
    gap: spacing.xl,
    paddingHorizontal: spacing.lg,
  },
  hero: {
    alignItems: 'center',
    gap: spacing.xs,
  },
  name: {
    ...typeScale.title1,
    color: colors.textPrimary,
    textAlign: 'center',
    marginTop: spacing.md,
  },
  username: {
    ...typeScale.subhead,
    color: colors.textSecondary,
  },
  status: {
    ...typeScale.footnote,
    color: colors.textMuted,
    textAlign: 'center',
  },
  nextPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radii.pill,
    marginTop: spacing.sm,
    maxWidth: '100%',
  },
  nextText: {
    ...typeScale.label,
    flexShrink: 1,
  },
  week: {
    gap: spacing.md,
    paddingVertical: spacing.lg,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.hairline,
  },
  weekLine: {
    ...typeScale.footnote,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  action: {
    flex: 1,
  },
});
