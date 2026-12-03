import { fireEvent, render, screen } from '@testing-library/react-native';
import * as Haptics from 'expo-haptics';
import { OnboardingAnswers } from './OnboardingAnswers';

beforeEach(() => (Haptics.selectionAsync as jest.Mock).mockClear());

const DAYS = [
  { value: 3, label: '3 days', figure: '3', unit: 'days' },
  { value: 4, label: '4 days', figure: '4', unit: 'days' },
  { value: 5, label: '5 days', figure: '5', unit: 'days' },
];

describe('OnboardingAnswers', () => {
  it('shows figures as a row of boxes, each read out in words, the chosen one lit', () => {
    const onPress = jest.fn();
    render(
      <OnboardingAnswers
        testID="days"
        answerPrefix="days"
        options={DAYS}
        isSelected={(value) => value === 4}
        onPress={onPress}
      />,
    );
    expect(screen.getByTestId('days-4')).toHaveTextContent(/4\s*days/);
    expect(screen.getByTestId('days-4').props.accessibilityLabel).toBe('4 days');
    expect(screen.getByTestId('days-4').props.accessibilityState).toEqual({ selected: true });
    expect(screen.getByTestId('days-3').props.accessibilityState).toEqual({ selected: false });

    fireEvent.press(screen.getByTestId('days-5'));
    expect(onPress).toHaveBeenCalledWith(5);
    expect(Haptics.selectionAsync).toHaveBeenCalledTimes(1);
  });

  it('shows words as rows, a pick-several one dimming what can no longer be picked', () => {
    const onPress = jest.fn();
    render(
      <OnboardingAnswers
        testID="goals"
        answerPrefix="goal"
        options={[
          { value: 'lose_fat', label: 'Lose Fat', icon: 'trending-down' as const },
          { value: 'build_muscle', label: 'Build Muscle', icon: 'trending-up' as const },
        ]}
        isSelected={(value) => value === 'lose_fat'}
        isDisabled={(value) => value === 'build_muscle'}
        onPress={onPress}
      />,
    );
    expect(screen.getByTestId('goal-lose_fat')).toHaveTextContent(/Lose Fat/);
    expect(screen.getByTestId('goal-lose_fat').props.accessibilityState.selected).toBe(true);
    fireEvent.press(screen.getByTestId('goal-build_muscle'));
    expect(onPress).not.toHaveBeenCalled();
  });
});
