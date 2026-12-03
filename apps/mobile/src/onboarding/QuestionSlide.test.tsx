import { render, screen } from '@testing-library/react-native';
import { Animated, StyleSheet, Text } from 'react-native';
import { RiseIn } from '../design/RiseIn';
import * as navigationTransitions from '../navigation/navigationTransitions';
import { QuestionSlide } from './QuestionSlide';

afterEach(() => jest.restoreAllMocks());

// Where the question starts, before its spring runs.
function startX(testID: string): number | undefined {
  const style = StyleSheet.flatten(screen.getByTestId(testID).props.style);
  const transform = (style.transform ?? []) as { translateX?: number }[];
  return transform[0]?.translateX;
}

describe('QuestionSlide', () => {
  beforeEach(() => {
    // Hold every animation where it starts, to read where it came from.
    jest.spyOn(Animated, 'spring').mockReturnValue({
      start: jest.fn(),
      stop: jest.fn(),
      reset: jest.fn(),
    } as unknown as Animated.CompositeAnimation);
  });

  it('slides in from the right moving on, and from the left going back', () => {
    const { unmount } = render(
      <QuestionSlide testID="slide" direction="forward">
        <Text>Q</Text>
      </QuestionSlide>,
    );
    expect(startX('slide')).toBeGreaterThan(0);
    unmount();

    render(
      <QuestionSlide testID="slide" direction="back">
        <Text>Q</Text>
      </QuestionSlide>,
    );
    expect(startX('slide')).toBeLessThan(0);
  });

  it('carries the whole question: nothing inside rises on its own', () => {
    render(
      <QuestionSlide testID="slide" direction="forward">
        <RiseIn testID="inside">
          <Text>Answer</Text>
        </RiseIn>
      </QuestionSlide>,
    );
    const inside = StyleSheet.flatten(screen.getByTestId('inside').props.style);
    expect(inside.opacity).toBe(1);
  });

  it('only fades in under Reduce Motion', () => {
    jest.spyOn(navigationTransitions, 'useReduceMotionPreference').mockReturnValue(true);
    render(
      <QuestionSlide testID="slide" direction="forward">
        <Text>Q</Text>
      </QuestionSlide>,
    );
    expect(startX('slide')).toBeUndefined();
    expect(Animated.spring).not.toHaveBeenCalled();
  });
});
