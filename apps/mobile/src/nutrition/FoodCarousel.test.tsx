import { StyleSheet } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import * as navigationTransitions from '../navigation/navigationTransitions';
import type { FoodLogRow } from './foodLogQueries';
import { FoodCarousel } from './FoodCarousel';

function log(id: string, name: string): FoodLogRow {
  return {
    id,
    foodId: `food-${id}`,
    foodNameSnapshot: name,
    servingSize: 1,
    servingUnit: 'serving',
    quantity: 1,
    calories: 100,
    proteinG: 10,
    carbsG: 5,
    fatG: 2,
    mealType: 'lunch',
    loggedAt: '2026-12-03T12:00:00Z',
  } as FoodLogRow;
}

const swipeZone = { onTouchStart: jest.fn(), onTouchEnd: jest.fn(), onTouchCancel: jest.fn() };

function carousel(logs: FoodLogRow[], focused: boolean, reduceMotion = false) {
  return (
    <FoodCarousel
      logs={logs}
      accentColor="#D99A50"
      onOpen={jest.fn()}
      onDelete={jest.fn()}
      shortcuts={[]}
      bleed={16}
      swipeZone={swipeZone}
      reduceMotion={reduceMotion}
      focused={focused}
    />
  );
}

/** The opacity of the box a card lands in. */
function landingOpacity(id: string): number {
  const box = screen.getByTestId(`food-log-landing-${id}`);
  return StyleSheet.flatten(box.props.style).opacity as number;
}

describe('FoodCarousel -- a food landing', () => {
  beforeEach(() => {
    jest.spyOn(navigationTransitions, 'useReduceMotionPreference').mockReturnValue(false);
  });
  afterEach(() => jest.restoreAllMocks());

  it('shows the foods it opened with as they are', () => {
    render(carousel([log('a', 'Oats')], true));
    expect(landingOpacity('a')).toBe(1);
  });

  it('holds a food logged while the page is away until it is back in view', () => {
    const { rerender } = render(carousel([log('a', 'Oats')], true));
    rerender(carousel([log('a', 'Oats'), log('b', 'Rice')], false));

    // Its place waits empty; the one already there is untouched.
    expect(landingOpacity('b')).toBe(0);
    expect(landingOpacity('a')).toBe(1);
  });

  it('lands nothing under Reduce Motion: a new food is simply there', () => {
    const { rerender } = render(carousel([log('a', 'Oats')], true, true));
    rerender(carousel([log('a', 'Oats'), log('b', 'Rice')], false, true));
    expect(landingOpacity('b')).toBe(1);
  });
});

// Copy Yesterday and Log Food stand as tall as the food cards beside them (Harbir's call,
// 2026-12-04): the row never grows into the room left under it, so nothing in it can outgrow a card.
describe('FoodCarousel -- its tiles are as tall as its cards', () => {
  it('keeps the row its cards’ height, with the tiles stretched to it and never shorter than one', () => {
    render(
      <FoodCarousel
        logs={[log('a', 'Oats')]}
        accentColor="#D99A50"
        onOpen={jest.fn()}
        onDelete={jest.fn()}
        shortcuts={[
          {
            key: 'log-food',
            testID: 'tile-log-food',
            label: 'Log\nFood',
            spoken: 'Log Food',
            icon: 'plus',
            onPress: jest.fn(),
          },
        ]}
        bleed={16}
        swipeZone={swipeZone}
        reduceMotion
      />,
    );
    const row = StyleSheet.flatten(screen.getByTestId('nutrition-today-foods-scroll').props.style);
    expect(row.flexGrow).toBe(0);
    const card = StyleSheet.flatten(screen.getByTestId('food-log-row-a').props.style);
    const tile = StyleSheet.flatten(screen.getByTestId('tile-log-food').props.style);
    expect(tile.height).toBeUndefined();
    expect(tile.minHeight).toBe(card.minHeight);
  });
});
