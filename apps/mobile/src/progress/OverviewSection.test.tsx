import { render, screen } from '@testing-library/react-native';
import { Text } from '../design/Text';
import type { ExerciseHistoryGroup } from '../workouts/allExerciseHistoryQueries';
import { OverviewSection } from './OverviewSection';

const groups: ExerciseHistoryGroup[] = [
  { exerciseId: 'ex-1', exerciseName: 'Bench Press', sets: [] },
  { exerciseId: 'ex-2', exerciseName: 'Squat', sets: [] },
];

describe('OverviewSection', () => {
  it('shows an empty state when there is no exercise history at all, under the week', () => {
    render(<OverviewSection groups={[]} top={<Text testID="week">The week</Text>} />);

    expect(screen.getByTestId('week')).toBeTruthy();
    expect(screen.getByTestId('progress-overview-empty')).toBeTruthy();
  });

  it("is the week alone -- its records are All Time's and Top Sets', never listed twice", () => {
    render(<OverviewSection groups={groups} embedded top={<Text testID="week">The week</Text>} />);

    expect(screen.getByTestId('week')).toBeTruthy();
    expect(screen.queryByTestId('progress-overview-empty')).toBeNull();
    expect(screen.queryByText('Recent Milestones')).toBeNull();
  });
});
