import { StyleSheet, View } from 'react-native';
import { PrimaryButton } from '../design/Button';
import { Card } from '../design/Card';
import { Glow } from '../design/Glow';
import { Lights } from '../design/Lights';
import { Text } from '../design/Text';
import { colors, spacing, typeScale } from '../design/theme';
import { useAppTheme } from '../theme/appThemeContext';
import type { WorkoutPreview } from './useNextWorkoutPreview';
import { WorkoutPlanPreview } from './WorkoutPlanPreview';

interface Props {
  testID: string;
  title: string;
  /** Beside the title: the day up next (its lights not yet lit), or a workout under way. */
  status?: 'next' | 'live' | null;
  /** One line under the title: its muscles, what came before, when it started. */
  detail?: string | null;
  /** The next day's plan, each exercise with last time's sets in its attempt boxes. */
  preview?: WorkoutPreview | null;
  unit?: 'kg' | 'lb';
  /** The button's label: "Start Workout", "Resume Workout". */
  actionLabel: string;
  onPress: () => void;
  accessibilityLabel: string;
}

/**
 * Feed's one hero (Meet Day): the raised card a screen may have. The next workout -- its name,
 * the day up next with its lights not yet lit, and its plan as an attempt card: each exercise with
 * a box per planned set and last time's figure faint inside -- or, while one is going, that one
 * to resume. The whole card is the one tap target; its button is shown for the eye, its own
 * touches off.
 */
export function FeedHeroCard({
  testID,
  title,
  status,
  detail,
  preview,
  unit = 'kg',
  actionLabel,
  onPress,
  accessibilityLabel,
}: Props) {
  const { accent } = useAppTheme();
  return (
    <Card hero testID={testID} onPress={onPress} accessibilityLabel={accessibilityLabel}>
      <View style={styles.head}>
        <Text style={styles.title} numberOfLines={2}>
          {title}
        </Text>
        {status === 'next' ? (
          <View testID={`${testID}-up-next`} style={styles.status}>
            <Text style={styles.statusText}>Up next</Text>
            <Lights done={false} accessibilityLabel="Not started" />
          </View>
        ) : status === 'live' ? (
          <Text testID={`${testID}-live`} style={[styles.statusText, { color: accent.accent }]}>
            In progress
          </Text>
        ) : null}
      </View>
      {detail ? <Text style={styles.detail}>{detail}</Text> : null}

      {preview ? (
        <WorkoutPlanPreview testID={`${testID}-plan`} preview={preview} unit={unit} />
      ) : null}

      <View
        style={styles.action}
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        {/* The one action on Feed, breathing a faint amber glow (off under Reduce Motion). */}
        <Glow testID={`${testID}-glow`} color={accent.accent}>
          <PrimaryButton label={actionLabel} onPress={() => undefined} />
        </Glow>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  title: {
    ...typeScale.title1,
    color: colors.textPrimary,
    flexShrink: 1,
  },
  status: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  statusText: {
    ...typeScale.footnote,
    color: colors.textSecondary,
  },
  detail: {
    ...typeScale.subhead,
    color: colors.textSecondary,
    marginTop: 2,
  },
  action: {
    marginTop: spacing.md,
  },
});
