import { View } from 'react-native';
import { Text } from '../design/Text';
import { liveWorkoutStyles as styles } from '../screens/liveWorkoutStyles';
import type { AllTimeBest } from './progression';
import { formatSetValues } from './setValues';
import { Press } from '../design/Press';

/**
 * What to aim for on a live exercise's card, on one line (Harbir's pick, 2026-12-05): the rep
 * range ("8–12 reps"), the PR -- in the accent once today's beats it -- and History on the right,
 * where every time it was done is. Nothing where there's none of them.
 */
export function ExerciseTargetLine({
  rangeText,
  allTimeBest,
  weightUnit,
  onViewHistory,
  accentColor,
  testID,
}: {
  rangeText: string | null;
  allTimeBest: AllTimeBest | null;
  weightUnit: 'kg' | 'lb';
  /** Opens its History; absent where there's none to show. */
  onViewHistory?: () => void;
  accentColor: string;
  /** The card's: its parts are `<testID>-target`, `-target-range`, `-best` and `-view-history`. */
  testID?: string;
}) {
  if (!rangeText && !allTimeBest && !onViewHistory) return null;
  const id = (suffix: string) => (testID ? `${testID}-${suffix}` : undefined);
  const reps = rangeText === '1' ? 'rep' : 'reps';
  const best = allTimeBest ? formatSetValues(allTimeBest, weightUnit) : null;
  return (
    <View testID={id('target')} style={styles.targetLine}>
      <View style={styles.targets}>
        {rangeText ? (
          <View
            testID={id('target-range')}
            style={styles.target}
            accessible
            accessibilityLabel={`Aim for ${rangeText} ${reps}`}
          >
            <Text style={styles.targetValue}>{rangeText}</Text>
            <Text style={styles.targetLabel}>{reps}</Text>
          </View>
        ) : null}
        {rangeText && allTimeBest ? (
          <Text style={styles.targetLabel} importantForAccessibility="no">
            ·
          </Text>
        ) : null}
        {allTimeBest ? (
          <View
            testID={id('best')}
            style={styles.target}
            accessible
            accessibilityLabel={`PR: ${best}${allTimeBest.achievedAt ? '' : ', set today'}`}
          >
            <Text style={styles.targetLabel}>PR</Text>
            <Text
              style={[styles.targetValue, allTimeBest.achievedAt ? null : { color: accentColor }]}
            >
              {best}
            </Text>
          </View>
        ) : null}
      </View>
      {onViewHistory ? (
        <Press
          testID={id('view-history')}
          onPress={onViewHistory}
          accessibilityRole="button"
          accessibilityLabel="History"
          accessibilityHint="Every time you've done it"
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 0 }}
        >
          <Text style={[styles.historyText, { color: accentColor }]}>History</Text>
        </Press>
      ) : null}
    </View>
  );
}
