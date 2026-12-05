import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Pressable, Text } from 'react-native';
import * as navigationTransitions from '../../navigation/navigationTransitions';
import { PushedPage } from './PushedPage';
import { swipeRight } from '../../testUtils/swipeRight';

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

  it('goes on a swipe right anywhere on it', async () => {
    const onClosed = renderPage();
    expect(swipeRight(screen.getByTestId('pushed-swipe'))).toBe(true);
    await waitFor(() => expect(onClosed).toHaveBeenCalledTimes(1), { timeout: 3000 });
  });

  it('fades under Reduce Motion', async () => {
    jest.spyOn(navigationTransitions, 'useReduceMotionPreference').mockReturnValue(true);
    const onClosed = renderPage();
    fireEvent.press(screen.getByTestId('back'));
    await waitFor(() => expect(onClosed).toHaveBeenCalledTimes(1), { timeout: 3000 });
  });
});
