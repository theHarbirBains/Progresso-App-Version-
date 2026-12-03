import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';
import { State } from 'react-native-gesture-handler';
import { fireGestureHandler, getByGestureTestId } from 'react-native-gesture-handler/jest-utils';
import { haptic } from './haptics';
import { SwipeToRemove } from './SwipeToRemove';

jest.mock('./haptics', () => ({ haptic: jest.fn() }));

const WIDTH = 300;

function renderRow(onRemove?: () => void) {
  render(
    <SwipeToRemove testID="row" onRemove={onRemove}>
      <Text>Set 1</Text>
    </SwipeToRemove>,
  );
  if (onRemove) {
    fireEvent(screen.getByTestId('row'), 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: WIDTH, height: 56 } },
    });
  }
}

/** A drag left to `to`, let go there at `velocityX` -- and what it calls back, on JS, landed. */
async function swipe(to: number, velocityX = 0) {
  fireGestureHandler(getByGestureTestId('row-pan'), [
    { state: State.BEGAN, translationX: 0 },
    { state: State.ACTIVE, translationX: -20 },
    { state: State.ACTIVE, translationX: to },
    { state: State.END, translationX: to, velocityX },
  ]);
  await act(async () => {});
}

describe('SwipeToRemove', () => {
  beforeEach(() => jest.mocked(haptic).mockClear());

  it('removes a row dragged past its mark -- a light tap as it crosses -- and leaves one let go short of it', async () => {
    const onRemove = jest.fn();
    renderRow(onRemove);

    await swipe(-WIDTH * 0.25);
    expect(onRemove).not.toHaveBeenCalled();
    expect(haptic).not.toHaveBeenCalled();

    await swipe(-WIDTH * 0.6);
    expect(haptic).toHaveBeenCalledWith('light');
    expect(onRemove).toHaveBeenCalledTimes(1);
  });

  it('removes a row thrown left, though it was let go short of the mark', async () => {
    const onRemove = jest.fn();
    renderRow(onRemove);
    await swipe(-40, -900);
    expect(onRemove).toHaveBeenCalledTimes(1);
  });

  it('is only the row where nothing removes it', () => {
    renderRow(undefined);
    expect(screen.getByText('Set 1')).toBeTruthy();
    expect(screen.queryByTestId('row')).toBeNull();
  });
});
