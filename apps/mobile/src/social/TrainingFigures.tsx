import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Part } from '../design/Part';
import { StatStrip } from '../design/StatStrip';
import { Text } from '../design/Text';
import { colors, spacing, typeScale } from '../design/theme';
import { MUSCLE_GROUP_LABELS, type MuscleGroup } from '../exercises/muscleGroups';
import type { ProfileTraining } from '../lib/api';
import { fromKg } from '../lib/units';
import { formatTotalTime } from '../workouts/workoutMonthSummary';

function formatCount(n: number): string {
  return Math.round(n).toLocaleString();
}

/**
 * The workout parts of a profile's Stats tab (Meet Day, section 7): This Week, All Time and Most
 * Trained Muscle Groups, each a Part on a hairline with its figures as a mono strip -- the same on
 * your own (ProfileScreen) and a friend's (PersonProfilePage), so a friend sees what you do.
 * `idPrefix` names each figure ("profile" on yours); `notice` goes above them.
 */
export function TrainingFigures({
  testID,
  idPrefix,
  figures,
  weightUnit,
  isSelf,
  notice,
}: {
  testID: string;
  idPrefix: string;
  figures: ProfileTraining;
  weightUnit: 'kg' | 'lb';
  isSelf: boolean;
  notice?: ReactNode;
}) {
  return (
    <View testID={testID} style={styles.parts}>
      {notice}
      <Part title="This Week">
        <StatStrip
          figures={[
            {
              testID: `${idPrefix}-this-week-workouts`,
              value: formatCount(figures.thisWeek.workouts),
              label: 'Workouts',
            },
            {
              testID: `${idPrefix}-this-week-sets`,
              value: formatCount(figures.thisWeek.sets),
              label: 'Sets',
            },
            {
              testID: `${idPrefix}-this-week-volume`,
              value: formatCount(fromKg(figures.thisWeek.volumeKg, weightUnit)),
              label: `Volume (${weightUnit})`,
            },
          ]}
        />
      </Part>
      <Part title="All Time">
        <StatStrip
          figures={[
            {
              testID: `${idPrefix}-stat-tile-sets`,
              value: formatCount(figures.totalSets),
              label: 'Total Sets',
            },
            {
              testID: `${idPrefix}-stat-tile-time`,
              value: formatTotalTime(figures.totalMinutes),
              label: 'Training Time',
            },
          ]}
        />
      </Part>
      <Part title="Most Trained Muscle Groups">
        {figures.muscleGroups.length === 0 ? (
          <Text style={styles.emptyText}>
            {isSelf ? 'Your' : 'Their'} most-trained muscle groups will appear here.
          </Text>
        ) : (
          <View>
            {figures.muscleGroups.map((mg, index) => (
              <View
                key={mg.group}
                testID={`${idPrefix}-muscle-group-${mg.group}`}
                style={[styles.muscleGroupRow, index > 0 && styles.divider]}
              >
                <Text style={styles.muscleGroupLabel}>
                  {MUSCLE_GROUP_LABELS[mg.group as MuscleGroup] ?? mg.group}
                </Text>
                <Text style={styles.muscleGroupCount}>
                  {mg.sets} {mg.sets === 1 ? 'set' : 'sets'}
                </Text>
              </View>
            ))}
          </View>
        )}
      </Part>
    </View>
  );
}

const styles = StyleSheet.create({
  parts: {
    gap: spacing.xl,
  },
  emptyText: {
    ...typeScale.subhead,
    color: colors.textMuted,
  },
  muscleGroupRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    minHeight: 44,
  },
  divider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairlineStrong,
  },
  muscleGroupLabel: {
    ...typeScale.subhead,
    color: colors.textPrimary,
  },
  muscleGroupCount: {
    ...typeScale.figureS,
    color: colors.textSecondary,
  },
});
