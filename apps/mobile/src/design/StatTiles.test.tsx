import { StyleSheet } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import { StatTiles } from './StatTiles';

const tile = (key: string) => ({ key, testID: key, label: key, value: '1', note: 'a note' });

describe('StatTiles', () => {
  it('is only as tall as what it holds -- never a square with room left over', () => {
    render(<StatTiles tiles={[tile('a'), tile('b')]} />);

    const style = StyleSheet.flatten(screen.getByTestId('a').props.style);
    expect(style.aspectRatio).toBeUndefined();
    expect(style.minHeight).toBeLessThan(100);
  });

  it('gives a widget alone in its row the whole row, its figure across from its words', () => {
    render(<StatTiles tiles={[tile('a'), tile('b'), tile('c')]} />);

    // The odd one out: across the row, with no empty half beside it.
    expect(StyleSheet.flatten(screen.getByTestId('c').props.style).justifyContent).toBe('center');
    expect(StyleSheet.flatten(screen.getByTestId('a').props.style).justifyContent).toBe(
      'space-between',
    );
    expect(screen.getByTestId('c-value')).toHaveTextContent('1');
    expect(screen.getByTestId('c-note')).toHaveTextContent('a note');
  });

  it('even: every tile one size, its words a line each, so changing what it holds never changes its shape', () => {
    const long = {
      key: 'long',
      testID: 'long',
      label: 'A very long exercise name that would wrap onto a second line',
      value: '100 kg × 8',
      note: 'Before: 95 kg × 8',
    };
    render(<StatTiles even tiles={[tile('a'), long, tile('c')]} />);

    const heights = ['a', 'long', 'c'].map(
      (id) => StyleSheet.flatten(screen.getByTestId(id).props.style).height,
    );
    expect(new Set(heights).size).toBe(1);
    expect(heights[0]).toBeGreaterThan(0);
    expect(screen.getByText(long.label).props.numberOfLines).toBe(1);
    expect(screen.getByTestId('long-note').props.numberOfLines).toBe(1);
  });
});
