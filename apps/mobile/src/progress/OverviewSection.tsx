import type { ReactNode } from 'react';
import { ScrollView, View } from 'react-native';
import type { ExerciseHistoryGroup } from '../workouts/allExerciseHistoryQueries';
import { ProgressEmptyState } from './ProgressEmptyState';
import { progressStyles as styles } from './progressStyles';

interface Props {
  groups: ExerciseHistoryGroup[];
  /** The week (WeeklySummaryBlock). */
  top?: ReactNode;
  /** Inside Progress's Overview page, which scrolls it with its switch: no scroll of its own. */
  embedded?: boolean;
}

/**
 * Overview's This Week: the week (`top`) -- and, with nothing trained yet, a line saying how it
 * fills in. Its records are All Time's and Top Sets' (Harbir's ask, 2026-12-05: Overview had too
 * much to take in), never listed twice.
 */
export function OverviewSection({ groups, top, embedded = false }: Props) {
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

  if (groups.length === 0) {
    const empty = (
      <ProgressEmptyState
        testID="progress-overview-empty"
        title="No workouts yet. A week fills in as workouts are finished."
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

  return frame(<>{top}</>);
}
