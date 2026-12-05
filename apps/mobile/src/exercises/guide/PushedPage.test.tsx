import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Pressable, Text } from 'react-native';
import * as navigationTransitions from '../../navigation/navigationTransitions';
import { projectedTravel, PushedPage } from './PushedPage';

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
    expect(screen.getByTestId('pushed-edge')).toBeTruthy();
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

  it('fades under Reduce Motion', async () => {
    jest.spyOn(navigationTransitions, 'useReduceMotionPreference').mockReturnValue(true);
    const onClosed = renderPage();
    fireEvent.press(screen.getByTestId('back'));
    await waitFor(() => expect(onClosed).toHaveBeenCalledTimes(1), { timeout: 3000 });
  });

  it("carries a flick on as far as Apple's scroll deceleration would", () => {
    expect(projectedTravel(0)).toBe(0);
    // 1 px/ms -- a quick flick -- carries on about 500pt.
    expect(Math.round(projectedTravel(1))).toBe(499);
  });
});
