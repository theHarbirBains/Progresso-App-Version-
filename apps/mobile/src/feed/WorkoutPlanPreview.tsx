import { StyleSheet, View } from 'react-native';
import { AttemptBox } from '../design/AttemptBox';
import { Text } from '../design/Text';
import { colors, spacing, typeScale } from '../design/theme';
import type { WorkoutPreview } from './useNextWorkoutPreview';

interface Props {
  preview: WorkoutPreview;
  unit: 'kg' | 'lb';
  /** The list's own; each exercise is `${testID}-${index}`, its boxes `-box-${k}`, then `-more`. */
  testID: string;
}

/**
 * A day's plan as an attempt card (Meet Day): how many exercises and sets, then each exercise with
 * a box per planned set and last time's figure faint inside (an empty box where there's none), and
 * "+N more" past the first few. Feed's hero and Start Workout's card both show it.
 */
export function WorkoutPlanPreview({ preview, unit, testID }: Props) {
  return (
    <View testID={testID} style={styles.plan}>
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
          testID={`${testID}-${index}`}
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
              <AttemptBox key={k} testID={`${testID}-${index}-box-${k}`} value={value} />
            ))}
          </View>
        </View>
      ))}
      {preview.more > 0 ? (
        <Text testID={`${testID}-more`} style={styles.more}>
          +{preview.more} more
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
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
});
