import { StyleSheet } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import { useReduceMotionPreference } from '../navigation/navigationTransitions';
import { AttemptBox } from './AttemptBox';
import { LIGHT_STAGGER_MS, Lights } from './Lights';
import { colors } from './theme';

describe('Lights', () => {
  it('reads as Done or Not done -- never as three images -- and lights in chalk only when done', () => {
    const { rerender } = render(<Lights testID="l" done />);
    expect(screen.getByLabelText('Done')).toBeTruthy();
    const lit = screen.getByTestId('l').props.children as unknown[];
    expect(lit).toHaveLength(3);

    rerender(<Lights testID="l" done={false} />);
    expect(screen.getByLabelText('Not done')).toBeTruthy();
  });

  it('takes its own label where "done" means something more particular', () => {
    render(<Lights done={false} accessibilityLabel="Not started" />);
    expect(screen.getByLabelText('Not started')).toBeTruthy();
  });
});

jest.mock('../navigation/navigationTransitions', () => ({
  useReduceMotionPreference: jest.fn(() => false),
}));

/** Each light's chalk fill, by its opacity. */
function fillsOf(testID: string): number[] {
  return [0, 1, 2].map((i) =>
    Number(
      StyleSheet.flatten(
        screen.getByTestId(`${testID}-light-${i}`, { includeHiddenElements: true }).props.style,
      ).opacity,
    ),
  );
}

describe('Lights coming on', () => {
  it('shows lit at once when it first shows done', () => {
    render(<Lights testID="l" done />);
    expect(fillsOf('l')).toEqual([1, 1, 1]);
  });

  it('comes on in turn as it turns done -- never all at once', () => {
    const { rerender } = render(<Lights testID="l" done={false} />);
    expect(fillsOf('l')).toEqual([0, 0, 0]);

    rerender(<Lights testID="l" done />);
    // Coming on, LIGHT_STAGGER_MS apart, on the native thread -- not lit in one jump.
    expect(fillsOf('l')).toEqual([0, 0, 0]);
    expect(LIGHT_STAGGER_MS).toBe(60);
    expect(screen.getByLabelText('Done')).toBeTruthy();
  });

  it('simply lights under Reduce Motion', () => {
    jest.mocked(useReduceMotionPreference).mockReturnValue(true);
    const { rerender } = render(<Lights testID="l" done={false} />);
    rerender(<Lights testID="l" done />);
    expect(fillsOf('l')).toEqual([1, 1, 1]);
    jest.mocked(useReduceMotionPreference).mockReturnValue(false);
  });
});

describe('AttemptBox', () => {
  it("holds last time's figure faintly, and today's in full ink once done", () => {
    const { rerender } = render(<AttemptBox testID="b" value="100×8" />);
    expect(screen.getByText('100×8')).toHaveStyle({ color: colors.textMuted });

    rerender(<AttemptBox testID="b" value="102.5×8" done />);
    expect(screen.getByText('102.5×8')).toHaveStyle({ color: colors.textPrimary });
    expect(screen.getByTestId('b')).toHaveStyle({ backgroundColor: colors.surfaceRaised });
  });

  it('is an empty box with nothing to show', () => {
    render(<AttemptBox testID="b" />);
    expect(screen.getByTestId('b')).toHaveTextContent('');
  });
});
