import { StyleSheet, View } from 'react-native';
import { inlineFigure } from '../../design/FigureLine';
import { StatStrip } from '../../design/StatStrip';
import { Text } from '../../design/Text';
import { colors, spacing, typeScale } from '../../design/theme';
import { useAllTimeStats } from '../../progress/AllTimeStatsProvider';
import { computeWeeklyWorkoutCounts } from '../../progress/trainingOverTime';
import {
  averageBetween,
  hasData,
  type HealthSummary,
  metricInfo,
  readingFor,
} from '../data/healthSummary';
import { recoveryLine, SIGNAL_KEYS } from '../data/recovery';
import { hasWearable, type MetricKey, METRICS, metricsFor } from '../preview/healthCatalog';
import { HealthNote, HealthPart, MetricRow, SourceTag } from '../preview/healthParts';
import { Needs, type PageProps, pageStyles } from './pageParts';

// Recovery (Health's deeper pages): this week's signals against last week's, then each signal
// against its usual, Oura's own readiness where a ring gives one, and the week's training.

/** The last 7 days and the 7 before them, as keys: [from, to] each. */
function lastTwoWeeks(summary: HealthSummary): {
  these: [string, string];
  before: [string, string];
} {
  const days = summary.days;
  const last = days.length - 1;
  return {
    these: [days[Math.max(0, last - 6)]!, days[last]!],
    before: [days[Math.max(0, last - 13)]!, days[Math.max(0, last - 7)]!],
  };
}

/** A metric's last 7 days against the 7 before: "+4 ms", "Same", or null with too little. */
export function weekChange(summary: HealthSummary, key: MetricKey): string | null {
  const info = metricInfo(key, summary);
  const { these, before } = lastTwoWeeks(summary);
  const now = averageBetween(summary, info.stored, these[0], these[1]);
  const then = averageBetween(summary, info.stored, before[0], before[1]);
  if (now === null || then === null) return null;
  const difference = now - then;
  return info.format(Math.abs(difference)) === info.format(0)
    ? 'Same'
    : info.formatChange(difference);
}

export function RecoveryPage({ setup, summary, open }: PageProps) {
  const { allWorkouts } = useAllTimeStats();
  if (!setup || !hasWearable(setup) || !summary) {
    return (
      <Needs
        testID="health-recovery-none"
        title="Recovery signals come from a watch or ring"
        label="Set Up a Device"
        onPress={() => open('setup')}
      />
    );
  }
  const last = summary.days.length - 1;
  const available = new Set(metricsFor(setup));
  const keys = SIGNAL_KEYS.filter(
    (key) => available.has(key) && hasData(summary, metricInfo(key, summary).stored),
  );
  // Oura's own score, where a ring gives one: shown as Oura's, above the signals, never compared.
  const readiness =
    available.has('readiness') && hasData(summary, METRICS.readiness.stored)
      ? readingFor('readiness', summary, last)
      : null;
  const heroKeys = (['hrv', 'restingHr', 'sleep'] as MetricKey[]).filter((key) =>
    keys.includes(key),
  );
  const workouts = computeWeeklyWorkoutCounts(allWorkouts, 1)[0]?.value ?? 0;
  const readings = keys.map((key) => readingFor(key, summary, last));
  const recovery = recoveryLine(readings);
  return (
    <>
      {heroKeys.length > 0 ? (
        <HealthPart first title="This week against last" testID="health-recovery-signals">
          <StatStrip
            figures={heroKeys.map((key) => ({
              value: weekChange(summary, key) ?? '—',
              label: metricInfo(key, summary).short,
              testID: `health-recovery-week-${key}`,
            }))}
          />
          <HealthNote>
            The signals behind recovery, the last 7 days against the 7 before. No score: Progresso
            doesn’t make one of its own.
          </HealthNote>
        </HealthPart>
      ) : null}

      <HealthPart first={heroKeys.length === 0} title="Signals">
        {recovery ? (
          <View style={styles.recovery}>
            <Text testID="health-recovery-line" style={pageStyles.lineBright}>
              {recovery.line}
            </Text>
            {recovery.note ? <HealthNote>{recovery.note}</HealthNote> : null}
          </View>
        ) : null}
        <View>
          {readiness ? (
            <MetricRow
              testID="health-recovery-readiness"
              reading={readiness}
              divider={false}
              onPress={() => open('metric', 'readiness')}
            />
          ) : null}
          {keys.map((key, i) => (
            <MetricRow
              key={key}
              testID={`health-recovery-${key}`}
              reading={readings[i]!}
              divider={i > 0 || readiness !== null}
              onPress={() => open('metric', key)}
            />
          ))}
          <View
            style={[
              styles.trainingRow,
              (keys.length > 0 || readiness !== null) && pageStyles.divider,
            ]}
          >
            <View style={pageStyles.flex}>
              <Text style={pageStyles.rowName}>Training this week</Text>
              <SourceTag label="Progresso" />
            </View>
            <Text testID="health-recovery-workouts" style={styles.rowWords}>
              <Text style={styles.rowFigure}>{workouts}</Text>
              {workouts === 1 ? ' workout' : ' workouts'}
            </Text>
          </View>
        </View>
      </HealthPart>
    </>
  );
}

const styles = StyleSheet.create({
  recovery: {
    gap: 2,
  },
  trainingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 56,
  },
  rowWords: {
    ...typeScale.subhead,
    color: colors.textSecondary,
  },
  rowFigure: {
    ...inlineFigure,
    ...typeScale.figureM,
  },
});
