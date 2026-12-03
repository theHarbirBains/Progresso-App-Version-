import { render, screen } from '@testing-library/react-native';
import { TrophyCase } from './TrophyCase';

describe('TrophyCase', () => {
  it("stands a plaque for each lift typed, in a meet's order, in the person's unit", () => {
    render(
      <TrophyCase
        testID="case"
        lifts={[
          { lift: 'deadlift', weightKg: 226.8 },
          { lift: 'bench', weightKg: 142.88 },
        ]}
        weightUnit="lb"
        accent="#D99A50"
      />,
    );
    expect(screen.getByTestId('case')).toHaveTextContent(/Trophy Case/);
    expect(screen.getByTestId('case-bench')).toHaveTextContent(/315.*lb.*Bench Press/);
    expect(screen.getByTestId('case-deadlift')).toHaveTextContent(/500.*lb.*Deadlift/);
    expect(screen.queryByTestId('case-squat')).toBeNull();
    // The heaviest catches the sweep; the plaque reads as one thing to VoiceOver.
    expect(screen.getByTestId('case-deadlift-sweep')).toBeTruthy();
    expect(screen.queryByTestId('case-bench-sweep')).toBeNull();
    expect(screen.getByTestId('case-bench').props.accessibilityLabel).toBe(
      'Bench Press: one rep max 315 lb',
    );
  });

  it('is not there at all with nothing typed', () => {
    render(<TrophyCase testID="case" lifts={[]} weightUnit="kg" accent="#D99A50" />);
    expect(screen.queryByTestId('case')).toBeNull();
  });
});
