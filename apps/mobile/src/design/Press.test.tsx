import * as Haptics from 'expo-haptics';
import { Text } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { useReduceMotionPreference } from '../navigation/navigationTransitions';
import { haptic } from './haptics';
import { Press } from './Press';

jest.mock('../navigation/navigationTransitions', () => ({
  useReduceMotionPreference: jest.fn(() => false),
}));

beforeEach(() => {
  jest.mocked(useReduceMotionPreference).mockReturnValue(false);
  jest.mocked(Haptics.selectionAsync).mockClear();
  jest.mocked(Haptics.impactAsync).mockClear();
  jest.mocked(Haptics.notificationAsync).mockClear();
});

describe('Press', () => {
  it('presses, passing the press on, and keeps the layout its style gives', () => {
    const onPress = jest.fn();
    render(
      <Press
        testID="p"
        onPress={onPress}
        style={{ flex: 1, padding: 8 }}
        accessibilityRole="button"
      >
        <Text>Go</Text>
      </Press>,
    );

    fireEvent.press(screen.getByTestId('p'));

    expect(onPress).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('p')).toHaveStyle({ flex: 1, padding: 8 });
    expect(screen.getByTestId('p').props.accessibilityRole).toBe('button');
  });

  it('commits a haptic with the press, on the same press', () => {
    render(
      <Press testID="p" haptic="medium" onPress={jest.fn()}>
        <Text>Start</Text>
      </Press>,
    );

    fireEvent.press(screen.getByTestId('p'));

    expect(Haptics.impactAsync).toHaveBeenCalledWith(Haptics.ImpactFeedbackStyle.Medium);
  });

  it('never presses while disabled', () => {
    const onPress = jest.fn();
    render(
      <Press testID="p" disabled onPress={onPress}>
        <Text>Go</Text>
      </Press>,
    );

    fireEvent.press(screen.getByTestId('p'));

    expect(onPress).not.toHaveBeenCalled();
  });

  it('dims instead of moving under Reduce Motion', () => {
    jest.mocked(useReduceMotionPreference).mockReturnValue(true);
    render(
      <Press testID="p" onPress={jest.fn()}>
        <Text>Go</Text>
      </Press>,
    );

    fireEvent(screen.getByTestId('p'), 'pressIn');
    expect(screen.getByTestId('p')).toHaveStyle({ opacity: 0.8 });
    fireEvent(screen.getByTestId('p'), 'pressOut');
    expect(screen.getByTestId('p')).toHaveStyle({ opacity: 1 });
  });

  it('a list row lights while pressed instead of giving, and presses through', () => {
    const onPress = jest.fn();
    render(
      <Press testID="row" lit onPress={onPress} style={{ paddingVertical: 8 }}>
        <Text>Row</Text>
      </Press>,
    );

    fireEvent(screen.getByTestId('row'), 'pressIn');
    fireEvent.press(screen.getByTestId('row'));

    expect(onPress).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('row')).toHaveStyle({ paddingVertical: 8 });
  });
});

describe('haptic', () => {
  it('plays each kind of moment as its own haptic', () => {
    haptic('selection');
    haptic('light');
    haptic('success');
    haptic('error');

    expect(Haptics.selectionAsync).toHaveBeenCalledTimes(1);
    expect(Haptics.impactAsync).toHaveBeenCalledWith(Haptics.ImpactFeedbackStyle.Light);
    expect(Haptics.notificationAsync).toHaveBeenCalledWith(
      Haptics.NotificationFeedbackType.Success,
    );
    expect(Haptics.notificationAsync).toHaveBeenCalledWith(Haptics.NotificationFeedbackType.Error);
  });

  it('never fails the action when a haptic does', () => {
    jest.mocked(Haptics.selectionAsync).mockRejectedValueOnce(new Error('no taptic engine'));

    expect(() => haptic('selection')).not.toThrow();
  });

});
