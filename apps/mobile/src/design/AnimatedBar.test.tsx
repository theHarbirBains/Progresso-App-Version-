import { StyleSheet } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import * as navigationTransitions from '../navigation/navigationTransitions';
import { AnimatedBar } from './AnimatedBar';
import { colors } from './theme';

// The bar is hidden from screen readers, so it's only found by asking for hidden elements too.
const HIDDEN = { includeHiddenElements: true };

describe('AnimatedBar', () => {
  it('draws a fill in the given colour on a quiet track, hidden from screen readers', () => {
    render(<AnimatedBar testID="bar" fraction={0.5} color="#D99A50" />);

    const fill = screen.getByTestId('bar', HIDDEN);
    expect(StyleSheet.flatten(fill.props.style).backgroundColor).toBe('#D99A50');
    const track = screen.getByTestId('bar-track', HIDDEN);
    expect(StyleSheet.flatten(track.props.style).backgroundColor).toBe(colors.surfaceRaised);
    expect(track.props.importantForAccessibility).toBe('no-hide-descendants');
  });

  it("doesn't draw the fill until the track's width is known, so it never flashes full", () => {
    render(<AnimatedBar testID="bar" fraction={0.5} color="#D99A50" />);

    const fill = screen.getByTestId('bar', HIDDEN);
    expect(StyleSheet.flatten(fill.props.style).opacity).toBe(0);
    fireEvent(screen.getByTestId('bar-track', HIDDEN), 'layout', {
      nativeEvent: { layout: { width: 200 } },
    });
    expect(StyleSheet.flatten(screen.getByTestId('bar', HIDDEN).props.style).opacity).toBe(1);
  });

  it('is 4pt thick by default and 8pt for a widget’s one figure', () => {
    const { rerender } = render(<AnimatedBar testID="bar" fraction={1} color="#D99A50" />);
    expect(StyleSheet.flatten(screen.getByTestId('bar-track', HIDDEN).props.style).height).toBe(4);

    rerender(<AnimatedBar testID="bar" fraction={1} color="#D99A50" height={8} />);
    expect(StyleSheet.flatten(screen.getByTestId('bar-track', HIDDEN).props.style).height).toBe(8);
  });

  describe('lighting up at its target', () => {
    beforeEach(() => {
      jest.spyOn(navigationTransitions, 'useReduceMotionPreference').mockReturnValue(true);
    });
    afterEach(() => jest.restoreAllMocks());

    it('is drawn at its length, and lights in chalk once lit', () => {
      const { rerender } = render(<AnimatedBar testID="bar" fraction={0.5} color="#D99A50" />);
      fireEvent(screen.getByTestId('bar-track', HIDDEN), 'layout', {
        nativeEvent: { layout: { width: 200 } },
      });
      const fill = StyleSheet.flatten(screen.getByTestId('bar', HIDDEN).props.style);
      expect(fill.transform).toEqual([{ translateX: -100 }]);
      expect(screen.queryByTestId('bar-lit', HIDDEN)).toBeNull();

      rerender(<AnimatedBar testID="bar" fraction={1} color="#D99A50" lit />);
      const light = StyleSheet.flatten(screen.getByTestId('bar-lit', HIDDEN).props.style);
      expect(light.backgroundColor).toBe(colors.chalk);
      expect(light.opacity).toBe(1);
    });

    it('calls onLit only when the figure reaches its target, not when it shows lit already', () => {
      const onLit = jest.fn();
      const { rerender } = render(
        <AnimatedBar fraction={1} color="#D99A50" lit onLit={onLit} resetKey="mon" />,
      );
      // Lit from the start: nothing new happened.
      expect(onLit).not.toHaveBeenCalled();

      rerender(
        <AnimatedBar fraction={0.4} color="#D99A50" lit={false} onLit={onLit} resetKey="mon" />,
      );
      rerender(<AnimatedBar fraction={1} color="#D99A50" lit onLit={onLit} resetKey="mon" />);
      expect(onLit).toHaveBeenCalledTimes(1);

      // Another day that's reached already: the bar moves to it, quietly.
      rerender(
        <AnimatedBar fraction={0.4} color="#D99A50" lit={false} onLit={onLit} resetKey="tue" />,
      );
      rerender(<AnimatedBar fraction={1} color="#D99A50" lit onLit={onLit} resetKey="wed" />);
      expect(onLit).toHaveBeenCalledTimes(1);
    });
  });
});
