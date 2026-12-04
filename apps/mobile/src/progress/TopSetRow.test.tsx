import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { AppCard } from '../design/AppCard';
import { TopSetRow } from './TopSetRow';

describe('TopSetRow', () => {
  it('shows which machine it was, as the library does: photo, muscle, gym and handle', () => {
    render(
      <TopSetRow
        exerciseName="Seated Row"
        muscleGroupLabel="Back"
        photoUrl="https://example.com/row.jpg"
        gym="Fit4Less Downtown"
        attachment="V-handle"
        weightDisplay={120}
        reps={10}
        unit="lb"
        accentColor="#2F80FF"
        testID="row"
      />,
    );

    expect(screen.getByTestId('row-line')).toHaveTextContent('Back · Fit4Less Downtown · V-handle');
    // The photo opens full size.
    fireEvent.press(screen.getByTestId('row-photo-zoom'));
    expect(screen.getByTestId('row-photo-lightbox')).toBeTruthy();
  });

  it('shows the first letter when it has no photo, with nothing to open', () => {
    render(
      <TopSetRow
        exerciseName="Bench Press"
        muscleGroupLabel="Chest"
        weightDisplay={225}
        reps={8}
        unit="lb"
        accentColor="#2F80FF"
        testID="row"
      />,
    );

    expect(screen.getByTestId('row-photo')).toHaveTextContent('B');
    expect(screen.queryByTestId('row-photo-zoom')).toBeNull();
    expect(screen.getByTestId('row-line')).toHaveTextContent('Chest');
  });

  it('shows the exercise name, muscle group and weight x reps -- the tab already says Top Sets', () => {
    render(
      <TopSetRow
        exerciseName="Bench Press"
        muscleGroupLabel="Chest"
        weightDisplay={225}
        reps={8}
        unit="lb"
        accentColor="#2F80FF"
        testID="row"
      />,
    );

    expect(screen.getByText('Bench Press')).toBeTruthy();
    expect(screen.getByText('Chest')).toBeTruthy();
    expect(screen.getByTestId('row')).toHaveTextContent(/225lb.*8/);
    expect(screen.queryByText('Top Set')).toBeNull();
  });

  it('calls onPress when tapped', () => {
    const onPress = jest.fn();
    render(
      <TopSetRow
        exerciseName="Bench Press"
        muscleGroupLabel="Chest"
        weightDisplay={225}
        reps={8}
        unit="lb"
        accentColor="#2F80FF"
        onPress={onPress}
        testID="row"
      />,
    );

    fireEvent.press(screen.getByTestId('row'));

    expect(onPress).toHaveBeenCalled();
  });
});

describe('TopSetRow -- its PR', () => {
  it('marks the best top set ever as the PR it is, and says so', () => {
    render(
      <TopSetRow
        exerciseName="Bench Press"
        muscleGroupLabel="Chest"
        weightDisplay={225}
        reps={8}
        unit="lb"
        accentColor="#2F80FF"
        testID="row"
        onPress={jest.fn()}
      />,
    );

    expect(screen.getByTestId('row-pr')).toHaveTextContent('PR');
    expect(screen.getByTestId('row').props.accessibilityLabel).toContain('PR 225lb times 8');
  });
});

describe('TopSetRow -- a plain, named row', () => {
  const props = {
    exerciseName: 'Bench Press',
    muscleGroupLabel: 'Chest',
    weightDisplay: 225,
    reps: 8,
    unit: 'lb' as const,
    accentColor: '#2F80FF',
    testID: 'row',
  };

  it('is not a card, and is a named button when pressable', () => {
    render(<TopSetRow {...props} onPress={jest.fn()} />);

    expect(screen.UNSAFE_queryAllByType(AppCard)).toHaveLength(0);
    const row = screen.getByTestId('row');
    expect(row.props.accessibilityRole).toBe('button');
    expect(row.props.accessibilityLabel).toBe('Bench Press, Chest, PR 225lb times 8');
    expect(StyleSheet.flatten(row.props.style).minHeight).toBeGreaterThanOrEqual(44);
  });

  it('is not announced as a button when it has nothing to open', () => {
    render(<TopSetRow {...props} />);

    expect(screen.getByTestId('row').props.accessibilityRole).toBeUndefined();
  });
});
