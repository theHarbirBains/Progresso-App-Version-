import type { Feather } from '@expo/vector-icons';
import { View } from 'react-native';
import { AchievementEmblem } from '../achievements/AchievementEmblem';
import { TextButton } from '../design/Button';
import { CascadeIn } from '../design/CascadeIn';
import { EmptyState } from '../design/EmptyState';
import { Part } from '../design/Part';
import { Text } from '../design/Text';
import type { EarnedAchievement } from '../lib/api';
import { formatCardDate } from '../workouts/workoutFormat';
import { personProfileStyles as styles } from './personProfileStyles';

/**
 * A profile's Achievements tab (PersonProfilePage): only what they've earned -- never what's still
 * ahead -- the emblems cascading in the first time the list shows. `onSeeAll` (your own) adds See
 * All Your Achievements.
 */
export function ProfileAchievements({
  achievements,
  isSelf,
  accent,
  onSeeAll,
}: {
  achievements: EarnedAchievement[];
  isSelf: boolean;
  accent: string;
  onSeeAll?: () => void;
}) {
  const seeAll = onSeeAll ? (
    <TextButton
      testID="profile-all-achievements"
      label="See All Your Achievements"
      onPress={onSeeAll}
    />
  ) : null;
  if (achievements.length === 0) {
    return (
      <>
        <EmptyState
          testID="person-profile-no-achievements"
          title="No achievements yet"
          description={
            isSelf
              ? 'Finish a workout to earn your first.'
              : 'Their achievements show here as they earn them.'
          }
        />
        {seeAll}
      </>
    );
  }
  return (
    <Part testID="person-profile-achievements" title="Achievements" first>
      <Text testID="person-profile-achievement-count" style={styles.ranksEarned}>
        <Text style={styles.countFigure}>{achievements.length}</Text> earned
      </Text>
      {/* Emblems cascade in (Harbir's pick), the first time the list shows. */}
      <View>
        {achievements.map((achievement, index) => (
          <CascadeIn key={achievement.id} index={index}>
            <EarnedRow achievement={achievement} index={index} accent={accent} />
          </CascadeIn>
        ))}
      </View>
      {seeAll}
    </Part>
  );
}

/** One achievement earned: its emblem at its level, what it is, when, and its AP. */
function EarnedRow({
  achievement,
  index,
  accent,
}: {
  achievement: EarnedAchievement;
  index: number;
  accent: string;
}) {
  const levelled = achievement.kind === 'levels';
  const step = levelled ? `Level ${achievement.level} of ${achievement.levels}` : 'Unlocked';
  return (
    <View
      testID={`person-profile-achievement-${achievement.id}`}
      style={[styles.achievement, index > 0 && styles.liftDivider]}
      accessible
      accessibilityLabel={`${achievement.title}, ${step}, ${achievement.ap} AP. ${achievement.description}. Last on ${formatCardDate(achievement.lastAwardedAt)}`}
    >
      <AchievementEmblem
        icon={achievement.icon as keyof typeof Feather.glyphMap}
        level={achievement.level}
        levels={achievement.levels}
        accentColor={accent}
        size={40}
      />
      <View style={styles.liftText}>
        <Text style={styles.liftName} numberOfLines={1}>
          {achievement.title}
        </Text>
        <Text style={styles.liftMachine} numberOfLines={2}>
          {achievement.description}
        </Text>
        <Text style={styles.achievementWhen}>
          {step} · {formatCardDate(achievement.lastAwardedAt)}
        </Text>
      </View>
      <Text style={styles.achievementAp}>+{achievement.ap.toLocaleString('en-US')}</Text>
    </View>
  );
}
