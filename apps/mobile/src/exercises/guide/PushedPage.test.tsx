import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Pressable, Text } from 'react-native';
import { State } from 'react-native-gesture-handler';
import { fireGestureHandler, getByGestureTestId } from 'react-native-gesture-handler/jest-utils';
import * as navigationTransitions from '../../navigation/navigationTransitions';
import { PushedPage } from './PushedPage';

/** A drag right to `to` (points), let go there at `velocityX` (points a second). */
async function swipe(to: number, velocityX = 0) {
  fireGestureHandler(getByGestureTestId('pushed-pan'), [
    { state: State.BEGAN, translationX: 0 },
    { state: State.ACTIVE, translationX: 20 },
    { state: State.ACTIVE, translationX: to },
    { state: State.END, translationX: to, velocityX },
  ]);
  await act(async () => {});
}

function renderPage(onClosed = jest.fn()) {
  render(
    <PushedPage visible onClosed={onClosed} testID="pushed">
      {(back) => (
        <Pressable testID="back" onPress={back}>
          <Text>Back</Text>
        </Pressable>
      )}
    </PushedPage>,
  );
  return onClosed;
}

afterEach(() => jest.restoreAllMocks());

describe('PushedPage', () => {
  it('hands its page Back, which takes it away and then says so', async () => {
    const onClosed = renderPage();
    fireEvent.press(screen.getByTestId('back'));
    await waitFor(() => expect(onClosed).toHaveBeenCalledTimes(1), { timeout: 3000 });
  });

  it('goes only once, however often Back is pressed', async () => {
    const onClosed = renderPage();
    fireEvent.press(screen.getByTestId('back'));
    fireEvent.press(screen.getByTestId('back'));
    await waitFor(() => expect(onClosed).toHaveBeenCalled(), { timeout: 3000 });
    expect(onClosed).toHaveBeenCalledTimes(1);
  });

  // A native pan, not PanResponder: on an iPhone the guide's scroll view takes the finger before
  // JavaScript is asked, so a PanResponder swipe never came.
  it('goes on a swipe right anywhere on it, let go past halfway', async () => {
    const onClosed = renderPage();
    await swipe(500);
    await waitFor(() => expect(onClosed).toHaveBeenCalledTimes(1), { timeout: 3000 });
  });

  it('goes when thrown right, though let go short of halfway', async () => {
    const onClosed = renderPage();
    await swipe(60, 1800);
    await waitFor(() => expect(onClosed).toHaveBeenCalledTimes(1), { timeout: 3000 });
  });

  it('stays when let go short of halfway, unthrown', async () => {
    const onClosed = renderPage();
    await swipe(60);
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 600));
    });
    expect(onClosed).not.toHaveBeenCalled();
  });

  it('fades under Reduce Motion', async () => {
    jest.spyOn(navigationTransitions, 'useReduceMotionPreference').mockReturnValue(true);
    const onClosed = renderPage();
    fireEvent.press(screen.getByTestId('back'));
    await waitFor(() => expect(onClosed).toHaveBeenCalledTimes(1), { timeout: 3000 });
  });
});
