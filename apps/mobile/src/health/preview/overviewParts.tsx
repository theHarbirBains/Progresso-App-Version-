import { type ReactNode, useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, ScrollView, StyleSheet, View } from 'react-native';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import { Skeleton } from '../../design/Skeleton';
import { StatTiles } from '../../design/StatTiles';
import { colors, radii, spacing, typeScale } from '../../design/theme';
import { fromKg } from '../../lib/units';
import { useReduceMotionPreference } from '../../navigation/navigationTransitions';
import { useAllTimeStats } from '../../progress/AllTimeStatsProvider';
import { computeWeeklyVolumeKg, computeWeeklyWorkoutCounts } from '../../progress/trainingOverTime';
import { useProgressTheme } from '../../progress/useProgressTheme';
import { useAppTheme } from '../../theme/appThemeContext';

// The parts Health's overview shares between its first page and a watch's (HealthOverview,
// WearableOverview): the page's scroll and its arrival, its placeholders while it's read, and
// Training.

/**
 * Training, Progresso's own and always here: this week's workouts and weight lifted as two
 * widgets, each against last week (Harbir's ask, 2026-12-05: no bar charts). Read from the
 * all-time history already loaded for the app; either opens Training & Recovery.
 */
export function TrainingPart({
  wearable,
  first = false,
  onOpen,
  firstIndex = 0,
}: {
  accent?: string;
  wearable: boolean;
  /** The page's first part: no room above it. */
  first?: boolean;
  onOpen: () => void;
  /** Where its widgets come in the page's arrival. */
  firstIndex?: number;
}) {
  const { allWorkouts, allSetHistory } = useAllTimeStats();
  const { weightUnit } = useProgressTheme();
  // Last week's, then this week's.
  const volume = useMemo(() => computeWeeklyVolumeKg(allSetHistory, 2), [allSetHistory]);
  const workouts = useMemo(() => computeWeeklyWorkoutCounts(allWorkouts, 2), [allWorkouts]);
  const lifted = (kg: number) => Math.round(fromKg(kg, weightUnit)).toLocaleString();
  const thisWeek = workouts[1]?.value ?? 0;
  return (
    <View testID="health-training" style={!first && styles.part}>
      <StatTiles
        testID="health-training-tiles"
        title={wearable ? 'Training & Recovery' : 'Training'}
        action={{ label: 'More', onPress: onOpen, testID: 'health-training-more' }}
        arrive
        firstIndex={firstIndex}
        tiles={[
          {
            key: 'workouts',
            testID: 'health-training-title',
            label: thisWeek === 1 ? 'Workout this week' : 'Workouts this week',
            value: String(thisWeek),
            note: `${workouts[0]?.value ?? 0} last week`,
            onPress: onOpen,
          },
          {
            key: 'volume',
            testID: 'health-training-volume',
            label: 'Lifted this week',
            value: lifted(volume[1]?.value ?? 0),
            unit: weightUnit,
            note: `${lifted(volume[0]?.value ?? 0)} ${weightUnit} last week`,
            onPress: onOpen,
          },
        ]}
      />
    </View>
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

/** How long the glow takes to bloom as Health opens. */
const BLOOM_MS = 900;

/**
 * Health's arrival (Harbir's ask, 2026-12-05: "an aesthetic load in"): as the tab opens, a soft
 * glow of the theme's colour blooms behind the top of the page -- once, easing out -- while the
 * page is read; then its figures roll in, the steps ring draws round and the widgets rise in turn
 * (StatTiles' `arrive`). Under Reduce Motion the glow is simply there.
 */
function Bloom() {
  const accent = useAppTheme().accent.accent;
  const reduceMotion = useReduceMotionPreference();
  const shown = useRef(new Animated.Value(reduceMotion ? 1 : 0)).current;
  useEffect(() => {
    if (reduceMotion) return undefined;
    const bloom = Animated.timing(shown, {
      toValue: 1,
      duration: BLOOM_MS,
      easing: Easing.out(Easing.exp),
      useNativeDriver: true,
    });
    bloom.start();
    return () => bloom.stop();
  }, [reduceMotion, shown]);
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.bloom,
        {
          opacity: shown,
          transform: [{ scale: shown.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1] }) }],
        },
      ]}
    >
      <Svg width="100%" height="100%">
        <Defs>
          <RadialGradient id="health-bloom" cx="50%" cy="30%" rx="62%" ry="58%">
            <Stop offset="0" stopColor={accent} stopOpacity={0.2} />
            <Stop offset="0.55" stopColor={accent} stopOpacity={0.06} />
            <Stop offset="1" stopColor={accent} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#health-bloom)" />
      </Svg>
    </Animated.View>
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
      <Bloom />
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
  // Behind the top of the page, past its gutters, scrolling away with it.
  bloom: {
    position: 'absolute',
    top: -120,
    left: 0,
    right: 0,
    height: 420,
  },
  part: {
    marginTop: spacing.xl,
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
