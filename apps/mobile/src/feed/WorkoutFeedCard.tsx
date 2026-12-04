import type { ReactNode } from 'react';
import { Pressable, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { Avatar } from '../design/Avatar';
import { RankFramed } from '../social/RankFrame';
import { Text } from '../design/Text';
import { colors, minTouchTarget, spacing, typeScale } from '../design/theme';
import { GlyphWell } from '../design/GlyphWell';
import { CARDIO_INFO, cardioDetails, cardioName } from '../cardio/cardioActivities';
import { useAppTheme } from '../theme/appThemeContext';
import type { EnrichedWorkoutSummary } from '../workouts/workoutHistoryEnrichment';
import { SPLIT_MUSCLE_GROUP_LABELS } from '../workouts/splitMuscleGroups';
import { formatCardDate, formatCardDuration } from '../workouts/workoutFormat';
import type { SocialSummary } from '../lib/socialApi';
import { WorkoutSocialBar } from '../social/WorkoutSocialBar';
import { RecentWorkoutTopSets } from './RecentWorkoutTopSets';

/** The fields a workout row shows; Feed and the trainer view both supply these. */
export type WorkoutCardData = Pick<
  EnrichedWorkoutSummary,
  | 'id'
  | 'name'
  | 'muscleGroups'
  | 'durationMinutes'
  | 'completedExerciseCount'
  | 'completedSetCount'
  | 'topSets'
  | 'cardio'
  | 'totalMinutes'
>;

interface Props {
  /** Prefixes every test id, so each place the row shows keeps its own: e.g. "feed-item-workout". */
  idPrefix: string;
  workout: WorkoutCardData;
  authorName: string;
  avatarUrl?: string | null;
  /** The frame round their picture: the most AP they've had (social/RankFrame.tsx). */
  rankPeak?: number;
  /** The date shown in the byline. Feed shows the workout's own date. */
  timestamp: string;
  weightUnit: 'kg' | 'lb';
  onPress?: () => void;
  /** Shows a "more" glyph in the byline -- a friend's workout, to report it or block them. */
  onMore?: () => void;
  /** The byline (avatar and name) opens its person's profile. */
  onAuthorPress?: () => void;
  /** Likes and comments under it (social/WorkoutSocialBar): absent, no bar. */
  social?: {
    summary: SocialSummary;
    onToggleLike: () => void;
    onComments: () => void;
    accentColor: string;
  };
  /** Extra actions shown under it, e.g. a trainer's Edit and Delete. Feed passes none. */
  actions?: ReactNode;
  /** A hairline above it -- every row but the first in a list. */
  divider?: boolean;
}

/**
 * One finished workout as a row on Feed (Meet Day: rows on hairlines, not a card each): the
 * person (their initials or photo, name and when), the workout's name, its figures as one mono
 * line, its top sets (a carousel, an exercise a slide), its cardio, and likes and comments. Pressed, the row lights the iOS way.
 * The Feed and a trainer's view of a client both use it, so they match.
 */
export function WorkoutFeedCard({
  idPrefix,
  workout,
  authorName,
  avatarUrl,
  rankPeak,
  timestamp,
  weightUnit,
  onPress,
  onMore,
  onAuthorPress,
  social,
  actions,
  divider = false,
}: Props) {
  const cardio = workout.cardio ?? [];
  const cardioOnly = cardio.length > 0 && workout.completedSetCount === 0;
  const accent = useAppTheme().accent.accent;
  // The author, More, like and comment are buttons of their own, so the row isn't one accessible
  // element folding them in: VoiceOver reaches each, and the workout's name opens it.
  const ownButtons = Boolean(onAuthorPress || onMore || social || actions);
  const duration =
    cardio.length > 0 && workout.totalMinutes != null
      ? workout.totalMinutes
      : workout.durationMinutes;
  const testID = `${idPrefix}-${workout.id}`;

  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      disabled={!onPress}
      accessible={onPress && ownButtons ? false : undefined}
      accessibilityRole={onPress ? 'button' : undefined}
      style={({ pressed }) => [
        styles.row,
        divider && styles.divider,
        pressed && onPress ? styles.pressed : null,
      ]}
    >
      <TouchableOpacity
        testID={`${testID}-author`}
        onPress={onAuthorPress}
        disabled={!onAuthorPress}
        accessibilityRole={onAuthorPress ? 'button' : undefined}
        accessibilityLabel={onAuthorPress ? `${authorName}, open profile` : undefined}
        // Without a profile to open, the picture says nothing the byline doesn't.
        accessibilityElementsHidden={!onAuthorPress}
        importantForAccessibility={onAuthorPress ? 'auto' : 'no-hide-descendants'}
        style={styles.avatarTap}
      >
        <RankFramed peak={rankPeak} size={44} testID={`${testID}-frame`}>
          <Avatar
            uri={avatarUrl ?? null}
            initial={authorName.charAt(0).toUpperCase()}
            size={44}
            iconSize={22}
            iconColor={colors.textSecondary}
            circle
          />
        </RankFramed>
      </TouchableOpacity>

      <View style={styles.body}>
        <View style={styles.byline}>
          <Text style={styles.who} numberOfLines={1}>
            {authorName}
            <Text style={styles.when}> · {formatCardDate(timestamp)}</Text>
          </Text>
          {onMore ? (
            <TouchableOpacity
              testID={`${testID}-more`}
              onPress={onMore}
              style={styles.more}
              accessibilityRole="button"
              accessibilityLabel={`More options for ${authorName}'s workout`}
            >
              <Feather name="more-horizontal" size={18} color={colors.textMuted} />
            </TouchableOpacity>
          ) : null}
        </View>

        <Text
          testID={`${testID}-name`}
          style={styles.title}
          numberOfLines={1}
          accessibilityRole={onPress && ownButtons ? 'button' : undefined}
          accessibilityHint={onPress && ownButtons ? 'Opens the workout' : undefined}
        >
          {workout.name}
        </Text>
        {workout.muscleGroups.length > 0 ? (
          <Text style={styles.muscles} numberOfLines={1}>
            {workout.muscleGroups.map((group) => SPLIT_MUSCLE_GROUP_LABELS[group]).join(' • ')}
          </Text>
        ) : null}

        {/* Its figures as one line, not tiles: with cardio, its total time (the strength
            training and the cardio together); logged with no duration, none shown. */}
        <Text testID={`${testID}-figures`} style={styles.figures}>
          {duration != null ? (
            <Text testID={`${testID}-duration`}>
              <Text style={styles.figure}>{formatCardDuration(duration)}</Text>
              {' · '}
            </Text>
          ) : null}
          {cardioOnly ? (
            <Text testID={`${testID}-activities`}>
              <Text style={styles.figure}>{cardio.length}</Text>
              {cardio.length === 1 ? ' activity' : ' activities'}
            </Text>
          ) : (
            <>
              <Text testID={`${testID}-exercises`}>
                <Text style={styles.figure}>{workout.completedExerciseCount}</Text>
                {workout.completedExerciseCount === 1 ? ' exercise' : ' exercises'}
              </Text>
              {' · '}
              <Text testID={`${testID}-sets`}>
                <Text style={styles.figure}>{workout.completedSetCount}</Text>
                {workout.completedSetCount === 1 ? ' set' : ' sets'}
              </Text>
            </>
          )}
        </Text>

        <RecentWorkoutTopSets
          testID={`${testID}-top-sets`}
          topSets={workout.topSets}
          weightUnit={weightUnit}
        />
        {cardio.length > 0 ? (
          <View testID={`${testID}-cardio`} style={styles.cardioList}>
            {cardio.map((entry, index) => (
              <View
                key={index}
                style={styles.cardioRow}
                accessible
                accessibilityLabel={`${cardioName(entry)}: ${cardioDetails(entry)}`}
              >
                <GlyphWell icon={CARDIO_INFO[entry.activity].icon} accentColor={accent} size={24} />
                <Text style={styles.cardioLine} numberOfLines={1}>
                  <Text style={styles.cardioName}>{cardioName(entry)}</Text> ·{' '}
                  {cardioDetails(entry)}
                </Text>
              </View>
            ))}
          </View>
        ) : null}
        {social ? (
          <WorkoutSocialBar
            testID={`${testID}-social`}
            summary={social.summary}
            onToggleLike={social.onToggleLike}
            onComments={social.onComments}
            accentColor={social.accentColor}
          />
        ) : null}
        {actions}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // Room above and below each workout, and a line a shade firmer than a list's, so one person's
  // workout reads apart from the next (Harbir asked for a little more separation).
  row: {
    flexDirection: 'row',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.xl,
  },
  divider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairlineStrong,
  },
  pressed: {
    backgroundColor: colors.surfaceRaised,
  },
  avatarTap: {
    paddingTop: 2,
  },
  body: {
    flex: 1,
  },
  byline: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 22,
  },
  who: {
    ...typeScale.subhead,
    fontFamily: typeScale.buttonLabel.fontFamily,
    color: colors.textPrimary,
    flex: 1,
  },
  when: {
    fontFamily: typeScale.subhead.fontFamily,
    color: colors.textMuted,
  },
  // A bare glyph with a full 44pt target, pulled toward the edge so it lines up with the text.
  more: {
    width: minTouchTarget,
    height: minTouchTarget,
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: -11,
    marginRight: -12,
  },
  title: {
    ...typeScale.title3,
    color: colors.textPrimary,
    marginTop: 2,
  },
  muscles: {
    ...typeScale.footnote,
    color: colors.textMuted,
  },
  figures: {
    ...typeScale.subhead,
    color: colors.textSecondary,
    marginTop: spacing.xs,
  },
  figure: {
    fontFamily: typeScale.figureS.fontFamily,
    color: colors.textPrimary,
  },
  cardioList: {
    marginTop: spacing.sm,
    gap: spacing.xs,
  },
  cardioRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  cardioLine: {
    ...typeScale.footnote,
    color: colors.textSecondary,
    flex: 1,
  },
  cardioName: {
    color: colors.textPrimary,
  },
});
