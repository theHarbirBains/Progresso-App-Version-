import { fireEvent, render, screen } from '@testing-library/react-native';
import { LETTER_HEIGHT, LetterScrubber, letterAt } from './LetterScrubber';

const letters = ['A', 'B', 'C', 'D', 'F'];

function renderScrubber(over: Partial<Parameters<typeof LetterScrubber>[0]> = {}) {
  const onLetter = jest.fn();
  render(
    <LetterScrubber
      letters={letters}
      onLetter={onLetter}
      shown
      accentColor="#D99A50"
      testID="index"
      {...over}
    />,
  );
  return onLetter;
}

const at = (y: number) => ({ nativeEvent: { locationY: y } });

describe('letterAt', () => {
  it('finds the letter under a point down the strip, held to the first and last', () => {
    expect(letterAt(0, 5)).toBe(0);
    expect(letterAt(LETTER_HEIGHT * 2 + 1, 5)).toBe(2);
    expect(letterAt(-40, 5)).toBe(0);
    expect(letterAt(LETTER_HEIGHT * 40, 5)).toBe(4);
    expect(letterAt(10, 0)).toBe(-1);
  });
});

describe('LetterScrubber', () => {
  it('jumps to the letter touched, shows it large, and follows the finger down', () => {
    const onLetter = renderScrubber();
    const strip = screen.getByTestId('index');

    fireEvent(strip, 'responderGrant', at(LETTER_HEIGHT + 2));
    expect(onLetter).toHaveBeenLastCalledWith(1);
    expect(screen.getByTestId('index-bubble')).toHaveTextContent('B');

    // Still on B: nothing new.
    fireEvent(strip, 'responderMove', at(LETTER_HEIGHT + 9));
    expect(onLetter).toHaveBeenCalledTimes(1);

    fireEvent(strip, 'responderMove', at(LETTER_HEIGHT * 4 + 3));
    expect(onLetter).toHaveBeenLastCalledWith(4);
    expect(screen.getByTestId('index-bubble')).toHaveTextContent('F');

    fireEvent(strip, 'responderRelease', at(LETTER_HEIGHT * 4 + 3));
    expect(screen.queryByTestId('index-bubble')).toBeNull();
  });

  it('never lets the list take a scrub away', () => {
    renderScrubber();
    const strip = screen.getByTestId('index');
    expect(strip.props.onStartShouldSetResponder()).toBe(true);
    expect(strip.props.onResponderTerminationRequest()).toBe(false);
  });

  it('is one adjustable element for VoiceOver, a letter a swipe', () => {
    const onLetter = renderScrubber();
    const strip = screen.getByTestId('index');
    expect(strip.props.accessibilityRole).toBe('adjustable');
    expect(strip.props.accessibilityLabel).toBe('Index');
    expect(strip.props.accessibilityValue).toEqual({ text: 'A' });

    fireEvent(strip, 'accessibilityAction', { nativeEvent: { actionName: 'increment' } });
    expect(onLetter).toHaveBeenLastCalledWith(1);
    expect(screen.getByTestId('index').props.accessibilityValue).toEqual({ text: 'B' });

    fireEvent(strip, 'accessibilityAction', { nativeEvent: { actionName: 'decrement' } });
    fireEvent(strip, 'accessibilityAction', { nativeEvent: { actionName: 'decrement' } });
    // Already on A: it stays.
    expect(onLetter).toHaveBeenCalledTimes(2);
    expect(onLetter).toHaveBeenLastCalledWith(0);
  });

  it('takes no touch while the top of the list is in view', () => {
    renderScrubber({ shown: false });
    expect(screen.getByTestId('index-frame').props.pointerEvents).toBe('none');
  });
});
