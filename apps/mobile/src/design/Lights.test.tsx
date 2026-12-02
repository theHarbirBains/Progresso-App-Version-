import { render, screen } from '@testing-library/react-native';
import { AttemptBox } from './AttemptBox';
import { Lights } from './Lights';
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
