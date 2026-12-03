import { fireEvent, render, screen } from '@testing-library/react-native';
import { PRRow } from './PRRow';

describe('PRRow', () => {
  it('names the gym and handle under the exercise, beside its photo', () => {
    render(
      <PRRow
        exerciseName="Seated Row"
        photoUrl="https://example.com/row.jpg"
        gym="Fit4Less Downtown"
        attachment="V-handle"
        weightDisplay={120}
        reps={10}
        unit="lb"
        achievedAt="2026-10-03T00:00:00Z"
        recordType="10-Rep PR"
        accentColor="#2F80FF"
        testID="row"
      />,
    );

    expect(screen.getByTestId('row-machine')).toHaveTextContent('Fit4Less Downtown · V-handle');
    fireEvent.press(screen.getByTestId('row-photo-zoom'));
    expect(screen.getByTestId('row-photo-lightbox')).toBeTruthy();
  });

  it('has no machine line for an exercise with neither', () => {
    render(
      <PRRow
        exerciseName="Bench Press"
        weightDisplay={225}
        reps={5}
        unit="lb"
        achievedAt="2026-10-03T00:00:00Z"
        recordType="5-Rep PR"
        accentColor="#2F80FF"
        testID="row"
      />,
    );

    expect(screen.queryByTestId('row-machine')).toBeNull();
  });

  it('shows a rep-count PR with its record type and reps', () => {
    render(
      <PRRow
        exerciseName="Bench Press"
        weightDisplay={225}
        reps={5}
        unit="lb"
        achievedAt="2026-10-03T00:00:00Z"
        recordType="5-Rep PR"
        accentColor="#2F80FF"
        testID="row"
      />,
    );

    expect(screen.getByTestId('row')).toHaveTextContent(/5-Rep PR/);
    expect(screen.getByTestId('row')).toHaveTextContent(/225lb.*5/);
  });

  it('shows a true 1RM record without a rep count in the value', () => {
    render(
      <PRRow
        exerciseName="Deadlift"
        weightDisplay={405}
        reps={null}
        unit="lb"
        achievedAt="2026-09-27T00:00:00Z"
        recordType="1RM"
        accentColor="#2F80FF"
        testID="row"
      />,
    );

    expect(screen.getByTestId('row')).toHaveTextContent(/1RM/);
    expect(screen.getByTestId('row')).not.toHaveTextContent(/×/);
  });

  it('calls onPress when tapped', () => {
    const onPress = jest.fn();
    render(
      <PRRow
        exerciseName="Bench Press"
        weightDisplay={225}
        reps={5}
        unit="lb"
        achievedAt="2026-10-03T00:00:00Z"
        recordType="5-Rep PR"
        accentColor="#2F80FF"
        onPress={onPress}
        testID="row"
      />,
    );

    fireEvent.press(screen.getByTestId('row'));

    expect(onPress).toHaveBeenCalled();
  });

  it("shows the exercise's photo in place of the ribbon, opening it full-screen when tapped", () => {
    const onPress = jest.fn();
    render(
      <PRRow
        exerciseName="Leg Press"
        photoUrl="https://example.com/leg-press.jpg"
        weightDisplay={450}
        reps={7}
        unit="lb"
        achievedAt="2026-10-03T00:00:00Z"
        recordType="7-Rep PR"
        accentColor="#D99A50"
        onPress={onPress}
        testID="row"
      />,
    );

    expect(screen.queryByTestId('row-ribbon')).toBeNull();
    fireEvent.press(screen.getByTestId('row-photo-zoom'));

    // The machine, full-screen -- without also opening the exercise.
    expect(screen.getByTestId('row-photo-lightbox')).toBeTruthy();
    expect(onPress).not.toHaveBeenCalled();
  });

  it("shows the exercise's first letter when it has no photo, as the library does -- no ribbon", () => {
    render(
      <PRRow
        exerciseName="Bench Press"
        photoUrl={null}
        weightDisplay={225}
        reps={5}
        unit="lb"
        achievedAt="2026-10-03T00:00:00Z"
        recordType="5-Rep PR"
        accentColor="#D99A50"
        testID="row"
      />,
    );

    expect(screen.queryByTestId('row-ribbon')).toBeNull();
    expect(screen.getByTestId('row-photo')).toHaveTextContent('B');
  });

  it('marks the figure with its record mark: PR, or 1RM for a true one-rep max', () => {
    const row = (recordType: string, testID: string) => (
      <PRRow
        exerciseName="Bench Press"
        weightDisplay={225}
        reps={recordType === '1RM' ? null : 5}
        unit="lb"
        achievedAt="2026-10-03T00:00:00Z"
        recordType={recordType}
        accentColor="#D99A50"
        testID={testID}
      />
    );
    render(
      <>
        {row('5-Rep PR', 'rep')}
        {row('1RM', 'max')}
      </>,
    );

    expect(screen.getByTestId('rep-mark')).toHaveTextContent('PR');
    expect(screen.getByTestId('max-mark')).toHaveTextContent('1RM');
  });
});

describe('PRRow for a bodyweight or timed record', () => {
  it('shows the given value in place of a weight', () => {
    render(
      <PRRow
        exerciseName="Plank"
        weightDisplay={0}
        reps={null}
        unit="lb"
        value="1:30"
        achievedAt="2026-10-03T00:00:00Z"
        recordType="Longest"
        accentColor="#D99A50"
        testID="row"
      />,
    );

    expect(screen.getByTestId('row')).toHaveTextContent(/Longest/);
    expect(screen.getByTestId('row')).toHaveTextContent(/1:30/);
    expect(screen.getByTestId('row')).not.toHaveTextContent(/lb/);
  });
});
