import { Animated, StyleSheet } from 'react-native';
import { render, renderHook, screen } from '@testing-library/react-native';
import { useReduceMotionPreference } from '../navigation/navigationTransitions';
import { haptic } from './haptics';
import { LIGHT_AT, LightsRefreshIndicator, useLightsRefreshHaptics } from './LightsRefresh';

jest.mock('./haptics', () => ({ haptic: jest.fn() }));
jest.mock('../navigation/navigationTransitions', () => ({
  useReduceMotionPreference: jest.fn(() => false),
}));

const pullTo = (pull: number) => ({ nativeEvent: { contentOffset: { x: 0, y: -pull } } }) as never;

describe('LightsRefreshIndicator', () => {
  it('is three lights in the room above the page, hidden from VoiceOver', () => {
    render(
      <LightsRefreshIndicator testID="r" scrollY={new Animated.Value(0)} refreshing={false} />,
    );

    expect(screen.getByTestId('r-0', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByTestId('r-2', { includeHiddenElements: true })).toBeTruthy();
    const wrap = screen.getByTestId('r', { includeHiddenElements: true });
    expect(wrap.props.accessibilityElementsHidden).toBe(true);
    expect(StyleSheet.flatten(wrap.props.style).top).toBeLessThan(0);
  });

  it('keeps them lit while it reloads under Reduce Motion -- no wave', () => {
    jest.mocked(useReduceMotionPreference).mockReturnValue(true);
    render(<LightsRefreshIndicator testID="r" scrollY={new Animated.Value(0)} refreshing />);

    const fills = [0, 1, 2].map(
      (i) => screen.getByTestId(`r-${i}`, { includeHiddenElements: true }).props.children,
    );
    for (const fill of fills) expect(StyleSheet.flatten(fill.props.style).opacity).toBe(1);
    jest.mocked(useReduceMotionPreference).mockReturnValue(false);
  });
});

describe('useLightsRefreshHaptics', () => {
  beforeEach(() => jest.mocked(haptic).mockClear());

  it('ticks as each light comes on under the finger', () => {
    const { result } = renderHook(() => useLightsRefreshHaptics());
    result.current.onScrollBeginDrag();
    for (const pull of [10, LIGHT_AT[0], LIGHT_AT[0] + 5, LIGHT_AT[1], LIGHT_AT[2], 90]) {
      result.current.onScroll(pullTo(pull));
    }
    expect(haptic).toHaveBeenCalledTimes(3);
    expect(haptic).toHaveBeenCalledWith('selection');
  });

  it('never ticks as the page springs back, or without a finger on it', () => {
    const { result } = renderHook(() => useLightsRefreshHaptics());
    result.current.onScrollBeginDrag();
    result.current.onScroll(pullTo(80));
    result.current.onScrollEndDrag();
    jest.mocked(haptic).mockClear();
    for (const pull of [60, 40, 20, 0, 30, 70]) result.current.onScroll(pullTo(pull));
    expect(haptic).not.toHaveBeenCalled();
  });
});
