import { type ReactNode, useMemo } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { inlineFigure } from '../../design/FigureLine';
import { Skeleton } from '../../design/Skeleton';
import { Text } from '../../design/Text';
import { colors, radii, spacing, typeScale } from '../../design/theme';
import { useAllTimeStats } from '../../progress/AllTimeStatsProvider';
import { computeWeeklyVolumeKg, computeWeeklyWorkoutCounts } from '../../progress/trainingOverTime';
import { Columns } from './healthCharts';
import { HealthOpenPart } from './healthParts';

// The parts Health's overview shares between its first page and a watch's (HealthOverview,
// WearableOverview): the page's scroll, its placeholders while it's read, and Training.

/**
 * Training, Progresso's own and always here: this week's workouts over the last 4 weeks' volume.
 * Read from the all-time history already loaded for the app.
 */
export function TrainingPart({
  accent,
  wearable,
  first,
  onOpen,
}: {
  accent: string;
  wearable: boolean;
  first?: boolean;
  onOpen: () => void;
}) {
  const { allWorkouts, allSetHistory } = useAllTimeStats();
  const weeks = useMemo(() => computeWeeklyVolumeKg(allSetHistory, 4), [allSetHistory]);
  const workouts = useMemo(
    () => computeWeeklyWorkoutCounts(allWorkouts, 1)[0]?.value ?? 0,
    [allWorkouts],
  );
  const anyVolume = weeks.some((week) => week.value > 0);
  return (
    <HealthOpenPart
      testID="health-training"
      title={wearable ? 'Training & Recovery' : 'Training'}
      first={first}
      onPress={onOpen}
    >
      <Text testID="health-training-title" style={overviewStyles.line}>
        <Text style={inlineFigure}>{workouts}</Text>
        {workouts === 1 ? ' workout this week' : ' workouts this week'}
      </Text>
      {anyVolume ? (
        <Columns
          values={weeks.map((week) => week.value)}
          labels={weeks.map((week) =>
            new Date(week.weekStart).toLocaleDateString('en-US', {
              month: 'short',
              day: 'numeric',
            }),
          )}
          highlight={weeks.length - 1}
          height={44}
          color={accent}
          gap={10}
        />
      ) : (
        <Text style={overviewStyles.note}>Your weekly volume shows here once you’ve trained.</Text>
      )}
    </HealthOpenPart>
  );
}

/** Placeholders shaped like the page, shimmering while it's read. */
export function Loading({ testID }: { testID: string }) {
  return (
    <View
      testID={testID}
      style={styles.loading}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel="Reading your health data"
    >
      <Skeleton width={140} height={36} radius={radii.sm} />
      <Skeleton width={200} height={14} radius={radii.sm} />
      <Skeleton height={8} radius={radii.pill} />
      <View style={styles.loadingRows}>
        <Skeleton width={120} height={20} radius={radii.sm} />
        <Skeleton height={44} radius={radii.sm} />
        <Skeleton height={44} radius={radii.sm} />
      </View>
    </View>
  );
}

export function Page({ children }: { children: ReactNode }) {
  return (
    <ScrollView
      testID="health-overview"
      keyboardDismissMode="on-drag"
      style={styles.fill}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      {children}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
  },
  // The screen's one left edge, as Progress's other tabs have (useSectionScroll's gutter).
  content: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xl,
  },
  loading: {
    gap: spacing.sm,
    paddingVertical: spacing.sm,
  },
  loadingRows: {
    gap: spacing.sm,
    marginTop: spacing.xl,
  },
});

/** Styles the overview's two screens share. */
export const overviewStyles = StyleSheet.create({
  failed: {
    marginBottom: spacing.lg,
  },
  footRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 44,
    paddingBottom: spacing.sm,
  },
  footText: {
    ...typeScale.footnote,
    color: colors.textSecondary,
    flex: 1,
  },
  line: {
    ...typeScale.subhead,
    color: colors.textSecondary,
  },
  note: {
    ...typeScale.footnote,
    color: colors.textMuted,
  },
  pressed: {
    backgroundColor: colors.surfaceRaised,
  },
});
