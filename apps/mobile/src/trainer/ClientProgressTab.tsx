import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { UnderlineTabs } from '../design/UnderlineTabs';
import { spacing } from '../design/theme';
import type { TrainerClient } from '../lib/api';
import type { RootStackScreenProps } from '../navigation/types';
import { AllTimeSection } from '../progress/AllTimeSection';
import { CardioProgressSection } from '../progress/CardioProgressSection';
import type { TopSetToEdit } from '../progress/EditTopSetSheet';
import { FigureGenderProvider } from '../progress/figureSex';
import { computeLifetimeStats } from '../progress/lifetimeStats';
import { MuscleActivitySection } from '../progress/MuscleActivitySection';
import { SectionsInline } from '../progress/progressPage';
import { CLIENT_PROGRESS_SECTIONS, type ProgressSection } from '../progress/progressSections';
import { progressStyles } from '../progress/progressStyles';
import { TopSetsSection } from '../progress/TopSetsSection';
import {
  groupByExercise,
  type HistoricalSetWithExercise,
} from '../workouts/allExerciseHistoryQueries';
import { workingSets } from '../workouts/exerciseHistoryGrouping';
import type {
  ExerciseRecordWithExercise,
  OneRepMaxWithExercise,
} from '../workouts/prSummaryQueries';
import type { RangeFor } from '../workouts/topSetRule';
import type { WorkoutSummary } from '../workouts/workoutQueries';

type ProgressNavigation = RootStackScreenProps<'ProgressOverview'>['navigation'];

/**
 * A client's Progress, on their page (TrainerClientDetailScreen): its own tabs -- Top Sets,
 * Muscles, Cardio, All Time -- and the section chosen, laid out in the page's own scroll in the
 * gutter, as Progress itself gives them, on the client's own figure and from their own workouts
 * (the same derivations ProgressOverviewScreen makes from useAllTimeStats(), over this client's
 * history). The section chosen is the page's, so it's kept across tabs.
 */
export function ClientProgressTab({
  section,
  onSection,
  clientId,
  gender,
  allWorkouts,
  allSetHistory,
  oneRepMaxes,
  exerciseRecords,
  rangeFor,
  weightUnit,
  readAgain,
  accent,
  onAccent,
  navigation,
  onEditTopSet,
  onOpenWorkout,
}: {
  section: ProgressSection;
  onSection: (section: ProgressSection) => void;
  clientId: string;
  gender: TrainerClient['gender'];
  allWorkouts: WorkoutSummary[];
  allSetHistory: HistoricalSetWithExercise[];
  oneRepMaxes: OneRepMaxWithExercise[];
  exerciseRecords: ExerciseRecordWithExercise[];
  rangeFor: RangeFor;
  weightUnit: 'kg' | 'lb';
  /** Changes each time the page comes back into view: Muscles reads again. */
  readAgain: number;
  accent: string;
  onAccent: string;
  navigation: ProgressNavigation;
  /** A top set opened to fix it -- only while you train them. */
  onEditTopSet?: (target: TopSetToEdit) => void;
  onOpenWorkout: (workoutId: string) => void;
}) {
  const groups = useMemo(() => groupByExercise(allSetHistory), [allSetHistory]);
  const lifetimeStats = useMemo(() => computeLifetimeStats(allWorkouts), [allWorkouts]);
  const totalPRs = oneRepMaxes.length + exerciseRecords.length;

  return (
    <>
      <View style={progressStyles.tabsWrap}>
        <UnderlineTabs
          testID="trainer-client-progress-tabs"
          categories={CLIENT_PROGRESS_SECTIONS}
          active={section}
          onSelect={onSection}
          accentColor={accent}
          compact
        />
      </View>

      {/* In the gutter, as Progress itself gives its sections -- laid out in this page's
          own scroll, on the client's own figure. */}
      <SectionsInline>
        <FigureGenderProvider gender={gender}>
          <View testID="trainer-client-progress-section" style={styles.section}>
            {section === 'TopSets' ? (
              <TopSetsSection
                rangeFor={rangeFor}
                history={allSetHistory}
                weightUnit={weightUnit}
                accentColor={accent}
                onAccentColor={onAccent}
                navigation={navigation}
                opensExercise={false}
                onEdit={onEditTopSet}
              />
            ) : null}

            {section === 'Muscles' ? (
              <MuscleActivitySection
                ownerId={clientId}
                readAgain={readAgain}
                accentColor={accent}
                onAccentColor={onAccent}
                weightUnit={weightUnit}
              />
            ) : null}

            {section === 'Cardio' ? (
              <CardioProgressSection
                ownerId={clientId}
                accentColor={accent}
                onAccentColor={onAccent}
                onOpenWorkout={onOpenWorkout}
              />
            ) : null}

            {section === 'AllTime' ? (
              <AllTimeSection
                rangeFor={rangeFor}
                groups={groups}
                history={allSetHistory}
                completedWorkouts={allWorkouts}
                lifetimeStats={lifetimeStats}
                totalCompletedSets={workingSets(allSetHistory).length}
                totalPRs={totalPRs}
                oneRepMaxes={oneRepMaxes}
                weightUnit={weightUnit}
                accentColor={accent}
                navigation={navigation}
              />
            ) : null}
          </View>
        </FigureGenderProvider>
      </SectionsInline>
    </>
  );
}

const styles = StyleSheet.create({
  // A Progress section in the gutter, a little below its tabs.
  section: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
  },
});
