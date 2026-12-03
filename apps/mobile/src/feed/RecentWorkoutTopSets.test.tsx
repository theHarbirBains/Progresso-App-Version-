import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Lights } from '../design/Lights';
import type { WorkoutTopSet } from '../workouts/recentWorkoutTopSets';
import { RecentWorkoutTopSets, TOP_SETS_SHOWN } from './RecentWorkoutTopSets';

const topSets: WorkoutTopSet[] = [
  { exerciseId: 'bench', exerciseName: 'Bench Press', photoUrl: null, weightKg: 225, reps: 8 },
  { exerciseId: 'pulldown', exerciseName: 'Lat Pulldown', photoUrl: null, weightKg: 160, reps: 10 },
  { exerciseId: 'row', exerciseName: 'Barbell Row', photoUrl: null, weightKg: 135, reps: 6 },
  { exerciseId: 'curl', exerciseName: 'Dumbbell Curl', photoUrl: null, weightKg: 20, reps: 12 },
  { exerciseId: 'raise', exerciseName: 'Lateral Raise', photoUrl: null, weightKg: 10, reps: 15 },
];

describe('RecentWorkoutTopSets', () => {
  it('lists each top set with its lights lit, its name and its figure -- no heading', () => {
    render(<RecentWorkoutTopSets testID="top" topSets={topSets.slice(0, 2)} weightUnit="kg" />);

    expect(screen.queryByText('Top Sets')).toBeNull();
    expect(screen.getByTestId('top-bench')).toHaveTextContent(/Bench Press.*225 kg × 8/);
    expect(screen.getByTestId('top-pulldown')).toHaveTextContent(/Lat Pulldown.*160 kg × 10/);
    const lights = screen.UNSAFE_getAllByType(Lights);
    expect(lights).toHaveLength(2);
    expect(lights.every((light) => light.props.done)).toBe(true);
    expect(lights[0].props.accessibilityLabel).toBe('Top set');
  });

  it('lists the first three, then how many more -- and nothing moves by itself', () => {
    jest.useFakeTimers();
    render(<RecentWorkoutTopSets testID="top" topSets={topSets} weightUnit="kg" />);

    expect(TOP_SETS_SHOWN).toBe(3);
    expect(screen.getByTestId('top-row')).toBeTruthy();
    expect(screen.queryByTestId('top-curl')).toBeNull();
    expect(screen.getByTestId('top-more')).toHaveTextContent('+2 more');
    act(() => {
      jest.advanceTimersByTime(10000);
    });
    expect(screen.getByTestId('top-bench')).toBeTruthy();
    expect(screen.queryByTestId('top-dot-0')).toBeNull();
    jest.useRealTimers();
  });

  it('says nothing more when every top set is listed', () => {
    render(<RecentWorkoutTopSets testID="top" topSets={topSets.slice(0, 3)} weightUnit="kg" />);
    expect(screen.queryByTestId('top-more')).toBeNull();
  });

  it("names an exercise's gym and handle under its name", () => {
    render(
      <RecentWorkoutTopSets
        testID="top"
        topSets={[
          { ...topSets[0], gym: 'Fit4Less Downtown', attachment: 'Wide grip bar' },
          topSets[1],
        ]}
        weightUnit="kg"
      />,
    );

    expect(screen.getByTestId('top-machine-bench')).toHaveTextContent(
      'Fit4Less Downtown · Wide grip bar',
    );
    expect(screen.queryByTestId('top-machine-pulldown')).toBeNull();
  });

  it('shows a graceful empty state when there is no qualifying top set', () => {
    render(<RecentWorkoutTopSets testID="top" topSets={[]} weightUnit="kg" />);

    expect(screen.getByTestId('top-empty')).toHaveTextContent('No top sets logged in this workout');
    expect(screen.queryByText(/×/)).toBeNull();
  });

  it("formats in the user's own unit", () => {
    render(<RecentWorkoutTopSets testID="top" topSets={[topSets[1]]} weightUnit="lb" />);

    expect(screen.getByText(/lb × 10/)).toBeTruthy();
  });

  it('shows the exercise photo beside its top set only when the exercise has one', () => {
    render(
      <RecentWorkoutTopSets
        testID="top"
        topSets={[{ ...topSets[0], photoUrl: 'https://example.com/bench.jpg' }, topSets[1]]}
        weightUnit="kg"
      />,
    );

    expect(screen.getByTestId('top-photo-bench-zoom')).toBeTruthy();
    expect(screen.queryByTestId('top-photo-pulldown-zoom')).toBeNull();
  });

  it('opens the full-size photo when the exercise photo is tapped', () => {
    render(
      <RecentWorkoutTopSets
        testID="top"
        topSets={[{ ...topSets[0], photoUrl: 'https://example.com/bench.jpg' }]}
        weightUnit="kg"
      />,
    );

    expect(screen.queryByTestId('top-photo-bench-lightbox-close')).toBeNull();
    fireEvent.press(screen.getByTestId('top-photo-bench-zoom'));
    expect(screen.getByTestId('top-photo-bench-lightbox-close')).toBeTruthy();
  });
});
