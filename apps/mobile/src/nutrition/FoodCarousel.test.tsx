import { ActionSheetIOS, StyleSheet } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import * as navigationTransitions from '../navigation/navigationTransitions';
import type { FoodLogRow } from './foodLogQueries';
import { FoodCarousel, TALL_CARD_HEIGHT } from './FoodCarousel';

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

// The row fills the room the page leaves it (Harbir's calls, 2026-12-04): every card stands all of
// it, Copy Yesterday and Log Food exactly as tall, and with room enough a card is a tile with the
// food's picture across its top.
describe('FoodCarousel -- filling the room it has', () => {
  function withTile() {
    return (
      <FoodCarousel
        logs={[log('a', 'Oats')]}
        accentColor="#D99A50"
        onOpen={jest.fn()}
        onDelete={jest.fn()}
        shortcuts={[
          {
            key: 'log-food',
            testID: 'tile-log-food',
            label: 'Log Food',
            spoken: 'Log Food',
            icon: 'plus',
            onPress: jest.fn(),
          },
        ]}
        bleed={16}
        swipeZone={swipeZone}
        reduceMotion
      />
    );
  }
  const styleOf = (testID: string) => StyleSheet.flatten(screen.getByTestId(testID).props.style);
  const roomOf = (height: number) =>
    fireEvent(screen.getByTestId('nutrition-today-foods-scroll-zone'), 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: 390, height } },
    });

  it('stands its cards and tiles the full height of the row, never one taller than another', () => {
    render(withTile());
    expect(styleOf('nutrition-today-foods-scroll').flexGrow).toBe(1);
    expect(styleOf('food-log-row-a').flexGrow).toBe(1);
    // Neither has a height of its own: both are the row's.
    expect(styleOf('food-log-row-a').height).toBeUndefined();
    expect(styleOf('tile-log-food').height).toBeUndefined();
    expect(styleOf('tile-log-food').minHeight).toBe(styleOf('food-log-row-a').minHeight);
  });

  it('keeps the picture beside the words in a short row', () => {
    render(withTile());
    roomOf(TALL_CARD_HEIGHT - 1);
    expect(styleOf('food-log-row-a').flexDirection).toBe('row');
    expect(screen.queryByTestId('food-log-banner-a')).toBeNull();
  });

  it('makes each card a tile with room enough: its picture across the top, as tall as the room left', () => {
    render(withTile());
    roomOf(220);
    expect(styleOf('food-log-row-a').flexDirection).toBe('column');
    fireEvent(screen.getByTestId('food-log-banner-a'), 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: 200, height: 118.6 } },
    });
    // Hidden from VoiceOver, as every food picture beside its name is.
    const picture = screen.getByTestId('food-log-image-a', { includeHiddenElements: true });
    expect(StyleSheet.flatten(picture.props.style)).toMatchObject({ width: 200, height: 118 });
  });
});

describe('FoodCarousel -- held', () => {
  afterEach(() => jest.restoreAllMocks());

  it("offers its sheet's two actions in iPhone's own menu: Change Amount and Delete", () => {
    const sheet = jest
      .spyOn(ActionSheetIOS, 'showActionSheetWithOptions')
      .mockImplementation(() => {});
    const onOpen = jest.fn();
    const onDelete = jest.fn();
    const oats = log('a', 'Oats');
    render(
      <FoodCarousel
        logs={[oats]}
        accentColor="#D99A50"
        onOpen={onOpen}
        onDelete={onDelete}
        shortcuts={[]}
        bleed={16}
        swipeZone={swipeZone}
        reduceMotion
      />,
    );

    fireEvent(screen.getByTestId('food-log-row-a'), 'longPress');

    const [options, choose] = sheet.mock.calls[0];
    expect(options).toMatchObject({
      title: 'Oats',
      options: ['Change Amount', 'Delete', 'Cancel'],
      destructiveButtonIndex: [1],
    });
    choose(1);
    expect(onDelete).toHaveBeenCalledWith(oats);
    choose(0);
    expect(onOpen).toHaveBeenCalledWith(oats);
  });
});
