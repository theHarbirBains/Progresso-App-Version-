import { StyleSheet, View } from 'react-native';
import { AttemptBox } from '../design/AttemptBox';
import { PrimaryButton } from '../design/Button';
import { Card } from '../design/Card';
import { Glow } from '../design/Glow';
import { SnowCap } from '../design/HolidayDecorations';
import { Lights } from '../design/Lights';
import { Text } from '../design/Text';
import { colors, spacing, typeScale } from '../design/theme';
import { useAppTheme } from '../theme/appThemeContext';
import type { WorkoutPreview } from './useNextWorkoutPreview';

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
  const { decorating, accent } = useAppTheme();
  return (
    <Card hero testID={testID} onPress={onPress} accessibilityLabel={accessibilityLabel}>
      {/* Through the holidays, snow lying along its top (opt-in). */}
      {decorating ? <SnowCap testID={`${testID}-snow`} /> : null}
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
        <View testID={`${testID}-plan`} style={styles.plan}>
          <View style={styles.planHead}>
            <Text style={styles.planHeadText}>
              <Text style={styles.figure}>{preview.exercises}</Text>
              {preview.exercises === 1 ? ' exercise · ' : ' exercises · '}
              <Text style={styles.figure}>{preview.sets}</Text>
              {preview.sets === 1 ? ' set' : ' sets'}
            </Text>
            <Text style={styles.planHeadText}>Last time, {unit}</Text>
          </View>
          {preview.rows.map((row, index) => (
            <View
              key={row.id}
              testID={`${testID}-plan-${index}`}
              style={[styles.planRow, index > 0 && styles.planDivider]}
            >
              <View style={styles.planName}>
                <Text style={styles.exercise} numberOfLines={1}>
                  {row.name}
                </Text>
                <Text style={styles.planSets}>
                  <Text style={styles.figure}>{row.sets}</Text>
                  {row.sets === 1 ? ' set' : ' sets'}
                </Text>
              </View>
              <View style={styles.boxes}>
                {row.boxes.map((value, k) => (
                  <AttemptBox key={k} testID={`${testID}-plan-${index}-box-${k}`} value={value} />
                ))}
              </View>
            </View>
          ))}
          {preview.more > 0 ? (
            <Text testID={`${testID}-plan-more`} style={styles.more}>
              +{preview.more} more
            </Text>
          ) : null}
        </View>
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
  plan: {
    marginTop: spacing.md,
  },
  planHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingBottom: spacing.xs + 2,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.hairline,
  },
  planHeadText: {
    ...typeScale.footnote,
    color: colors.textMuted,
  },
  figure: {
    fontFamily: typeScale.figureS.fontFamily,
  },
  planRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 44,
    paddingVertical: spacing.xs,
  },
  planDivider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairline,
  },
  planName: {
    flex: 1,
  },
  exercise: {
    ...typeScale.headline,
    color: colors.textPrimary,
  },
  planSets: {
    ...typeScale.footnote,
    color: colors.textMuted,
  },
  boxes: {
    flexDirection: 'row',
    gap: 5,
  },
  more: {
    ...typeScale.footnote,
    color: colors.textMuted,
    marginTop: spacing.xs,
  },
  action: {
    marginTop: spacing.md,
  },
});
