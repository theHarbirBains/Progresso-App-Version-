import { act, render, screen } from '@testing-library/react-native';
import * as Haptics from 'expo-haptics';
import * as navigationTransitions from '../navigation/navigationTransitions';
import { GOOD_LIFT_HOLD_MS, GOOD_LIFT_STAGGER_MS, GoodLift } from './GoodLift';

beforeEach(() => {
  jest.useFakeTimers();
  (Haptics.notificationAsync as jest.Mock).mockClear();
  (Haptics.impactAsync as jest.Mock).mockClear();
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('GoodLift', () => {
  it('sits dark while the answers save, with no buzz', () => {
    render(<GoodLift lit={false} />);
    expect(screen.getByTestId('good-lift-saving')).toHaveTextContent('Saving your answers');
    expect(screen.queryByTestId('good-lift-title')).toBeNull();
    act(() => jest.advanceTimersByTime(5000));
    expect(Haptics.notificationAsync).not.toHaveBeenCalled();
  });

  it('lights one by one with a tap each, buzzes with the third, then goes on', () => {
    const onFinished = jest.fn();
    render(<GoodLift lit onFinished={onFinished} />);
    expect(screen.getByTestId('good-lift-title')).toHaveTextContent('Good lift.');

    act(() => jest.advanceTimersByTime(GOOD_LIFT_STAGGER_MS));
    expect(Haptics.impactAsync).toHaveBeenCalledTimes(2);
    expect(Haptics.notificationAsync).not.toHaveBeenCalled();

    act(() => jest.advanceTimersByTime(GOOD_LIFT_STAGGER_MS));
    expect(Haptics.notificationAsync).toHaveBeenCalledTimes(1);
    expect(onFinished).not.toHaveBeenCalled();

    act(() => jest.advanceTimersByTime(GOOD_LIFT_HOLD_MS));
    expect(onFinished).toHaveBeenCalledTimes(1);
  });

  it('is simply lit under Reduce Motion, with the same buzz', () => {
    jest.spyOn(navigationTransitions, 'useReduceMotionPreference').mockReturnValue(true);
    const onFinished = jest.fn();
    render(<GoodLift lit onFinished={onFinished} />);
    expect(Haptics.notificationAsync).toHaveBeenCalledTimes(1);
    act(() => jest.advanceTimersByTime(GOOD_LIFT_HOLD_MS));
    expect(onFinished).toHaveBeenCalledTimes(1);
  });
});
