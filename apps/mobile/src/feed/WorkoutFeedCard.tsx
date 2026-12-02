import type { ReactNode } from 'react';
import { TouchableOpacity, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { Avatar } from '../design/Avatar';
import { Card } from '../design/Card';
import { StatBlock } from '../design/StatBlock';
import { Text } from '../design/Text';
import { colors, minTouchTarget, spacing } from '../design/theme';
import { GlyphWell } from '../design/GlyphWell';
import { CARDIO_INFO, cardioDetails, cardioName } from '../cardio/cardioActivities';
import { useAppTheme } from '../theme/appThemeContext';
import type { EnrichedWorkoutSummary } from '../workouts/workoutHistoryEnrichment';
import { SPLIT_MUSCLE_GROUP_LABELS } from '../workouts/splitMuscleGroups';
import { formatCardDate, formatCardDuration } from '../workouts/workoutFormat';
import { feedStyles as styles } from '../screens/feedStyles';
import type { SocialSummary } from '../lib/socialApi';
import { WorkoutSocialBar } from '../social/WorkoutSocialBar';
import { RecentWorkoutTopSets } from './RecentWorkoutTopSets';

/** The fields a workout card shows; Feed and the trainer view both supply these. */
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
  /** Prefixes every test id, so each place the card shows keeps its own: e.g. "feed-item-workout". */
  idPrefix: string;
  workout: WorkoutCardData;
  authorName: string;
  avatarUrl?: string | null;
  /** The date shown in the byline. Feed shows the workout's own date. */
  timestamp: string;
  weightUnit: 'kg' | 'lb';
  onPress?: () => void;
  /** Shows a "more" glyph in the byline -- a friend's workout, to report it or block them. */
  onMore?: () => void;
  /** The byline (avatar and name) opens its person's profile. */
  onAuthorPress?: () => void;
  /** Likes and comments under the card (social/WorkoutSocialBar): absent, no bar. */
  social?: {
    summary: SocialSummary;
    onToggleLike: () => void;
    onComments: () => void;
    accentColor: string;
  };
  /** Extra actions shown under the card, e.g. a trainer's Edit and Delete. Feed passes none. */
  actions?: ReactNode;
}

/**
 * One finished workout as a Feed card: a byline (avatar, name, date), the workout's
 * name and muscles, a Duration / Exercises / Sets strip, and the swipeable Top Sets
 * carousel. The Feed and a trainer's view of a client both use this, so they match.
 */
export function WorkoutFeedCard({
  idPrefix,
  workout,
  authorName,
  avatarUrl,
  timestamp,
  weightUnit,
  onPress,
  onMore,
  onAuthorPress,
  social,
  actions,
}: Props) {
  const cardio = workout.cardio ?? [];
  const cardioOnly = cardio.length > 0 && workout.completedSetCount === 0;
  const accent = useAppTheme().accent.accent;
  // The author, More, like and comment are buttons of their own, so the card isn't one accessible
  // element folding them in: VoiceOver reaches each, and the workout's name opens it.
  const ownButtons = Boolean(onAuthorPress || onMore || social || actions);
  return (
    <Card
      testID={`${idPrefix}-${workout.id}`}
      onPress={onPress}
      accessible={onPress && ownButtons ? false : undefined}
    >
      <View style={styles.metaRow}>
        <TouchableOpacity
          testID={`${idPrefix}-${workout.id}-author`}
          style={styles.authorTap}
          onPress={onAuthorPress}
          disabled={!onAuthorPress}
          accessibilityRole={onAuthorPress ? 'button' : undefined}
          accessibilityLabel={onAuthorPress ? `${authorName}, open profile` : undefined}
        >
          <View style={styles.avatarWrap}>
            <Avatar
              uri={avatarUrl ?? null}
              initial={authorName.charAt(0).toUpperCase()}
              size={44}
              iconSize={20}
              iconColor={colors.textSecondary}
              initialStyle={styles.avatarInitial}
            />
          </View>
          <View style={styles.metaBody}>
            <Text style={styles.metaName} numberOfLines={1}>
              {authorName}
            </Text>
            <View style={styles.metaSubRow}>
              <Feather name="activity" size={11} color={colors.textMuted} />
              <Text style={styles.metaTimestamp}>{formatCardDate(timestamp)}</Text>
            </View>
          </View>
        </TouchableOpacity>
        {onMore ? (
          <TouchableOpacity
            testID={`${idPrefix}-${workout.id}-more`}
            onPress={onMore}
            style={moreStyle}
            accessibilityRole="button"
            accessibilityLabel={`More options for ${authorName}'s workout`}
          >
            <Feather name="more-horizontal" size={18} color={colors.textMuted} />
          </TouchableOpacity>
        ) : null}
      </View>

      <Text
        testID={`${idPrefix}-${workout.id}-name`}
        style={styles.itemTitle}
        numberOfLines={1}
        accessibilityRole={onPress && ownButtons ? 'button' : undefined}
        accessibilityHint={onPress && ownButtons ? 'Opens the workout' : undefined}
      >
        {workout.name}
      </Text>
      {workout.muscleGroups.length > 0 ? (
        <Text style={styles.itemSubtitle} numberOfLines={1}>
          {workout.muscleGroups.map((group) => SPLIT_MUSCLE_GROUP_LABELS[group]).join(' • ')}
        </Text>
      ) : null}

      <View style={styles.statRow}>
        {/* With cardio, its total time: the strength training and the cardio together. Logged
            with no duration (Log Past Workout's is optional): none shown. */}
        {cardio.length > 0 && workout.totalMinutes != null ? (
          <StatBlock
            testID={`${idPrefix}-${workout.id}-duration`}
            value={formatCardDuration(workout.totalMinutes)}
            label="Duration"
          />
        ) : workout.durationMinutes !== null ? (
          <StatBlock
            testID={`${idPrefix}-${workout.id}-duration`}
            value={formatCardDuration(workout.durationMinutes)}
            label="Duration"
          />
        ) : null}
        {/* Cardio alone has no exercises or sets to count: how many activities instead. */}
        {cardioOnly ? (
          <StatBlock
            testID={`${idPrefix}-${workout.id}-activities`}
            value={String(cardio.length)}
            label={cardio.length === 1 ? 'Activity' : 'Activities'}
          />
        ) : (
          <>
            <StatBlock
              testID={`${idPrefix}-${workout.id}-exercises`}
              value={String(workout.completedExerciseCount)}
              label={workout.completedExerciseCount === 1 ? 'Exercise' : 'Exercises'}
            />
            <StatBlock
              testID={`${idPrefix}-${workout.id}-sets`}
              value={String(workout.completedSetCount)}
              label="Sets"
            />
          </>
        )}
      </View>
      <RecentWorkoutTopSets
        testID={`${idPrefix}-${workout.id}-top-sets`}
        topSets={workout.topSets}
        weightUnit={weightUnit}
      />
      {cardio.length > 0 ? (
        <View testID={`${idPrefix}-${workout.id}-cardio`} style={cardioListStyle}>
          {cardio.map((entry, index) => (
            <View
              key={index}
              style={cardioRowStyle}
              accessible
              accessibilityLabel={`${cardioName(entry)}: ${cardioDetails(entry)}`}
            >
              <GlyphWell icon={CARDIO_INFO[entry.activity].icon} accentColor={accent} size={24} />
              <Text style={styles.itemSubtitle} numberOfLines={1}>
                <Text style={cardioNameStyle}>{cardioName(entry)}</Text> · {cardioDetails(entry)}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
      {social ? (
        <WorkoutSocialBar
          testID={`${idPrefix}-${workout.id}-social`}
          summary={social.summary}
          onToggleLike={social.onToggleLike}
          onComments={social.onComments}
          accentColor={social.accentColor}
        />
      ) : null}
      {actions}
    </Card>
  );
}

// The cardio lines under the top sets: a little room above, each its activity's glyph in a small
// accent well beside its name (in the primary colour) and figures.
const cardioListStyle = { marginTop: spacing.sm, gap: spacing.xs } as const;
const cardioRowStyle = { flexDirection: 'row', alignItems: 'center', gap: spacing.sm } as const;
const cardioNameStyle = { color: colors.textPrimary } as const;

// A bare glyph with a full 44pt target, like the live workout's reorder/remove glyphs. Pulled
// toward the card's edge so the glyph lines up with its content.
const moreStyle = {
  width: minTouchTarget,
  height: minTouchTarget,
  alignItems: 'center',
  justifyContent: 'center',
  marginRight: -12,
} as const;
