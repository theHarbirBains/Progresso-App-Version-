import { StyleSheet } from 'react-native';
import { act, render, screen } from '@testing-library/react-native';
import { useReduceMotionPreference } from '../navigation/navigationTransitions';
import { ROLL_MS, RollingNumber } from './RollingNumber';

// The test setup stands a plain figure in for it everywhere else; this checks the roll itself.
jest.unmock('./RollingNumber');
jest.mock('../navigation/navigationTransitions', () => ({
  useReduceMotionPreference: jest.fn(() => false),
}));

const figure = {
  fontFamily: 'JetBrainsMono_500Medium',
  fontSize: 17,
  lineHeight: 22,
  marginTop: 4,
};

describe('RollingNumber', () => {
  beforeEach(() => jest.mocked(useReduceMotionPreference).mockReturnValue(false));

  it('rolls each digit up a column from 0, the rest standing, and VoiceOver hears the whole figure', () => {
    jest.useFakeTimers();
    try {
      render(<RollingNumber testID="n" value="100×8" style={figure} />);

      const rolling = screen.getByTestId('n');
      expect(rolling.props.accessibilityLabel).toBe('100×8');
      // The 1 rolls through 0-1, the 8 through 0-8; the zeros and the × just stand.
      expect(screen.getAllByText('8', { includeHiddenElements: true })).toHaveLength(1);
      expect(screen.getByText('×')).toBeTruthy();
      // Its place (the margin) is the row's, so no digit is pushed out of its column.
      expect(StyleSheet.flatten(rolling.props.style).marginTop).toBe(4);

      act(() => {
        jest.advanceTimersByTime(ROLL_MS + 50);
      });
      // Settled: a plain figure again.
      expect(screen.getByTestId('n')).toHaveTextContent('100×8');
      expect(screen.getByText('100×8')).toBeTruthy();
    } finally {
      jest.useRealTimers();
    }
  });

  it('is a plain figure from the start under Reduce Motion, or with nothing to roll', () => {
    jest.mocked(useReduceMotionPreference).mockReturnValue(true);
    const { rerender } = render(<RollingNumber testID="n" value="8,432" style={figure} />);
    expect(screen.getByText('8,432')).toBeTruthy();

    jest.mocked(useReduceMotionPreference).mockReturnValue(false);
    rerender(<RollingNumber testID="m" value="—" style={figure} />);
    expect(screen.getByText('—')).toBeTruthy();
  });
});
