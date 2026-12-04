import { render, screen } from '@testing-library/react-native';
import { TrophyCase } from './TrophyCase';

const lightIDs = (prefix: string) =>
  screen
    .getAllByTestId(new RegExp(`^${prefix}-(squat|bench|deadlift)$`))
    .map((node) => node.props.testID);

describe('TrophyCase', () => {
  it("stands each lift typed on the podium by weight, in the person's unit", () => {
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
    expect(screen.getByTestId('case-bench')).toHaveTextContent(/315.*lb.*2.*Bench Press/);
    expect(screen.getByTestId('case-deadlift')).toHaveTextContent(/500.*lb.*1.*Deadlift/);
    // The lift's name is on its step, under its place; its weight stands over it.
    expect(screen.getByTestId('case-bench-step')).toHaveTextContent(/^2Bench Press$/);
    expect(screen.getByTestId('case-deadlift-step')).toHaveTextContent(/^1Deadlift$/);
    expect(screen.getByTestId('case-deadlift-name')).toHaveTextContent('Deadlift');
    expect(screen.queryByTestId('case-squat')).toBeNull();
    // Second on the left, first beside it.
    expect(lightIDs('case')).toEqual(['case-bench', 'case-deadlift']);
    // The first catches the sweep; each step reads as one thing to VoiceOver, with its place.
    expect(screen.getByTestId('case-deadlift-sweep')).toBeTruthy();
    expect(screen.queryByTestId('case-bench-sweep')).toBeNull();
    expect(screen.getByTestId('case-bench').props.accessibilityLabel).toBe(
      'Bench Press, second place: one rep max 315 lb',
    );
    // No total without all three.
    expect(screen.queryByTestId('case-total')).toBeNull();
  });

  it('stands all three 2, 1, 3 with their total under the floor', () => {
    render(
      <TrophyCase
        testID="case"
        lifts={[
          { lift: 'squat', weightKg: 142.88 },
          { lift: 'bench', weightKg: 102.06 },
          { lift: 'deadlift', weightKg: 183.7 },
        ]}
        weightUnit="lb"
        accent="#D99A50"
      />,
    );
    expect(lightIDs('case')).toEqual(['case-squat', 'case-deadlift', 'case-bench']);
    expect(screen.getByTestId('case-bench').props.accessibilityLabel).toBe(
      'Bench Press, third place: one rep max 225 lb',
    );
    expect(screen.getByTestId('case-total')).toHaveTextContent(/Total.*945.*lb/);
    expect(screen.getByTestId('case-total').props.accessibilityLabel).toBe('Total 945 lb');
  });

  it('is not there at all with nothing typed', () => {
    render(<TrophyCase testID="case" lifts={[]} weightUnit="kg" accent="#D99A50" />);
    expect(screen.queryByTestId('case')).toBeNull();
  });
});
