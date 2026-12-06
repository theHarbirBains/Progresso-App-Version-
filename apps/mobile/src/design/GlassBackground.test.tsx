import { StyleSheet } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import { GlassBackground } from './GlassBackground';

describe('GlassBackground', () => {
  it('renders on its own, with no provider needed', () => {
    render(<GlassBackground testID="glass" />);

    expect(screen.getByTestId('glass')).toBeTruthy();
  });

  it('does not render a blur layer for the default (surface) variant', () => {
    render(<GlassBackground testID="glass" />);

    expect(screen.queryByTestId('glass-blur')).toBeNull();
  });

  it('fills a surface solidly (Meet Day: no glass on content)', () => {
    render(<GlassBackground testID="glass" />);

    // colors.surface (#1C1916), solid.
    const fill = StyleSheet.flatten(screen.getByTestId('glass-fill').props.style);
    expect(fill.backgroundColor).toBe('rgba(28, 25, 22, 1)');
  });
});
