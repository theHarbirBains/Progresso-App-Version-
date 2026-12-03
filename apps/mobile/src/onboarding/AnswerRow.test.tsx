import { fireEvent, render, screen } from '@testing-library/react-native';
import * as Haptics from 'expo-haptics';
import { Animated } from 'react-native';
import * as navigationTransitions from '../navigation/navigationTransitions';
import { AnswerRow } from './AnswerRow';

afterEach(() => jest.restoreAllMocks());
beforeEach(() => (Haptics.selectionAsync as jest.Mock).mockClear());

describe('AnswerRow', () => {
  it('is a button saying whether it is chosen, with its name and line', () => {
    render(
      <AnswerRow
        testID="row"
        title="Full Gym"
        description="Barbells, racks, cables and machines"
        selected
        onPress={jest.fn()}
      />,
    );
    const row = screen.getByTestId('row');
    expect(row).toHaveTextContent(/Full Gym/);
    expect(row).toHaveTextContent(/Barbells, racks/);
    expect(row.props.accessibilityState).toEqual({ selected: true, disabled: false });
  });

  it('ticks as it is tapped, and answers', () => {
    const onPress = jest.fn();
    render(<AnswerRow testID="row" title="Lose Fat" selected={false} onPress={onPress} />);
    fireEvent.press(screen.getByTestId('row'));
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(Haptics.selectionAsync).toHaveBeenCalledTimes(1);
  });

  it('does nothing while it cannot be picked', () => {
    const onPress = jest.fn();
    render(<AnswerRow testID="row" title="Chest" selected={false} disabled onPress={onPress} />);
    fireEvent.press(screen.getByTestId('row'));
    expect(onPress).not.toHaveBeenCalled();
    expect(screen.getByTestId('row').props.accessibilityState.disabled).toBe(true);
  });

  it('springs its check in when chosen, but not when it opens chosen', () => {
    const spring = jest.spyOn(Animated, 'spring');
    const { rerender } = render(
      <AnswerRow testID="row" title="Lose Fat" selected onPress={jest.fn()} />,
    );
    expect(spring).not.toHaveBeenCalled();

    rerender(<AnswerRow testID="row" title="Lose Fat" selected={false} onPress={jest.fn()} />);
    rerender(<AnswerRow testID="row" title="Lose Fat" selected onPress={jest.fn()} />);
    expect(spring).toHaveBeenCalledTimes(1);
  });

  it('just lights under Reduce Motion', () => {
    jest.spyOn(navigationTransitions, 'useReduceMotionPreference').mockReturnValue(true);
    const spring = jest.spyOn(Animated, 'spring');
    const { rerender } = render(
      <AnswerRow testID="row" title="Lose Fat" selected={false} onPress={jest.fn()} />,
    );
    rerender(<AnswerRow testID="row" title="Lose Fat" selected onPress={jest.fn()} />);
    expect(spring).not.toHaveBeenCalled();
  });
});
