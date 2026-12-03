import AsyncStorage from '@react-native-async-storage/async-storage';
import { Alert, Text } from 'react-native';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { useReduceMotionPreference } from '../navigation/navigationTransitions';
import { SettingsSupportScreen } from '../screens/SettingsSupportScreen';
import type { Rect } from './spotlight';
import {
  TutorialProvider,
  TutorialTarget,
  useOfferTutorial,
  type MeasureTarget,
} from './TutorialProvider';
import { readTutorialsSeen } from './tutorialMemory';

// Still by default: each frame of a glide re-renders outside act, which Jest runs very slowly.
jest.mock('../navigation/navigationTransitions', () => ({
  ...jest.requireActual('../navigation/navigationTransitions'),
  useReduceMotionPreference: jest.fn(() => true),
}));

/** Feed, as far as its tutorial goes: two of its targets, and it asks for its tutorial at once. */
function FeedPage({ ready = true }: { ready?: boolean }) {
  useOfferTutorial('feed', ready, 0);
  return (
    <>
      <TutorialTarget id="feed.next">
        <Text>Up next</Text>
      </TutorialTarget>
      <TutorialTarget id="feed.quick">
        <Text>+</Text>
      </TutorialTarget>
    </>
  );
}

const ON_SCREEN: Record<string, Rect> = {
  'feed.next': { x: 16, y: 160, width: 358, height: 220 },
  'feed.quick': { x: 330, y: 56, width: 44, height: 44 },
};
const measure: MeasureTarget = async (target) => ON_SCREEN[target] ?? null;

function renderFeed({
  userId = 'me',
  nutrition = false,
  measureTarget = measure,
}: { userId?: string | null; nutrition?: boolean; measureTarget?: MeasureTarget } = {}) {
  return render(
    <TutorialProvider userId={userId} nutrition={nutrition} measureTarget={measureTarget}>
      <FeedPage />
    </TutorialProvider>,
  );
}

beforeEach(async () => {
  await AsyncStorage.clear();
});

describe('first-time tutorials', () => {
  it('asks first, and Skip never asks again', async () => {
    const { unmount } = renderFeed();
    expect(await screen.findByTestId('tutorial-offer-title')).toHaveTextContent(
      'Take a quick tour of Feed?',
    );
    expect(screen.getByTestId('tutorial-offer')).toHaveTextContent(
      /You can see it again from Settings/,
    );

    fireEvent.press(screen.getByTestId('tutorial-offer-skip'));
    await waitFor(() => expect(screen.queryByTestId('tutorial-overlay')).toBeNull());
    expect(await readTutorialsSeen('me')).toEqual({ feed: 'skipped' });

    // Opened again -- even after the app is closed -- it isn't offered.
    unmount();
    renderFeed();
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    expect(screen.queryByTestId('tutorial-offer')).toBeNull();
  });

  it('lights each step on the page in turn, with Back, a dot a step and Done', async () => {
    renderFeed();
    fireEvent.press(await screen.findByTestId('tutorial-offer-show'));

    // Only the steps whose targets are on the page: Up Next and Quick Start, of Feed's five.
    expect(await screen.findByTestId('tutorial-step-title')).toHaveTextContent('Up Next');
    expect(screen.getByTestId('tutorial-step-number')).toHaveTextContent('1');
    expect(screen.getByTestId('tutorial-dots').props.accessibilityLabel).toBe('Step 1 of 2');
    expect(screen.getByTestId('tutorial-dot-1')).toBeTruthy();
    expect(screen.queryByTestId('tutorial-dot-2')).toBeNull();
    expect(screen.getByTestId('tutorial-light')).toBeTruthy();
    expect(screen.getByTestId('tutorial-back', { includeHiddenElements: true })).toBeDisabled();

    fireEvent.press(screen.getByTestId('tutorial-next'));
    expect(await screen.findByText('Quick Start')).toBeTruthy();
    // Without Nutrition in the membership, nothing about food.
    expect(screen.getByTestId('tutorial-step-text')).toHaveTextContent('Start a workout in a tap.');
    expect(screen.getByTestId('tutorial-next').props.accessibilityLabel).toBe('Done');

    fireEvent.press(screen.getByTestId('tutorial-back'));
    expect(await screen.findByText('Up Next')).toBeTruthy();
    fireEvent.press(screen.getByTestId('tutorial-next'));
    fireEvent.press(await screen.findByTestId('tutorial-next'));

    await waitFor(() => expect(screen.queryByTestId('tutorial-overlay')).toBeNull());
    expect(await readTutorialsSeen('me')).toEqual({ feed: 'done' });
  });

  it('glides the light onto the first step, with motion', async () => {
    jest.mocked(useReduceMotionPreference).mockReturnValue(false);
    renderFeed();
    fireEvent.press(await screen.findByTestId('tutorial-offer-show'));
    expect(await screen.findByTestId('tutorial-step-title')).toHaveTextContent('Up Next');
    await waitFor(() => expect(screen.getByTestId('tutorial-light')).toBeTruthy());
    jest.mocked(useReduceMotionPreference).mockReturnValue(true);
  });

  it('says what Nutrition adds, with it in the membership', async () => {
    renderFeed({ nutrition: true });
    fireEvent.press(await screen.findByTestId('tutorial-offer-show'));
    fireEvent.press(await screen.findByTestId('tutorial-next'));
    expect(await screen.findByTestId('tutorial-step-text')).toHaveTextContent(
      'Start a workout or log food in a tap.',
    );
  });

  it('closes part way, remembered as seen', async () => {
    renderFeed();
    fireEvent.press(await screen.findByTestId('tutorial-offer-show'));
    fireEvent.press(await screen.findByTestId('tutorial-close'));
    await waitFor(() => expect(screen.queryByTestId('tutorial-overlay')).toBeNull());
    expect(await readTutorialsSeen('me')).toEqual({ feed: 'done' });
  });

  it('shows nothing when none of its targets is on the screen', async () => {
    renderFeed({ measureTarget: async () => null });
    fireEvent.press(await screen.findByTestId('tutorial-offer-show'));
    await waitFor(() => expect(screen.queryByTestId('tutorial-overlay')).toBeNull());
    expect(screen.queryByTestId('tutorial-card')).toBeNull();
  });

  it('waits for the page, and never offers anything signed out', async () => {
    render(
      <TutorialProvider userId="me" nutrition={false} measureTarget={measure}>
        <FeedPage ready={false} />
      </TutorialProvider>,
    );
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    expect(screen.queryByTestId('tutorial-offer')).toBeNull();

    renderFeed({ userId: null });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    expect(screen.queryByTestId('tutorial-offer')).toBeNull();
  });

  it('offers every tutorial again from Settings > Support & About', async () => {
    await AsyncStorage.setItem('@progresso/tutorials/me', JSON.stringify({ feed: 'skipped' }));
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const navigation: any = { navigate: jest.fn(), goBack: jest.fn() };
    render(
      <TutorialProvider userId="me" nutrition={false} measureTarget={measure}>
        <SettingsSupportScreen navigation={navigation} route={{} as never} />
      </TutorialProvider>,
    );
    fireEvent.press(screen.getByTestId('help-tutorials'));
    await waitFor(() => expect(alert).toHaveBeenCalledWith('Tutorials Reset', expect.any(String)));
    expect(await readTutorialsSeen('me')).toEqual({});
    alert.mockRestore();
  });
});
