import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { StatStrip } from '../../design/StatStrip';
import { Text } from '../../design/Text';
import { colors, spacing, typeScale } from '../../design/theme';
import { addDays, dayKey } from '../../lib/dayKey';
import { fromKg } from '../../lib/units';
import { useAllTimeStats } from '../../progress/AllTimeStatsProvider';
import {
  computeWeeklySetCounts,
  computeWeeklyVolumeKg,
  computeWeeklyWorkoutCounts,
} from '../../progress/trainingOverTime';
import { useProgressTheme } from '../../progress/useProgressTheme';
import { averageBetween, metricInfo } from '../data/healthSummary';
import { hasWearable, hoursMinutes } from '../preview/healthCatalog';
import { Columns } from '../preview/healthCharts';
import { HealthNote, HealthPart } from '../preview/healthParts';
import { type PageProps, pageStyles } from './pageParts';

// Training & Recovery (Health's deeper pages): this week's training, then the last 4 weeks of
// it beside a watch's or ring's sleep and HRV.

const TRAINING_WEEKS = 4;

export function TrainingPage({ setup, summary, accent }: PageProps) {
  const { allWorkouts, allSetHistory } = useAllTimeStats();
  const { weightUnit } = useProgressTheme();
  const wearable = setup !== null && hasWearable(setup) && summary !== null;
  const weeks = useMemo(() => {
    const volume = computeWeeklyVolumeKg(allSetHistory, TRAINING_WEEKS);
    const workouts = computeWeeklyWorkoutCounts(allWorkouts, TRAINING_WEEKS);
    const sets = computeWeeklySetCounts(allSetHistory, TRAINING_WEEKS);
    return volume.map((week, i) => {
      const start = new Date(week.weekStart);
      const from = dayKey(start);
      const to = dayKey(addDays(start, 6));
      return {
        label: start.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
        volume: fromKg(week.value, weightUnit),
        workouts: workouts[i]?.value ?? 0,
        sets: sets[i]?.value ?? 0,
        sleep: summary ? averageBetween(summary, 'sleep_asleep_s', from, to) : null,
        hrv: summary ? averageBetween(summary, metricInfo('hrv', summary).stored, from, to) : null,
      };
    });
  }, [allSetHistory, allWorkouts, summary, weightUnit]);
  const latest = weeks[weeks.length - 1]!;
  const volumeText = (v: number) =>
    v >= 1000 ? `${(v / 1000).toFixed(1)}k ${weightUnit}` : `${Math.round(v)} ${weightUnit}`;
  const rows: { label: string; values: (number | null)[]; latest: string }[] = [
    { label: 'Volume', values: weeks.map((w) => w.volume), latest: volumeText(latest.volume) },
    { label: 'Workouts', values: weeks.map((w) => w.workouts), latest: `${latest.workouts}` },
  ];
  if (wearable && weeks.some((w) => w.sleep !== null)) {
    rows.push({
      label: 'Sleep',
      values: weeks.map((w) => (w.sleep !== null ? w.sleep / 3600 : null)),
      latest: latest.sleep !== null ? hoursMinutes(latest.sleep) : '—',
    });
  }
  if (wearable && weeks.some((w) => w.hrv !== null)) {
    rows.push({
      label: 'HRV',
      values: weeks.map((w) => w.hrv),
      latest: latest.hrv !== null ? `${Math.round(latest.hrv)} ms` : '—',
    });
  }
  return (
    <>
      <HealthPart first title="This week">
        <StatStrip
          figures={[
            { value: `${latest.workouts}`, label: 'Workouts' },
            { value: volumeText(latest.volume), label: 'Volume' },
            { value: `${latest.sets}`, label: 'Sets' },
          ]}
        />
      </HealthPart>

      <HealthPart title="Last 4 weeks" testID="health-training-weeks">
        <View style={styles.weekHeader}>
          <View style={styles.weekLabelCol} />
          {weeks.map((week) => (
            <Text key={week.label} style={styles.weekHeaderText}>
              {week.label}
            </Text>
          ))}
          <View style={styles.weekLatestCol} />
        </View>
        {rows.map((row) => (
          <View key={row.label} testID={`health-training-${row.label}`} style={styles.weekRow}>
            <Text style={styles.weekLabel}>{row.label}</Text>
            <View style={pageStyles.flex}>
              <Columns
                values={row.values}
                highlight={row.values.length - 1}
                height={30}
                color={accent}
                gap={10}
              />
            </View>
            <Text style={styles.weekLatest}>{row.latest}</Text>
          </View>
        ))}
        <HealthNote>
          {rows.length > 2
            ? 'Training from Progresso, sleep and HRV from your watch or ring, week by week from Monday.'
            : 'Your training, week by week from Monday, from Progresso.'}
        </HealthNote>
      </HealthPart>
    </>
  );
}

const styles = StyleSheet.create({
  weekHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  weekHeaderText: {
    ...typeScale.footnote,
    color: colors.textMuted,
    flex: 1,
    textAlign: 'center',
  },
  weekLabelCol: {
    width: 64,
  },
  weekLatestCol: {
    width: 60,
  },
  weekRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.sm,
  },
  weekLabel: {
    ...typeScale.subhead,
    color: colors.textSecondary,
    width: 64,
  },
  weekLatest: {
    ...typeScale.figureS,
    color: colors.textPrimary,
    width: 60,
    textAlign: 'right',
  },
});
