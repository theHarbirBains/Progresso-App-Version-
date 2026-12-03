import { ScrollView, StyleSheet } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import * as navigationTransitions from '../navigation/navigationTransitions';
import { AutoCarousel } from './AutoCarousel';
import { Text } from './Text';

function selected(): number {
  return [0, 1, 2].findIndex(
    (i) => screen.queryByTestId(`c-dot-${i}`)?.props.accessibilityState?.selected,
  );
}

function renderCarousel(items: string[]) {
  return render(
    <AutoCarousel
      testID="c"
      items={items}
      keyOf={(item) => item}
      renderSlide={(item) => <Text>{item}</Text>}
    />,
  );
}

describe('AutoCarousel', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(navigationTransitions, 'useReduceMotionPreference').mockReturnValue(false);
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('shows every slide with a dot each, the first showing, and moves on by itself, wrapping', () => {
    renderCarousel(['a', 'b', 'c']);

    expect(screen.getByTestId('c-slide-b')).toHaveTextContent('b');
    expect(selected()).toBe(0);
    for (const next of [1, 2, 0]) {
      act(() => {
        jest.advanceTimersByTime(3500);
      });
      expect(selected()).toBe(next);
    }
  });

  it('can be swiped by hand at any time, and waits a full turn after a swipe before moving on', () => {
    renderCarousel(['a', 'b', 'c']);
    const strip = screen.UNSAFE_getByType(ScrollView);
    fireEvent(strip, 'layout', { nativeEvent: { layout: { width: 300, height: 80 } } });

    act(() => {
      jest.advanceTimersByTime(3000);
    });
    // Swiped to the third, half a second before it would have moved on by itself.
    fireEvent(strip, 'scrollBeginDrag');
    fireEvent(strip, 'momentumScrollEnd', { nativeEvent: { contentOffset: { x: 600, y: 0 } } });
    expect(selected()).toBe(2);

    act(() => {
      jest.advanceTimersByTime(3400);
    });
    expect(selected()).toBe(2);
    act(() => {
      jest.advanceTimersByTime(100);
    });
    expect(selected()).toBe(0);
  });

  it('stretches the dot of the slide in view into a pill, the others small', () => {
    renderCarousel(['a', 'b', 'c']);
    fireEvent(screen.UNSAFE_getByType(ScrollView), 'layout', {
      nativeEvent: { layout: { width: 300, height: 80 } },
    });

    expect(StyleSheet.flatten(screen.getByTestId('c-dot-0').props.style).width).toBe(16);
    expect(StyleSheet.flatten(screen.getByTestId('c-dot-1').props.style).width).toBe(6);
  });

  it('never moves by itself under Reduce Motion -- swiped by hand only', () => {
    jest.spyOn(navigationTransitions, 'useReduceMotionPreference').mockReturnValue(true);
    renderCarousel(['a', 'b', 'c']);
    const strip = screen.UNSAFE_getByType(ScrollView);
    fireEvent(strip, 'layout', { nativeEvent: { layout: { width: 300, height: 80 } } });

    act(() => {
      jest.advanceTimersByTime(20000);
    });
    expect(selected()).toBe(0);

    fireEvent(strip, 'scrollBeginDrag');
    fireEvent(strip, 'momentumScrollEnd', { nativeEvent: { contentOffset: { x: 300, y: 0 } } });
    expect(selected()).toBe(1);
    act(() => {
      jest.advanceTimersByTime(20000);
    });
    expect(selected()).toBe(1);
  });

  it('shows one slide on its own, with no dots and no advancing', () => {
    renderCarousel(['a']);

    expect(screen.getByTestId('c-slide-a')).toBeTruthy();
    expect(screen.queryByTestId('c-dot-0')).toBeNull();
  });
});
