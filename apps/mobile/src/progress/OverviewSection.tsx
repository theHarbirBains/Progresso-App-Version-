import { useMemo, type ReactNode } from 'react';
import { ScrollView, TouchableOpacity, View } from 'react-native';
import { Text } from '../design/Text';
import type { RootStackScreenProps } from '../navigation/types';
import type { ExerciseHistoryGroup } from '../workouts/allExerciseHistoryQueries';
import type {
  ExerciseRecordWithExercise,
  OneRepMaxWithExercise,
  RepPRWithExercise,
} from '../workouts/prSummaryQueries';
import { mergeAndSortPRs } from './prFeed';
import { PRFeedRecordRow } from './PRRow';
import { ProgressEmptyState } from './ProgressEmptyState';
import { progressStyles as styles } from './progressStyles';
import { ProgressCardHeader } from './ProgressCardHeader';

type Navigation = RootStackScreenProps<'ProgressOverview'>['navigation'];

const RECENT_MILESTONES_LIMIT = 3;
// Stable, so the milestones aren't rebuilt on every render when a caller passes none.
const EMPTY_RECORDS: ExerciseRecordWithExercise[] = [];

interface Props {
  groups: ExerciseHistoryGroup[];
  repPRs: RepPRWithExercise[];
  oneRepMaxes: OneRepMaxWithExercise[];
  /** A bodyweight or timed exercise's most reps / longest time. */
  exerciseRecords?: ExerciseRecordWithExercise[];
  weightUnit: 'kg' | 'lb';
  accentColor: string;
  navigation: Navigation;
  /** Shows All Time, where every record is -- "Recent Milestones" card's "View All" link. */
  onViewAllMilestones: () => void;
  /** Shown first, above everything else -- the Weekly Summary. */
  top?: ReactNode;
  /** Inside Progress's Overview page, which scrolls it with its switch: no scroll of its own. */
  embedded?: boolean;
}

export function OverviewSection({
  groups,
  repPRs,
  oneRepMaxes,
  exerciseRecords = EMPTY_RECORDS,
  weightUnit,
  accentColor,
  navigation,
  onViewAllMilestones,
  top,
  embedded = false,
}: Props) {
  // Its own scroll, or (embedded) its parts for the page's.
  const frame = (children: ReactNode) =>
    embedded ? (
      <View testID="progress-overview-scroll">{children}</View>
    ) : (
      <ScrollView
        keyboardDismissMode="on-drag"
        testID="progress-overview-scroll"
        style={styles.sectionFill}
        contentContainerStyle={{ paddingBottom: 32 }}
        showsVerticalScrollIndicator={false}
      >
        {children}
      </ScrollView>
    );
  const recentMilestones = useMemo(
    () => mergeAndSortPRs(repPRs, oneRepMaxes, exerciseRecords).slice(0, RECENT_MILESTONES_LIMIT),
    [repPRs, oneRepMaxes, exerciseRecords],
  );

  if (groups.length === 0) {
    const empty = (
      <ProgressEmptyState
        testID="progress-overview-empty"
        title="Your progression starts here."
        icon="trending-up"
      />
    );
    // The week can have food logged, or bodyweight work, before any weighted lift.
    return top ? (
      frame(
        <>
          {top}
          {empty}
        </>,
      )
    ) : (
      <View style={styles.sectionFill}>{empty}</View>
    );
  }

  return frame(
    <>
      {top}
      {recentMilestones.length > 0 ? (
        <View style={styles.overviewCard}>
          <ProgressCardHeader
            title="Recent Milestones"
            action={
              <TouchableOpacity
                testID="progress-overview-view-all-milestones"
                onPress={onViewAllMilestones}
              >
                <Text style={[styles.viewAllText, { color: accentColor }]}>View All</Text>
              </TouchableOpacity>
            }
          />
          {recentMilestones.map((item, index) => (
            <PRFeedRecordRow
              key={item.key}
              testID={`progress-overview-milestone-${item.key}`}
              item={item}
              weightUnit={weightUnit}
              accentColor={accentColor}
              showDivider={index > 0}
              navigation={navigation}
            />
          ))}
        </View>
      ) : null}
    </>,
  );
}
