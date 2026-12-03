import { Image, StyleSheet } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import { AppCard } from '../design/AppCard';
import { Card } from '../design/Card';
import { colors, fonts } from '../design/theme';
import { expectNoBareText } from '../testUtils/expectNoBareText';
import { FoodFacts } from './FoodFacts';

const base = {
  name: 'Chicken Breast',
  servingSize: 100,
  servingUnit: 'g',
  calories: 165,
  proteinG: 31 as number | null,
  carbsG: 0 as number | null,
  fatG: 3.6 as number | null,
  showAttribution: false,
  testIDs: { serving: 's', calories: 'c', protein: 'p', carbs: 'cb', fat: 'f', attribution: 'a' },
};

describe('FoodFacts', () => {
  it('shows the serving, calories and each macro', () => {
    render(<FoodFacts {...base} />);

    expect(screen.getByTestId('s')).toHaveTextContent('Serving: 100 g');
    expect(screen.getByTestId('c')).toHaveTextContent('165 cal');
    expect(screen.getByTestId('p')).toHaveTextContent('31 g');
    // Rounded down to the gram: 3.6 g shows as 3 g.
    expect(screen.getByTestId('f')).toHaveTextContent('3 g');
  });

  it('makes calories the one big mono figure and the macros quieter mono figures, all in ink', () => {
    render(<FoodFacts {...base} />);

    const calories = StyleSheet.flatten(screen.getByTestId('c').props.style);
    expect(calories.color).toBe(colors.textPrimary);
    expect(calories.fontFamily).toBe(fonts.monoBold);
    const protein = StyleSheet.flatten(screen.getByTestId('p').props.style);
    expect(protein.color).toBe(colors.textPrimary);
    expect(protein.fontFamily).toBe(fonts.mono);
  });

  it('shows a dash, never a fabricated 0, for a macro the provider did not report', () => {
    render(<FoodFacts {...base} fatG={null} />);

    expect(screen.getByTestId('f')).toHaveTextContent('—');
    expect(screen.getByTestId('f')).not.toHaveTextContent('0');
  });

  it('credits Open Food Facts only when asked', () => {
    const { rerender } = render(<FoodFacts {...base} />);
    expect(screen.queryByTestId('a')).toBeNull();

    rerender(<FoodFacts {...base} showAttribution />);
    expect(screen.getByTestId('a')).toHaveTextContent('Data from Open Food Facts');
  });

  it('is the one hero card (picture, calories, serving), then the macros as a strip, no card', () => {
    render(<FoodFacts {...base} showAttribution />);

    const cards = screen.UNSAFE_queryAllByType(Card);
    expect(cards.map((c) => Boolean(c.props.hero))).toEqual([true]);
    expect(screen.UNSAFE_queryAllByType(AppCard)).toHaveLength(0);
  });

  it("shows the food's photo when it has one, and a glyph otherwise", () => {
    const { rerender } = render(<FoodFacts {...base} />);
    expect(screen.UNSAFE_queryAllByType(Image)).toHaveLength(0);

    rerender(<FoodFacts {...base} imageUrl="https://images.example/chicken.jpg" />);
    expect(screen.UNSAFE_getByType(Image).props.source).toEqual({
      uri: 'https://images.example/chicken.jpg',
    });
  });

  it('renders no bare text', () => {
    render(<FoodFacts {...base} showAttribution />);

    expectNoBareText();
  });
});
