import { ScrollView, StyleSheet } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import * as navigationTransitions from '../navigation/navigationTransitions';
import { AutoCarousel } from './AutoCarousel';
import * as inView from './useInView';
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

  it('fills the dot of the slide in view in full ink -- a dot like the rest, never a longer pill', () => {
    renderCarousel(['a', 'b', 'c']);
    fireEvent(screen.UNSAFE_getByType(ScrollView), 'layout', {
      nativeEvent: { layout: { width: 300, height: 80 } },
    });

    expect(StyleSheet.flatten(screen.getByTestId('c-current').props.style)).toMatchObject({
      width: 6,
      height: 6,
    });
    expect(StyleSheet.flatten(screen.getByTestId('c-dot-0').props.style).width).toBe(6);
    expect(StyleSheet.flatten(screen.getByTestId('c-dot-1').props.style).width).toBe(6);
  });

  it('goes round onto a copy of the first slide, hidden from VoiceOver, rather than rewinding', () => {
    renderCarousel(['a', 'b', 'c']);

    // The real first, and its copy after the last -- which VoiceOver never reaches.
    expect(screen.getAllByText('a', { includeHiddenElements: true })).toHaveLength(2);
    expect(screen.getAllByText('a')).toHaveLength(1);
  });

  it('holds still until it has been scrolled into view, then waits a full turn', () => {
    const seen = jest.spyOn(inView, 'useInView').mockReturnValue(false);
    const { rerender } = renderCarousel(['a', 'b', 'c']);

    act(() => {
      jest.advanceTimersByTime(20000);
    });
    expect(selected()).toBe(0);

    seen.mockReturnValue(true);
    rerender(
      <AutoCarousel
        testID="c"
        items={['a', 'b', 'c']}
        keyOf={(item) => item}
        renderSlide={(item) => <Text>{item}</Text>}
      />,
    );
    act(() => {
      jest.advanceTimersByTime(3400);
    });
    expect(selected()).toBe(0);
    act(() => {
      jest.advanceTimersByTime(100);
    });
    expect(selected()).toBe(1);
  });

  it('pauses where it is once scrolled away, and carries on from there', () => {
    const seen = jest.spyOn(inView, 'useInView').mockReturnValue(true);
    const items = ['a', 'b', 'c'];
    // A fresh element each time, so React draws it again.
    const view = () => (
      <AutoCarousel
        testID="c"
        items={items}
        keyOf={(item) => item}
        renderSlide={(item) => <Text>{item}</Text>}
      />
    );
    const { rerender } = render(view());
    act(() => {
      jest.advanceTimersByTime(3500);
    });
    expect(selected()).toBe(1);

    seen.mockReturnValue(false);
    rerender(view());
    act(() => {
      jest.advanceTimersByTime(20000);
    });
    expect(selected()).toBe(1);

    seen.mockReturnValue(true);
    rerender(view());
    act(() => {
      jest.advanceTimersByTime(3500);
    });
    expect(selected()).toBe(2);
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
