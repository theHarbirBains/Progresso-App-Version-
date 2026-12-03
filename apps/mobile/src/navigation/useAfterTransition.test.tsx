import { act, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';
import { PageArrival, usePageArrived } from './useAfterTransition';

function Probe({ testID = 'probe' }: { testID?: string }) {
  return <Text testID={testID}>{usePageArrived() ? 'arrived' : 'arriving'}</Text>;
}

function fakeNavigation() {
  let end: (() => void) | undefined;
  return {
    navigation: {
      addListener: (_event: 'transitionEnd', cb: () => void) => {
        end = cb;
        return () => undefined;
      },
    },
    finishSlide: () => end?.(),
  };
}

describe('PageArrival', () => {
  afterEach(() => jest.useRealTimers());

  it('counts as arrived outside a navigator', () => {
    render(<Probe />);
    expect(screen.getByTestId('probe')).toHaveTextContent('arrived');
  });

  it('arrives when the slide-in ends, and stays arrived for anything mounted later', () => {
    const { navigation, finishSlide } = fakeNavigation();
    const { rerender } = render(
      <PageArrival navigation={navigation}>
        <Probe />
      </PageArrival>,
    );
    expect(screen.getByTestId('probe')).toHaveTextContent('arriving');

    act(() => finishSlide());
    expect(screen.getByTestId('probe')).toHaveTextContent('arrived');

    // A part that appears later (a tab switched to) has arrived at once.
    rerender(
      <PageArrival navigation={navigation}>
        <Probe testID="later" />
      </PageArrival>,
    );
    expect(screen.getByTestId('later')).toHaveTextContent('arrived');
  });

  it("arrives anyway if the page never reports its slide's end", () => {
    jest.useFakeTimers();
    const { navigation } = fakeNavigation();
    render(
      <PageArrival navigation={navigation}>
        <Probe />
      </PageArrival>,
    );

    act(() => {
      jest.advanceTimersByTime(600);
    });
    expect(screen.getByTestId('probe')).toHaveTextContent('arrived');
  });
});
